import assert from "node:assert/strict";
import { SQL } from "bun";

const connectionString = Bun.env.DATABASE_URL ?? "";
if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const sql = new SQL(connectionString, {
  max: 1,
  idleTimeout: 10,
  connectionTimeout: 3,
});

const id = () => crypto.randomUUID();

async function expectConstraintFailure(
  tx: SQL,
  label: string,
  fn: () => Promise<unknown>,
) {
  await tx`SAVEPOINT sp`;
  let failed = false;
  try {
    await fn();
  } catch {
    failed = true;
    await tx`ROLLBACK TO SAVEPOINT sp`;
  } finally {
    await tx`RELEASE SAVEPOINT sp`;
  }
  assert.equal(
    failed,
    true,
    `Expected PostgreSQL constraint failure: ${label}`,
  );
}

try {
  await sql
    .begin(async (tx) => {
      const manufacturerId = id();
      const architectureId = id();
      const gpuId = id();
      const cpuId = id();
      const modelId = id();
      const variantId = id();
      const benchmarkId = id();
      const sourceId = id();
      const reviewerId = id();

      // 1. Valid manufacturer + unique slug enforcement
      await tx`
      INSERT INTO manufacturers (id, name, slug)
      VALUES (${manufacturerId}, 'Fixture Corp', 'fixture-corp')
    `;
      await expectConstraintFailure(
        tx,
        "duplicate manufacturer slug",
        () =>
          tx`
        INSERT INTO manufacturers (id, name, slug)
        VALUES (${id()}, 'Another Corp', 'fixture-corp')
      `,
      );
      await expectConstraintFailure(
        tx,
        "invalid manufacturer slug format",
        () =>
          tx`
        INSERT INTO manufacturers (id, name, slug)
        VALUES (${id()}, 'Bad Slug', 'Bad_Slug')
      `,
      );

      // 2. Architecture FK to manufacturer
      await expectConstraintFailure(
        tx,
        "architecture missing manufacturer FK",
        () =>
          tx`
        INSERT INTO architectures (id, name, slug, manufacturer_id)
        VALUES (${id()}, 'Orphan Arch', 'orphan-arch', ${id()})
      `,
      );
      await tx`
      INSERT INTO architectures (id, name, slug, manufacturer_id)
      VALUES (${architectureId}, 'Fixture Arch', 'fixture-arch', ${manufacturerId})
    `;

      // 3. Hardware GPU and CPU rows + GPU-only gpu_specs enforcement
      await tx`
      INSERT INTO hardware (id, name, slug, manufacturer_id, kind, released_on)
      VALUES
        (${gpuId}, 'Fixture GPU', 'fixture-gpu', ${manufacturerId}, 'gpu', '2026-01-15'),
        (${cpuId}, 'Fixture CPU', 'fixture-cpu', ${manufacturerId}, 'cpu', '2026-01-15')
    `;

      const twentyFourGiB = 24 * 1024 * 1024 * 1024; // 25,769,803,776 (> 32-bit int)
      await tx`
      INSERT INTO gpu_specs (
        hardware_id, architecture_id, memory_bytes, memory_type,
        bus_width_bits, bandwidth_gbps, base_clock_mhz, boost_clock_mhz,
        board_power_w, shader_cores
      )
      VALUES (
        ${gpuId}, ${architectureId}, ${twentyFourGiB}, 'GDDR7',
        384, 1792.0, 2010.0, 2407.5, 450.0, 21760
      )
    `;
      const [storedGpu] = await tx`
      SELECT memory_bytes::text AS memory_bytes FROM gpu_specs WHERE hardware_id = ${gpuId}
    `;
      assert.equal(Number(storedGpu?.memory_bytes), twentyFourGiB);

      await expectConstraintFailure(
        tx,
        "gpu_specs for non-gpu hardware",
        () =>
          tx`
        INSERT INTO gpu_specs (hardware_id, architecture_id, memory_bytes, memory_type)
        VALUES (${cpuId}, ${architectureId}, ${twentyFourGiB}, 'DDR5')
      `,
      );
      await expectConstraintFailure(
        tx,
        "changing hardware.kind away from gpu while gpu_specs exists",
        () =>
          tx`
          UPDATE hardware SET kind = 'cpu' WHERE id = ${gpuId}
        `,
      );
      await expectConstraintFailure(
        tx,
        "negative gpu memory_bytes",
        () =>
          tx`
        UPDATE gpu_specs SET memory_bytes = 0 WHERE hardware_id = ${gpuId}
      `,
      );

      // 4. AI model + variant (64-bit parameter count) + benchmark + result
      await tx`
      INSERT INTO ai_models (id, name, slug, developer)
      VALUES (${modelId}, 'Fixture Model', 'fixture-model', 'Fixture Lab')
    `;
      const seventyBillion = 70_000_000_000;
      await tx`
      INSERT INTO model_variants (id, name, slug, model_id, parameters, precision, context_tokens)
      VALUES (${variantId}, 'Fixture 70B', 'fixture-70b', ${modelId}, ${seventyBillion}, 'FP16', 131072)
    `;
      await tx`
      INSERT INTO benchmarks (id, name, slug, version, metric, unit, higher_is_better)
      VALUES (${benchmarkId}, 'Fixture Bench', 'fixture-bench-v1', '1.0', 'throughput', 'tokens/s', true)
    `;
      await tx`
      INSERT INTO benchmark_results (id, benchmark_id, hardware_id, variant_id, value, scope, environment, observed_at)
      VALUES (
        ${id()}, ${benchmarkId}, ${gpuId}, ${variantId}, 0, 'single-gpu',
        ${{ os: "Linux", driver: "570.0", runtime: "vLLM", configuration: "bf16" }},
        '2026-01-20T00:00:00Z'
      )
    `;
      await expectConstraintFailure(
        tx,
        "benchmark_results missing environment field",
        () =>
          tx`
          INSERT INTO benchmark_results (id, benchmark_id, hardware_id, value, scope, environment, observed_at)
          VALUES (
            ${id()}, ${benchmarkId}, ${gpuId}, 100, 'single-gpu',
            ${{ os: "Linux", driver: "570.0", runtime: "vLLM" }},
            '2026-01-20T00:00:00Z'
          )
        `,
      );

      // 5. Data sources + data revisions invariants
      await tx`
      INSERT INTO data_sources (id, kind, publisher, url, retrieved_at, locator)
      VALUES (${sourceId}, 'official', 'Fixture Corp', 'https://example.org/specs', '2026-01-10T00:00:00Z', 'Table 1')
    `;
      await expectConstraintFailure(
        tx,
        "non-http data_source url",
        () =>
          tx`
        INSERT INTO data_sources (id, kind, publisher, url, retrieved_at, locator)
        VALUES (${id()}, 'official', 'Fixture Corp', 'ftp://example.org/specs', '2026-01-10T00:00:00Z', 'Table 1')
      `,
      );

      const rev1 = id();
      const rev2 = id();
      const rev3 = id();

      // Verified root revision
      await tx`
      INSERT INTO data_revisions (
        id, entity, record_id, field, value, source_id, raw_value, raw_unit,
        status, reviewer_id, reviewed_at
      )
      VALUES (
        ${rev1}, 'gpuSpecs', ${gpuId}, 'boardPowerW', '450'::jsonb, ${sourceId}, '450', 'W',
        'verified', ${reviewerId}, '2026-01-11T00:00:00Z'
      )
    `;

      // Multiple conflicting pending revisions for the same field are allowed
      await tx`
      INSERT INTO data_revisions (
        id, entity, record_id, field, value, source_id, raw_value, raw_unit, status
      )
      VALUES
        (${id()}, 'gpuSpecs', ${gpuId}, 'boardPowerW', '460'::jsonb, ${sourceId}, '460', 'W', 'pending'),
        (${id()}, 'gpuSpecs', ${gpuId}, 'boardPowerW', '455'::jsonb, ${sourceId}, '455', 'W', 'pending')
    `;

      // Second verified root for the same field must fail
      await expectConstraintFailure(
        tx,
        "duplicate verified root revision",
        () =>
          tx`
        INSERT INTO data_revisions (
          id, entity, record_id, field, value, source_id, raw_value, raw_unit,
          status, reviewer_id, reviewed_at
        )
        VALUES (
          ${id()}, 'gpuSpecs', ${gpuId}, 'boardPowerW', '460'::jsonb, ${sourceId}, '460', 'W',
          'verified', ${reviewerId}, '2026-01-12T00:00:00Z'
        )
      `,
      );

      // Verified successor superseding rev1 succeeds
      await tx`
      INSERT INTO data_revisions (
        id, entity, record_id, field, value, source_id, raw_value, raw_unit,
        status, reviewer_id, reviewed_at, supersedes_id
      )
      VALUES (
        ${rev2}, 'gpuSpecs', ${gpuId}, 'boardPowerW', '455'::jsonb, ${sourceId}, '455', 'W',
        'verified', ${reviewerId}, '2026-01-12T00:00:00Z', ${rev1}
      )
    `;

      // Forking the verified chain (another verified revision superseding rev1) must fail
      await expectConstraintFailure(
        tx,
        "stale predecessor verified chain fork",
        () =>
          tx`
          INSERT INTO data_revisions (
            id, entity, record_id, field, value, source_id, raw_value, raw_unit,
            status, reviewer_id, reviewed_at, supersedes_id
          )
          VALUES (
            ${id()}, 'gpuSpecs', ${gpuId}, 'boardPowerW', '470'::jsonb, ${sourceId}, '470', 'W',
            'verified', ${reviewerId}, '2026-01-13T00:00:00Z', ${rev1}
          )
        `,
      );

      // Cross-field supersede must fail
      await expectConstraintFailure(
        tx,
        "cross-field supersede",
        () =>
          tx`
        INSERT INTO data_revisions (
          id, entity, record_id, field, value, source_id, raw_value, raw_unit,
          status, supersedes_id
        )
        VALUES (
          ${id()}, 'gpuSpecs', ${gpuId}, 'boostClockMHz', '2500'::jsonb, ${sourceId}, '2500', 'MHz',
          'pending', ${rev1}
        )
      `,
      );

      // Self-supersede must fail
      await expectConstraintFailure(
        tx,
        "self-supersede",
        () =>
          tx`
        INSERT INTO data_revisions (
          id, entity, record_id, field, value, source_id, raw_value, raw_unit,
          status, supersedes_id
        )
        VALUES (
          ${rev3}, 'gpuSpecs', ${gpuId}, 'boostClockMHz', '2500'::jsonb, ${sourceId}, '2500', 'MHz',
          'pending', ${rev3}
        )
      `,
      );

      // Immutable primary key field must fail
      await expectConstraintFailure(
        tx,
        "mutating gpuSpecs.hardwareId",
        () =>
          tx`
        INSERT INTO data_revisions (
          id, entity, record_id, field, value, source_id, raw_value, status
        )
        VALUES (
          ${id()}, 'gpuSpecs', ${gpuId}, 'hardwareId', to_jsonb(${gpuId}::text), ${sourceId}, ${gpuId}, 'pending'
        )
      `,
      );

      // Rejected without reason must fail
      await expectConstraintFailure(
        tx,
        "rejected revision missing reason",
        () =>
          tx`
        INSERT INTO data_revisions (
          id, entity, record_id, field, value, source_id, raw_value,
          status, reviewer_id, reviewed_at
        )
        VALUES (
          ${id()}, 'gpuSpecs', ${gpuId}, 'boostClockMHz', '2500'::jsonb, ${sourceId}, '2500',
          'rejected', ${reviewerId}, '2026-01-12T00:00:00Z'
        )
      `,
      );

      // Roll back the entire verification transaction so zero fixture rows persist.
      throw new Error("__ROLLBACK_VERIFICATION__");
    })
    .catch((error: unknown) => {
      if (
        error instanceof Error &&
        error.message === "__ROLLBACK_VERIFICATION__"
      ) {
        return;
      }
      throw error;
    });

  console.log(
    "PostgreSQL M2 storage constraints OK (all fixtures rolled back)",
  );
} finally {
  await sql.close();
}
