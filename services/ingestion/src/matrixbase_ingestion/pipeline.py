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
