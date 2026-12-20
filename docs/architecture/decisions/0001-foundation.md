# ADR 0001 — MatrixBase foundation

- Status: Accepted
- Decision date: 2026-12-20

## Context

MatrixBase is a data-driven computing and AI platform spanning hardware, model
variants, benchmarks, technology articles and market observations. The first
delivery must establish boundaries without inventing domain data.

## Decision

Use Bun Workspaces and Turborepo. Next.js owns Web rendering and presentation;
Hono owns HTTP API, authorization and business-service entrypoints. PostgreSQL
is the source of truth; Meilisearch, Valkey and pgvector are secondary capabilities.
Keep the Hono backend modular rather than creating independent microservices per
domain. Python ingestion and durable background processing are separate process
boundaries.

REST/OpenAPI contracts belong in shared schema packages. Next.js must not access
PostgreSQL directly; business writes and data permissions belong to Hono. Workers
may reuse explicitly shared domain services. Derived indexes must be rebuildable
from authoritative records. All measurements will retain source, unit, scope,
test environment, and observation/verification time.

## Consequences

Independent Web/API processes allow different deployment and scaling policies,
at the cost of additional HTTP communication. The initial catalog is empty by
design. Production secrets, authentication, external data collection, workers,
search indexing and telemetry are intentionally outside the initialization
checkpoint.
