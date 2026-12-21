from __future__ import annotations

import io
import json
from pathlib import Path
import unittest
import urllib.error
from unittest.mock import patch

from matrixbase_ingestion import (
    AmbiguousUnitError,
    build_benchmark_revisions,
    build_gpu_revisions,
    build_manifest_revisions,
    build_model_revisions,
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
        "aiTops": {"rawValue": "3352", "rawUnit": "AI TOPS"},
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

        ai_tops = fields[("gpuSpecs", "aiTops")]
        self.assertEqual(ai_tops["value"], 3352)
        self.assertEqual(ai_tops["rawValue"], "3352")
        self.assertEqual(ai_tops["rawUnit"], "AI TOPS")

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
            # Manifests omit unknown optional specs; 12 is the required minimum.
            self.assertGreaterEqual(len(bundle["revisions"]), 12)
            fields = {(rev["entity"], rev["field"]) for rev in bundle["revisions"]}
            self.assertIn(("gpuSpecs", "memoryBytes"), fields)
            self.assertIn(("gpuSpecs", "memoryType"), fields)

    def test_verified_benchmark_manifests_normalize_cleanly(self) -> None:
        manifests_dir = (
            Path(__file__).resolve().parents[1] / "manifests" / "benchmarks"
        )
        files = sorted(manifests_dir.glob("*.json"))
        self.assertGreaterEqual(len(files), 1)
        for path in files:
            manifest = json.loads(path.read_text(encoding="utf-8"))
            self.assertIn(manifest["source"]["kind"], {"official", "independent"})
            self.assertGreaterEqual(len(manifest["results"]), 1)
            bundle = build_manifest_revisions(manifest)
            fields = {(r["entity"], r["field"]): r for r in bundle["revisions"]}
            for field in (
                "name",
                "slug",
                "version",
                "metric",
                "unit",
                "higherIsBetter",
            ):
                self.assertIn(("benchmark", field), fields)
            for result_id in bundle["ids"]["resultIds"]:
                env_rev = next(
                    r
                    for r in bundle["revisions"]
                    if r["entity"] == "benchmarkResult"
                    and r["recordId"] == result_id
                    and r["field"] == "environment"
                )
                self.assertEqual(
                    set(env_rev["value"].keys()),
                    {"os", "driver", "runtime", "configuration"},
                )
                for value in env_rev["value"].values():
                    self.assertTrue(value.strip())
                self.assertIn(
                    ("benchmarkResult", "value"),
                    {
                        (r["entity"], r["field"])
                        for r in bundle["revisions"]
                        if r["recordId"] == result_id
                    },
                )

    def test_benchmark_environment_requires_all_fields(self) -> None:
        fixture = {
            "source": FIXTURE_MANIFEST["source"],
            "benchmark": {
                "name": "Fixture Throughput Suite",
                "slug": "fixture-throughput-suite",
                "version": "1.0",
                "metric": "Throughput",
                "unit": "tokens/s",
                "higherIsBetter": True,
            },
            "results": [
                {
                    "hardwareSlug": "fixture-gpu-24g",
                    "value": {"rawValue": "124.5", "rawUnit": "tokens/s"},
                    "scope": "fixture",
                    "observedAt": "2026-01-14T12:00:00Z",
                    "environment": {
                        "os": "Ubuntu 24.04",
                        "driver": "  ",
                        "runtime": "CUDA 12.6",
                        "configuration": "ctx=4096",
                    },
                }
            ],
        }
        with self.assertRaises(ValueError):
            build_benchmark_revisions(fixture)
        fixture["results"][0]["environment"]["driver"] = "565.57.01"
        del fixture["results"][0]["environment"]["configuration"]
        with self.assertRaises(KeyError):
            build_benchmark_revisions(fixture)

    def test_verified_model_manifests_normalize_cleanly(self) -> None:
        manifests_dir = Path(__file__).resolve().parents[1] / "manifests" / "models"
        files = sorted(manifests_dir.glob("*.json"))
        self.assertGreaterEqual(len(files), 3)
        for path in files:
            manifest = json.loads(path.read_text(encoding="utf-8"))
            bundle = build_manifest_revisions(manifest)
            self.assertEqual(manifest["source"]["kind"], "official")
            self.assertEqual(len(bundle["ids"]["variantIds"]), 1)
            fields = {(r["entity"], r["field"]): r for r in bundle["revisions"]}
            self.assertIn(("aiModel", "name"), fields)
            self.assertIn(("aiModel", "developer"), fields)
            self.assertIn(("modelVariant", "parameters"), fields)
            self.assertIn(("modelVariant", "precision"), fields)
            self.assertIn(("modelVariant", "contextTokens"), fields)

    def test_build_benchmark_revisions_preserves_environment_and_scope(self) -> None:
        fixture = {
            "source": FIXTURE_MANIFEST["source"],
            "benchmark": {
                "name": "Fixture Throughput Suite",
                "slug": "fixture-throughput-suite",
                "version": "1.0",
                "metric": "Throughput",
                "unit": "tokens/s",
                "higherIsBetter": True,
            },
            "results": [
                {
                    "hardwareSlug": "fixture-gpu-24g",
                    "variantSlug": "fixture-model-8b",
                    "value": {"rawValue": "124.5", "rawUnit": "tokens/s"},
                    "scope": "tg128-q4-k-m",
                    "observedAt": "2026-01-14T12:00:00Z",
                    "environment": {
                        "os": "Ubuntu 24.04",
                        "driver": "565.57.01",
                        "runtime": "llama.cpp b4500 CUDA 12.6",
                        "configuration": "ctx=4096, ngl=99, fa=1",
                    },
                }
            ],
        }
        bundle = build_benchmark_revisions(fixture)
        self.assertEqual(len(bundle["ids"]["resultIds"]), 1)
        fields = {(r["entity"], r["field"]): r for r in bundle["revisions"]}
        self.assertEqual(fields[("benchmark", "higherIsBetter")]["value"], True)
        self.assertAlmostEqual(fields[("benchmarkResult", "value")]["value"], 124.5)
        self.assertEqual(
            fields[("benchmarkResult", "environment")]["value"]["runtime"],
            "llama.cpp b4500 CUDA 12.6",
        )
        self.assertIn(("benchmarkResult", "variantId"), fields)


if __name__ == "__main__":
    unittest.main()
