"""Manifest normalization and HTTP submission pipeline for MatrixBase revisions."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any

from .normalize import (
    deterministic_uuid,
    parse_memory_bytes,
    parse_positive_float,
    parse_positive_int,
    validate_http_url,
    validate_slug,
)

VALID_SOURCE_KINDS = {"official", "independent", "aggregator", "community"}


def _require_non_empty(value: Any, label: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label} must be a non-empty string")
    return value.strip()


def _build_source(raw_source: dict[str, Any]) -> dict[str, Any]:
    kind = _require_non_empty(raw_source.get("kind"), "source.kind")
    if kind not in VALID_SOURCE_KINDS:
        raise ValueError(f"Unsupported source.kind: {kind!r}")
    publisher = _require_non_empty(raw_source.get("publisher"), "source.publisher")
    url = validate_http_url(_require_non_empty(raw_source.get("url"), "source.url"))
    retrieved_at = _require_non_empty(
        raw_source.get("retrievedAt"), "source.retrievedAt"
    )
    locator = _require_non_empty(raw_source.get("locator"), "source.locator")
    source_id = raw_source.get("id") or deterministic_uuid(
        "source", f"{url}|{retrieved_at}|{locator}"
    )
    return {
        "id": source_id,
        "kind": kind,
        "publisher": publisher,
        "url": url,
        "retrievedAt": retrieved_at,
        "locator": locator,
    }


def _revision(
    *,
    entity: str,
    record_id: str,
    field: str,
    value: Any,
    raw_value: str,
    source: dict[str, Any],
    raw_unit: str | None = None,
) -> dict[str, Any]:
    rev_id = deterministic_uuid(
        "revision",
        f"{source['id']}|{entity}|{record_id}|{field}|{json.dumps(value, sort_keys=True)}|{raw_value}|{raw_unit or ''}",
    )
    payload: dict[str, Any] = {
        "id": rev_id,
        "entity": entity,
        "recordId": record_id,
        "field": field,
        "value": value,
        "rawValue": raw_value,
        "source": source,
    }
    if raw_unit is not None:
        payload["rawUnit"] = raw_unit
    return payload


def build_gpu_revisions(manifest: dict[str, Any]) -> dict[str, Any]:
    """Normalize a GPU evidence manifest into CreateRevisionRequest payloads.

    Always emits pending-eligible requests without status/review fields,
    omits unknown optional specs instead of substituting zero, and preserves
    rawValue/rawUnit alongside typed normalized values.
    """
    source = _build_source(manifest["source"])
    m_data = manifest["manufacturer"]
    a_data = manifest["architecture"]
    h_data = manifest["hardware"]
    s_data = manifest["gpuSpecs"]

    m_slug = validate_slug(m_data["slug"])
    m_name = _require_non_empty(m_data["name"], "manufacturer.name")
    m_id = m_data.get("id") or deterministic_uuid("manufacturer", m_slug)

    a_slug = validate_slug(a_data["slug"])
    a_name = _require_non_empty(a_data["name"], "architecture.name")
    a_id = a_data.get("id") or deterministic_uuid("architecture", a_slug)

    h_slug = validate_slug(h_data["slug"])
    h_name = _require_non_empty(h_data["name"], "hardware.name")
    h_id = h_data.get("id") or deterministic_uuid("hardware", h_slug)

    revisions: list[dict[str, Any]] = [
        _revision(
            entity="manufacturer",
            record_id=m_id,
            field="name",
            value=m_name,
            raw_value=m_name,
            source=source,
        ),
        _revision(
            entity="manufacturer",
            record_id=m_id,
            field="slug",
            value=m_slug,
            raw_value=m_slug,
            source=source,
        ),
        _revision(
            entity="architecture",
            record_id=a_id,
            field="name",
            value=a_name,
            raw_value=a_name,
            source=source,
        ),
        _revision(
            entity="architecture",
            record_id=a_id,
            field="slug",
            value=a_slug,
            raw_value=a_slug,
            source=source,
        ),
        _revision(
            entity="architecture",
            record_id=a_id,
            field="manufacturerId",
            value=m_id,
            raw_value=m_slug,
            source=source,
        ),
        _revision(
            entity="hardware",
            record_id=h_id,
            field="name",
            value=h_name,
            raw_value=h_name,
            source=source,
        ),
        _revision(
            entity="hardware",
            record_id=h_id,
            field="slug",
            value=h_slug,
            raw_value=h_slug,
            source=source,
        ),
        _revision(
            entity="hardware",
            record_id=h_id,
            field="manufacturerId",
            value=m_id,
            raw_value=m_slug,
            source=source,
        ),
        _revision(
            entity="hardware",
            record_id=h_id,
            field="kind",
            value="gpu",
            raw_value="gpu",
            source=source,
        ),
    ]

    if h_data.get("releasedOn"):
        released_on = _require_non_empty(h_data["releasedOn"], "hardware.releasedOn")
        revisions.append(
            _revision(
                entity="hardware",
                record_id=h_id,
                field="releasedOn",
                value=released_on,
                raw_value=released_on,
                source=source,
            )
        )

    # Required GPU spec fields
    mem_claim = s_data["memory"]
    mem_raw_value = _require_non_empty(mem_claim["rawValue"], "gpuSpecs.memory.rawValue")
    mem_raw_unit = _require_non_empty(mem_claim["rawUnit"], "gpuSpecs.memory.rawUnit")
    mem_norm_unit = _require_non_empty(
        mem_claim.get("normalizedUnit", mem_raw_unit),
        "gpuSpecs.memory.normalizedUnit",
    )
    mem_bytes = parse_memory_bytes(mem_raw_value, mem_norm_unit)
    mem_type = _require_non_empty(s_data["memoryType"], "gpuSpecs.memoryType")

    revisions.extend(
        [
            _revision(
                entity="gpuSpecs",
                record_id=h_id,
                field="architectureId",
                value=a_id,
                raw_value=a_slug,
                source=source,
            ),
            _revision(
                entity="gpuSpecs",
                record_id=h_id,
                field="memoryBytes",
                value=mem_bytes,
                raw_value=mem_raw_value,
                raw_unit=mem_raw_unit,
                source=source,
            ),
            _revision(
                entity="gpuSpecs",
                record_id=h_id,
                field="memoryType",
                value=mem_type,
                raw_value=mem_type,
                source=source,
            ),
        ]
    )

    # Optional GPU spec fields: omit when absent, never substitute zero.
    optional_int_fields = [
        ("busWidthBits", "bits"),
        ("shaderCores", None),
        ("rayTracingCores", "TFLOPS"),
    ]
    for field, default_unit in optional_int_fields:
        claim = s_data.get(field)
        if claim is None:
            continue
        raw_val = _require_non_empty(claim["rawValue"], f"gpuSpecs.{field}.rawValue")
        raw_unit = claim.get("rawUnit", default_unit)
        revisions.append(
            _revision(
                entity="gpuSpecs",
                record_id=h_id,
                field=field,
                value=parse_positive_int(raw_val),
                raw_value=raw_val,
                raw_unit=raw_unit,
                source=source,
            )
        )

    optional_float_fields = [
        ("bandwidthGBps", "GB/s"),
        ("baseClockMHz", "MHz"),
        ("boostClockMHz", "MHz"),
        ("boardPowerW", "W"),
        ("aiTops", "AI TOPS"),
    ]
    for field, default_unit in optional_float_fields:
        claim = s_data.get(field)
        if claim is None:
            continue
        raw_val = _require_non_empty(claim["rawValue"], f"gpuSpecs.{field}.rawValue")
        raw_unit = claim.get("rawUnit", default_unit)
        revisions.append(
            _revision(
                entity="gpuSpecs",
                record_id=h_id,
                field=field,
                value=parse_positive_float(raw_val),
                raw_value=raw_val,
                raw_unit=raw_unit,
                source=source,
            )
        )

    return {
        "ids": {
            "manufacturerId": m_id,
            "architectureId": a_id,
            "hardwareId": h_id,
            "sourceId": source["id"],
        },
        "revisions": revisions,
    }


def build_model_revisions(manifest: dict[str, Any]) -> dict[str, Any]:
    """Normalize an AI model + variants manifest into CreateRevisionRequest payloads."""
    source = _build_source(manifest["source"])
    m_data = manifest["aiModel"]
    m_slug = validate_slug(m_data["slug"])
    m_name = _require_non_empty(m_data["name"], "aiModel.name")
    m_dev = _require_non_empty(m_data["developer"], "aiModel.developer")
    m_id = m_data.get("id") or deterministic_uuid("aiModel", m_slug)

    revisions: list[dict[str, Any]] = [
        _revision(
            entity="aiModel",
            record_id=m_id,
            field="name",
            value=m_name,
            raw_value=m_name,
            source=source,
        ),
        _revision(
            entity="aiModel",
            record_id=m_id,
            field="slug",
            value=m_slug,
            raw_value=m_slug,
            source=source,
        ),
        _revision(
            entity="aiModel",
            record_id=m_id,
            field="developer",
            value=m_dev,
            raw_value=m_dev,
            source=source,
        ),
    ]

    variant_ids: list[str] = []
    for v_data in manifest.get("variants", []):
        v_slug = validate_slug(v_data["slug"])
        v_name = _require_non_empty(v_data["name"], "variant.name")
        v_id = v_data.get("id") or deterministic_uuid("modelVariant", v_slug)
        variant_ids.append(v_id)

        revisions.extend(
            [
                _revision(
                    entity="modelVariant",
                    record_id=v_id,
                    field="name",
                    value=v_name,
                    raw_value=v_name,
                    source=source,
                ),
                _revision(
                    entity="modelVariant",
                    record_id=v_id,
                    field="slug",
                    value=v_slug,
                    raw_value=v_slug,
                    source=source,
                ),
                _revision(
                    entity="modelVariant",
                    record_id=v_id,
                    field="modelId",
                    value=m_id,
                    raw_value=m_slug,
                    source=source,
                ),
            ]
        )

        params_claim = v_data.get("parameters")
        if params_claim is not None:
            raw_val = _require_non_empty(
                params_claim["rawValue"], "variant.parameters.rawValue"
            )
            norm_val = params_claim.get("normalizedValue", raw_val)
            revisions.append(
                _revision(
                    entity="modelVariant",
                    record_id=v_id,
                    field="parameters",
                    value=parse_positive_int(str(norm_val)),
                    raw_value=raw_val,
                    raw_unit=params_claim.get("rawUnit"),
                    source=source,
                )
            )

        precision_claim = v_data.get("precision")
        if precision_claim is not None:
            if isinstance(precision_claim, dict):
                prec_val = _require_non_empty(
                    precision_claim["value"], "variant.precision.value"
                )
                prec_raw = _require_non_empty(
                    precision_claim.get("rawValue", prec_val),
                    "variant.precision.rawValue",
                )
            else:
                prec_val = _require_non_empty(precision_claim, "variant.precision")
                prec_raw = prec_val
            revisions.append(
                _revision(
                    entity="modelVariant",
                    record_id=v_id,
                    field="precision",
                    value=prec_val,
                    raw_value=prec_raw,
                    source=source,
                )
            )

        ctx_claim = v_data.get("contextTokens")
        if ctx_claim is not None:
            raw_val = _require_non_empty(
                ctx_claim["rawValue"], "variant.contextTokens.rawValue"
            )
            norm_val = ctx_claim.get("normalizedValue", raw_val)
            revisions.append(
                _revision(
                    entity="modelVariant",
                    record_id=v_id,
                    field="contextTokens",
                    value=parse_positive_int(str(norm_val)),
                    raw_value=raw_val,
                    raw_unit=ctx_claim.get("rawUnit", "tokens"),
                    source=source,
                )
            )

    return {
        "ids": {
            "aiModelId": m_id,
            "variantIds": variant_ids,
            "sourceId": source["id"],
        },
        "revisions": revisions,
    }


def build_benchmark_revisions(manifest: dict[str, Any]) -> dict[str, Any]:
    """Normalize a benchmark definition and optional verified results into revisions."""
    source = _build_source(manifest["source"])
    b_data = manifest["benchmark"]
    b_slug = validate_slug(b_data["slug"])
    b_name = _require_non_empty(b_data["name"], "benchmark.name")
    b_version = _require_non_empty(b_data["version"], "benchmark.version")
    b_metric = _require_non_empty(b_data["metric"], "benchmark.metric")
    b_unit = _require_non_empty(b_data["unit"], "benchmark.unit")
    higher_is_better = b_data.get("higherIsBetter")
    if not isinstance(higher_is_better, bool):
        raise ValueError("benchmark.higherIsBetter must be a boolean")
    b_id = b_data.get("id") or deterministic_uuid("benchmark", b_slug)

    revisions: list[dict[str, Any]] = [
        _revision(
            entity="benchmark",
            record_id=b_id,
            field="name",
            value=b_name,
            raw_value=b_name,
            source=source,
        ),
        _revision(
            entity="benchmark",
            record_id=b_id,
            field="slug",
            value=b_slug,
            raw_value=b_slug,
            source=source,
        ),
        _revision(
            entity="benchmark",
            record_id=b_id,
            field="version",
            value=b_version,
            raw_value=b_version,
            source=source,
        ),
        _revision(
            entity="benchmark",
            record_id=b_id,
            field="metric",
            value=b_metric,
            raw_value=b_metric,
            source=source,
        ),
        _revision(
            entity="benchmark",
            record_id=b_id,
            field="unit",
            value=b_unit,
            raw_value=b_unit,
            source=source,
        ),
        _revision(
            entity="benchmark",
            record_id=b_id,
            field="higherIsBetter",
            value=higher_is_better,
            raw_value="true" if higher_is_better else "false",
            source=source,
        ),
    ]

    result_ids: list[str] = []
    for r_data in manifest.get("results", []):
        hw_slug = r_data.get("hardwareSlug")
        hw_id = r_data.get("hardwareId") or deterministic_uuid(
            "hardware", validate_slug(hw_slug)
        )
        variant_slug = r_data.get("variantSlug")
        variant_id = r_data.get("variantId") or (
            deterministic_uuid("modelVariant", validate_slug(variant_slug))
            if variant_slug
            else None
        )
        scope = _require_non_empty(r_data["scope"], "result.scope")
        observed_at = _require_non_empty(r_data["observedAt"], "result.observedAt")
        env = r_data["environment"]
        norm_env = {
            "os": _require_non_empty(env["os"], "result.environment.os"),
            "driver": _require_non_empty(env["driver"], "result.environment.driver"),
            "runtime": _require_non_empty(env["runtime"], "result.environment.runtime"),
            "configuration": _require_non_empty(
                env["configuration"], "result.environment.configuration"
            ),
        }
        val_claim = r_data["value"]
        val_raw = _require_non_empty(val_claim["rawValue"], "result.value.rawValue")
        val_unit = val_claim.get("rawUnit", b_unit)
        val_num = parse_positive_float(val_raw)

        r_id = r_data.get("id") or deterministic_uuid(
            "benchmarkResult",
            f"{b_id}|{hw_id}|{variant_id or ''}|{scope}|{observed_at}|{json.dumps(norm_env, sort_keys=True)}",
        )
        result_ids.append(r_id)

        revisions.extend(
            [
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="benchmarkId",
                    value=b_id,
                    raw_value=b_slug,
                    source=source,
                ),
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="hardwareId",
                    value=hw_id,
                    raw_value=hw_slug or hw_id,
                    source=source,
                ),
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="value",
                    value=val_num,
                    raw_value=val_raw,
                    raw_unit=val_unit,
                    source=source,
                ),
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="scope",
                    value=scope,
                    raw_value=scope,
                    source=source,
                ),
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="environment",
                    value=norm_env,
                    raw_value=json.dumps(norm_env, sort_keys=True),
                    source=source,
                ),
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="observedAt",
                    value=observed_at,
                    raw_value=observed_at,
                    source=source,
                ),
            ]
        )
        if variant_id is not None:
            revisions.append(
                _revision(
                    entity="benchmarkResult",
                    record_id=r_id,
                    field="variantId",
                    value=variant_id,
                    raw_value=variant_slug or variant_id,
                    source=source,
                )
            )

    return {
        "ids": {
            "benchmarkId": b_id,
            "resultIds": result_ids,
            "sourceId": source["id"],
        },
        "revisions": revisions,
    }


def build_manifest_revisions(manifest: dict[str, Any]) -> dict[str, Any]:
    """Dispatch a GPU, AI model, or benchmark manifest to the right builder."""
    if "gpuSpecs" in manifest:
        return build_gpu_revisions(manifest)
    if "aiModel" in manifest:
        return build_model_revisions(manifest)
    if "benchmark" in manifest:
        return build_benchmark_revisions(manifest)
    raise ValueError(
        "Unsupported manifest format: expected one of 'gpuSpecs', 'aiModel', or 'benchmark'"
    )


def _fetch_existing_revision(
    api_base_url: str,
    revision_id: str,
    timeout_seconds: float,
) -> dict[str, Any] | None:
    url = f"{api_base_url.rstrip('/')}/api/v1/revisions/{revision_id}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError:
        return None
    return None


def submit_revisions(
    revisions: list[dict[str, Any]],
    *,
    api_base_url: str,
    bearer_token: str,
    timeout_seconds: float = 10.0,
) -> list[dict[str, Any]]:
    """Submit normalized revisions as pending to the MatrixBase API.

    Idempotently reuses an already-stored revision when its deterministic UUID
    and payload match an identical prior submission.
    """
    endpoint = f"{api_base_url.rstrip('/')}/api/v1/revisions"
    created: list[dict[str, Any]] = []

    for payload in revisions:
        body = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            endpoint,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {bearer_token}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
                if resp.status != 201:
                    raise RuntimeError(
                        f"Unexpected status {resp.status} for {payload['entity']}.{payload['field']}"
                    )
                created.append(json.loads(resp.read().decode("utf-8")))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            rev_id = payload.get("id")
            if exc.code == 409 and isinstance(rev_id, str):
                existing = _fetch_existing_revision(
                    api_base_url, rev_id, timeout_seconds
                )
                if (
                    existing is not None
                    and existing.get("entity") == payload["entity"]
                    and existing.get("recordId") == payload["recordId"]
                    and existing.get("field") == payload["field"]
                    and existing.get("value") == payload["value"]
                    and existing.get("source", {}).get("id") == payload["source"]["id"]
                ):
                    created.append(existing)
                    continue
            raise RuntimeError(
                f"API rejected {payload['entity']}.{payload['field']} ({exc.code}): {detail}"
            ) from exc

    return created
