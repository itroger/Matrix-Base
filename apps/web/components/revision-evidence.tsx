"use client";

import { EvidenceArtifactListResponse } from "@matrixbase/schemas";
import { useQuery } from "@tanstack/react-query";

export function RevisionEvidence({ revisionId }: { revisionId: string }) {
  const { data } = useQuery({
    queryKey: ["revision-evidence", revisionId],
    queryFn: async () => {
      const response = await fetch(
        `/api/v1/revisions/${encodeURIComponent(revisionId)}/evidence`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = EvidenceArtifactListResponse.safeParse(
        await response.json(),
      );
      if (!parsed.success) throw new Error("Unexpected evidence response");
      return parsed.data.items;
    },
    staleTime: 60_000,
  });

  if (!data || data.length === 0) return null;

  return (
    <div className="space-y-0.5 text-xs">
      <span className="text-muted-foreground">Evidence snapshots:</span>
      {data.map((item) => (
        <a
          key={item.id}
          href={`/api/v1/evidence/${item.id}`}
          title={`SHA-256 ${item.sha256}`}
          className="block truncate font-mono text-primary underline-offset-2 hover:underline"
        >
          {item.originalFilename ?? `${item.id.slice(0, 8)}…`} ·{" "}
          {item.byteSize.toLocaleString("en-US")} B
        </a>
      ))}
    </div>
  );
}
