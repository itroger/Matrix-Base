from __future__ import annotations

import io
import json
from pathlib import Path
import unittest
import urllib.error
from unittest.mock import patch

from matrixbase_ingestion import (
    AmbiguousUnitError,
    build_gpu_revisions,
    parse_memory_bytes,
    parse_positive_float,
    parse_positive_int,
    submit_revisions,
    validate_slug,
)

FIXTURE_MANIFEST = {
    "source": {
        "kind": "official",
        "publisher": "Fixture Vendor",
        "url": "https://example.org/specs/fixture-gpu",
        "retrievedAt": "2026-01-15T00:00:00Z",
        "locator": "Specifications Table",
    },
    "manufacturer": {
        "name": "Fixture Vendor",
        "slug": "fixture-vendor",
    },
    "architecture": {
        "name": "Fixture Arch",
        "slug": "fixture-arch",
    },
    "hardware": {
        "name": "Fixture GPU 24G",
        "slug": "fixture-gpu-24g",
        "releasedOn": "2026-01-10",
    },
    "gpuSpecs": {
        "memory": {"rawValue": "24", "rawUnit": "GiB"},
        "memoryType": "GDDR7",
        "busWidthBits": {"rawValue": "384", "rawUnit": "bits"},
        "bandwidthGBps": {"rawValue": "1792.0", "rawUnit": "GB/s"},
        "boardPowerW": {"rawValue": "450", "rawUnit": "W"},
    },
}


class NormalizationTests(unittest.TestCase):
    def test_memory_bytes_conversion(self) -> None:
        self.assertEqual(parse_memory_bytes("24", "GiB"), 24 * 1024**3)
        self.assertEqual(parse_memory_bytes("24", "GB"), 24 * 1000**3)
        self.assertEqual(parse_memory_bytes("512", "MiB"), 512 * 1024**2)

    def test_ambiguous_memory_unit_is_rejected(self) -> None:
        with self.assertRaises(AmbiguousUnitError):
            parse_memory_bytes("24", "G")
        with self.assertRaises(ValueError):
            parse_memory_bytes("0", "GiB")
        with self.assertRaises(ValueError):
            parse_memory_bytes("-8", "GiB")

    def test_numeric_and_slug_validation(self) -> None:
        self.assertEqual(parse_positive_int("21,760"), 21760)
        self.assertAlmostEqual(parse_positive_float("2407.5"), 2407.5)
        self.assertEqual(validate_slug("rtx-5090"), "rtx-5090")
        with self.assertRaises(ValueError):
            parse_positive_int("0")
        with self.assertRaises(ValueError):
            parse_positive_float("nan")
        with self.assertRaises(ValueError):
            validate_slug("Bad_Slug")


