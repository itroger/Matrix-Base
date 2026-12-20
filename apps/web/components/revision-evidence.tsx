"use client";

import { EvidenceArtifactListResponse } from "@matrixbase/schemas";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { getApiV1RevisionsIdEvidence } from "../lib/generated/api";

export function RevisionEvidence({ revisionId }: { revisionId: string }) {
  const t = useTranslations("Review");
  const { data } = useQuery({
    queryKey: ["revision-evidence", revisionId],
    queryFn: async () => {
      const body = await getApiV1RevisionsIdEvidence(revisionId);
      const parsed = EvidenceArtifactListResponse.safeParse(body);
      if (!parsed.success) throw new Error("Unexpected evidence response");
      return parsed.data.items;
    },
    staleTime: 60_000,
  });

  if (!data || data.length === 0) return null;

  return (
    <div className="space-y-0.5 text-xs">
      <span className="text-muted-foreground">{t("evidenceSnapshots")}</span>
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
