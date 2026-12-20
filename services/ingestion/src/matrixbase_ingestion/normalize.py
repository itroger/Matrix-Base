"""Deterministic unit normalization and validation helpers following M1 rules."""

from __future__ import annotations

import math
import re
import uuid
from decimal import Decimal, InvalidOperation

MATRIXBASE_NAMESPACE = uuid.UUID("6ba7b810-9dad-11d1-80b4-00c04fd430c8")
SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
HTTP_URL_RE = re.compile(r"^https?://\S+$", re.IGNORECASE)

MEMORY_UNIT_MULTIPLIERS: dict[str, int] = {
    "B": 1,
    "MiB": 1024**2,
    "GiB": 1024**3,
    "MB": 1000**2,
    "GB": 1000**3,
}


class AmbiguousUnitError(ValueError):
    """Raised when a capacity or measurement unit is ambiguous and must be held for review."""


def deterministic_uuid(kind: str, key: str) -> str:
    """Return a deterministic UUIDv5 for an entity kind and canonical key."""
    return str(uuid.uuid5(MATRIXBASE_NAMESPACE, f"matrixbase:{kind}:{key}"))


def validate_slug(value: str) -> str:
    if not isinstance(value, str) or not SLUG_RE.match(value):
        raise ValueError(f"Invalid slug: {value!r}")
    return value


def validate_http_url(value: str) -> str:
    if not isinstance(value, str) or not HTTP_URL_RE.match(value):
        raise ValueError(f"Invalid HTTP(S) URL: {value!r}")
    return value


def parse_memory_bytes(raw_value: str, raw_unit: str) -> int:
    """Convert an explicit memory capacity string and unit to exact integer bytes.

    Converts GiB/MiB with powers of 2 and GB/MB with powers of 10.
    Raises AmbiguousUnitError for unknown or ambiguous units so they are held for review.
    """
    unit = raw_unit.strip()
    if unit not in MEMORY_UNIT_MULTIPLIERS:
        raise AmbiguousUnitError(
            f"Unsupported or ambiguous memory unit {raw_unit!r}; hold for review"
        )
    try:
        amount = Decimal(raw_value.strip())
    except InvalidOperation as exc:
        raise ValueError(f"Invalid numeric memory value: {raw_value!r}") from exc

    if not amount.is_finite() or amount <= 0:
        raise ValueError(f"Memory value must be positive and finite: {raw_value!r}")

    exact_bytes = amount * MEMORY_UNIT_MULTIPLIERS[unit]
    if exact_bytes != exact_bytes.to_integral_value():
        raise ValueError(
            f"Capacity {raw_value!r} {unit} does not resolve to an exact integer byte count"
        )
    return int(exact_bytes)


def parse_positive_int(raw_value: str) -> int:
    cleaned = raw_value.strip().replace(",", "")
    if not cleaned.isdigit():
        raise ValueError(f"Expected positive integer: {raw_value!r}")
    value = int(cleaned)
    if value <= 0:
        raise ValueError(f"Expected positive integer: {raw_value!r}")
    return value


def parse_positive_float(raw_value: str) -> float:
    cleaned = raw_value.strip().replace(",", "")
    try:
        value = float(cleaned)
    except ValueError as exc:
        raise ValueError(f"Expected positive number: {raw_value!r}") from exc
    if not math.isfinite(value) or value <= 0:
        raise ValueError(f"Expected positive finite number: {raw_value!r}")
    return value
