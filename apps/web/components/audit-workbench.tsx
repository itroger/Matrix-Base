"use client";

import { AuditEventListResponse } from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { authClient } from "../lib/auth-client";

const ACTIONS = [
  "",
  "record.publish",
  "revision.verify",
  "revision.reject",
  "comment.create",
  "evidence.upload",
] as const;

export function AuditWorkbench() {
  const t = useTranslations("Audit");
  const session = authClient.useSession();
  const user = session.data?.user;
  const role =
    typeof user?.role === "string" ? user.role : ("submitter" as const);
  const canView = role === "reviewer" || role === "admin";
  const [action, setAction] = useState("");
  const [query, setQuery] = useState("");

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["audit", action, query],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: "50" });
      if (action) params.set("action", action);
      if (query.trim()) params.set("targetId", query.trim());
      const response = await fetch(`/api/v1/audit?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = AuditEventListResponse.safeParse(await response.json());
      if (!parsed.success) throw new Error("Unexpected audit response");
      return parsed.data.items;
    },
    enabled: canView,
    staleTime: 10_000,
  });

  if (session.isPending) {
    return (
      <Card className="mt-8 p-8 text-sm text-muted-foreground">
        {t("loading")}
      </Card>
    );
  }

  if (!canView) {
    return (
      <Card className="mt-8 p-8">
        <h2 className="text-lg font-semibold">{t("signInTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("signInBody")}</p>
        <Link
          href="/review"
          className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          {t("signInLink")}
        </Link>
      </Card>
    );
  }

  const items = data ?? [];

  return (
    <div className="mt-8 space-y-4">
      <Card className="p-4">
        <fieldset
          aria-label={t("filterLabel")}
          className="m-0 flex flex-wrap items-end gap-3 border-0 p-0"
        >
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t("searchLabel")}
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchLabel")}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {t("actionLabel")}
            <select
              value={action}
              onChange={(event) => setAction(event.target.value)}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
            >
              {ACTIONS.map((value) => (
                <option key={value || "all"} value={value}>
                  {value || t("allActions")}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium hover:border-primary disabled:opacity-50"
          >
            <RefreshCw
              size={13}
              aria-hidden="true"
              className={isFetching ? "animate-spin" : ""}
            />
            {isFetching ? t("refreshing") : t("refresh")}
          </button>
        </fieldset>
      </Card>

      {isError ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">{t("unavailableTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-8">
          <h2 className="text-lg font-semibold">{t("emptyTitle")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("emptyBody")}</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="border-b border-border px-4 py-3 text-xs text-muted-foreground">
            {t("showingCount", { count: items.length })}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("colTime")}</th>
                  <th className="px-4 py-3 font-medium">{t("colActor")}</th>
                  <th className="px-4 py-3 font-medium">{t("colAction")}</th>
                  <th className="px-4 py-3 font-medium">{t("colTarget")}</th>
                  <th className="px-4 py-3 font-medium">{t("colSummary")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((event) => (
                  <tr key={event.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                      {event.createdAt.slice(0, 19).replace("T", " ")}Z
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-mono">
                        {event.actorId.slice(0, 8)}…
                      </div>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase">
                        {event.actorRole}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-medium text-primary">
                        {event.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium">{event.targetType}</div>
                      <div
                        className="font-mono text-muted-foreground"
                        title={event.targetId}
                      >
                        {event.targetId.length > 16
                          ? `${event.targetId.slice(0, 16)}…`
                          : event.targetId}
                      </div>
                    </td>
                    <td className="max-w-md px-4 py-3 text-xs">
                      {event.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