class PipelineTests(unittest.TestCase):
    def test_build_gpu_revisions_preserves_provenance_and_omits_unknowns(self) -> None:
        bundle = build_gpu_revisions(FIXTURE_MANIFEST)
        revisions = bundle["revisions"]
        fields = {(r["entity"], r["field"]): r for r in revisions}

        # Never emit client-supplied review status
        for rev in revisions:
            self.assertNotIn("status", rev)
            self.assertNotIn("review", rev)

        # Exact byte conversion + raw preservation
        mem = fields[("gpuSpecs", "memoryBytes")]
        self.assertEqual(mem["value"], 24 * 1024**3)
        self.assertEqual(mem["rawValue"], "24")
        self.assertEqual(mem["rawUnit"], "GiB")

        # Omitted optional fields are never substituted with zero
        self.assertNotIn(("gpuSpecs", "baseClockMHz"), fields)
        self.assertNotIn(("gpuSpecs", "boostClockMHz"), fields)
        self.assertNotIn(("gpuSpecs", "shaderCores"), fields)

    def test_submit_revisions_posts_with_bearer_auth(self) -> None:
        received: list[tuple[str | None, str, dict[str, object]]] = []

        class FakeResponse:
            status = 201

            def __enter__(self) -> FakeResponse:
                return self

            def __exit__(self, *args: object) -> None:
                return None

            def read(self) -> bytes:
                return json.dumps(
                    {"id": "00000000-0000-4000-8000-000000000001"}
                ).encode("utf-8")

        def fake_urlopen(req, timeout: float = 10.0):  # type: ignore[no-untyped-def]
            body = json.loads(io.BytesIO(req.data).read().decode("utf-8"))
            received.append((req.get_header("Authorization"), req.full_url, body))
            return FakeResponse()

        bundle = build_gpu_revisions(FIXTURE_MANIFEST)
        with patch("urllib.request.urlopen", side_effect=fake_urlopen):
            created = submit_revisions(
                bundle["revisions"][:2],
                api_base_url="http://127.0.0.1:4000",
                bearer_token="test-submitter-token-1234",
            )

        self.assertEqual(len(created), 2)
        self.assertEqual(len(received), 2)
        self.assertEqual(received[0][0], "Bearer test-submitter-token-1234")
        self.assertEqual(received[0][1], "http://127.0.0.1:4000/api/v1/revisions")
        self.assertEqual(received[0][2]["entity"], "manufacturer")

    def test_normalized_unit_preserves_vendor_raw_unit(self) -> None:
        manifest = json.loads(json.dumps(FIXTURE_MANIFEST))
        manifest["gpuSpecs"]["memory"] = {
            "rawValue": "24",
            "rawUnit": "GB",
            "normalizedUnit": "GiB",
        }
        bundle = build_gpu_revisions(manifest)
        fields = {(r["entity"], r["field"]): r for r in bundle["revisions"]}
        mem = fields[("gpuSpecs", "memoryBytes")]
        self.assertEqual(mem["value"], 24 * 1024**3)
        self.assertEqual(mem["rawValue"], "24")
        self.assertEqual(mem["rawUnit"], "GB")

    def test_submit_revisions_is_idempotent_on_matching_409(self) -> None:
        bundle = build_gpu_revisions(FIXTURE_MANIFEST)
        target = bundle["revisions"][0]

        class FakeGetResponse:
            status = 200

            def __enter__(self) -> FakeGetResponse:
                return self

            def __exit__(self, *args: object) -> None:
                return None

            def read(self) -> bytes:
                return json.dumps(
                    {
                        **target,
                        "review": {"status": "verified", "reviewerId": "00000000-0000-4000-8000-000000000009", "verifiedAt": "2026-01-16T00:00:00Z"},
                    }
                ).encode("utf-8")

        def fake_urlopen(req, timeout: float = 10.0):  # type: ignore[no-untyped-def]
            if req.get_method() == "POST":
                raise urllib.error.HTTPError(
                    req.full_url,
                    409,
                    "Conflict",
                    hdrs=None,  # type: ignore[arg-type]
                    fp=io.BytesIO(b'{"error":{"code":"CONFLICT"}}'),
                )
            return FakeGetResponse()

        with patch("urllib.request.urlopen", side_effect=fake_urlopen):
            reused = submit_revisions(
                [target],
                api_base_url="http://127.0.0.1:4000",
                bearer_token="test-submitter-token-1234",
            )
        self.assertEqual(len(reused), 1)
        self.assertEqual(reused[0]["id"], target["id"])

    def test_verified_gpu_manifests_normalize_cleanly(self) -> None:
        manifests_dir = Path(__file__).resolve().parents[1] / "manifests" / "gpus"
        files = sorted(manifests_dir.glob("*.json"))
        self.assertGreaterEqual(len(files), 3)
        for path in files:
            manifest = json.loads(path.read_text(encoding="utf-8"))
            bundle = build_gpu_revisions(manifest)
            self.assertEqual(manifest["source"]["kind"], "official")
            self.assertGreaterEqual(len(bundle["revisions"]), 13)


if __name__ == "__main__":
    unittest.main()
