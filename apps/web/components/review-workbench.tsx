"use client";

import {
  type DataRevision,
  type DomainEntityName,
  RevisionListResponse,
} from "@matrixbase/schemas";
import { Card } from "@matrixbase/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import {
  type ColumnDef,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { type FormEvent, useCallback, useMemo, useState } from "react";
import { ApiClientError } from "../lib/api-mutator";
import { authClient } from "../lib/auth-client";
import {
  getApiV1Revisions,
  postApiV1Publish,
  postApiV1RevisionsIdReview,
} from "../lib/generated/api";
import { RevisionComments } from "./revision-comments";
import { RevisionEvidence } from "./revision-evidence";

const ENTITIES: readonly DomainEntityName[] = [
  "manufacturer",
  "architecture",
  "hardware",
  "gpuSpecs",
  "aiModel",
  "modelVariant",
  "benchmark",
  "benchmarkResult",
  "technology",
  "article",
  "marketObservation",
];

function summarizeValue(value: unknown): string {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}

interface RevisionRowView {
  revision: DataRevision;
  targetKey: string;
  recordKey: string;
  entityField: string;
  activeHead: DataRevision | undefined;
  competingPendingCount: number;
  stalePredecessor: boolean;
  retrievedAt: string;
}

const features = tableFeatures({
  rowSortingFeature,
  sortFns,
  sortedRowModel: createSortedRowModel(),
});

const columnHelper = createColumnHelper<typeof features, RevisionRowView>();

function computeActiveVerifiedHeads(
  revisions: readonly DataRevision[],
): Map<string, DataRevision> {
  const verifiedByTarget = new Map<string, DataRevision[]>();
  for (const rev of revisions) {
    if (rev.review.status !== "verified") continue;
    const key = `${rev.entity}:${rev.recordId}:${rev.field}`;
    const group = verifiedByTarget.get(key) ?? [];
    group.push(rev);
    verifiedByTarget.set(key, group);
  }

  const heads = new Map<string, DataRevision>();
  for (const [key, group] of verifiedByTarget) {
    const superseded = new Set<string>();
    for (const rev of group) {
      if (rev.supersedesId) superseded.add(rev.supersedesId);
    }
    const head = group.find((rev) => !superseded.has(rev.id));
    if (head) heads.set(key, head);
  }
  return heads;
}

export function ReviewWorkbench({
  initialRevisions,
}: {
  initialRevisions: DataRevision[];
}) {
  const t = useTranslations("Review");
  const tCommon = useTranslations("Common");
  const sessionState = authClient.useSession();
  const user = sessionState.data?.user;
  const userRole =
    typeof user?.role === "string" ? user.role : ("submitter" as const);
  const canReview = userRole === "reviewer" || userRole === "admin";

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  // Auth form state
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Reject reason state keyed by revision ID
  const [rejectOpenId, setRejectOpenId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // URL-synced filters via nuqs
  const [statusFilter, setStatusFilter] = useQueryState(
    "status",
    parseAsString.withDefault("pending"),
  );
  const [entityFilter, setEntityFilter] = useQueryState(
    "entity",
    parseAsString.withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [sorting, setSorting] = useState<SortingState>([
    { id: "retrievedAt", desc: true },
  ]);

  const {
    data: revisions = initialRevisions,
    refetch: refetchRevisions,
    isFetching: isRefreshing,
  } = useQuery({
    queryKey: ["revisions"],
    queryFn: async () => {
      const parsed = RevisionListResponse.safeParse(await getApiV1Revisions());
      if (!parsed.success) throw new Error("Unexpected revisions response");
      return parsed.data.items;
    },
    initialData: initialRevisions,
  });

  const refreshQueue = useCallback(async () => {
    try {
      const result = await refetchRevisions();
      if (result.error) {
        setFeedback({
          tone: "error",
          text: t("refreshFailed"),
        });
      }
    } catch {
      setFeedback({
        tone: "error",
        text: t("refreshFailed"),
      });
    }
  }, [refetchRevisions, t]);

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        const res = await authClient.signUp.email({
          name: nameInput.trim(),
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (res.error) {
          setAuthError(res.error.message ?? t("signUpFailed"));
          return;
        }
      } else {
        const res = await authClient.signIn.email({
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (res.error) {
          setAuthError(res.error.message ?? t("invalidCredentials"));
          return;
        }
      }
      setPasswordInput("");
      await sessionState.refetch();
    } catch {
      setAuthError(t("authFailed"));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    await sessionState.refetch();
  };

  const handleVerify = useCallback(
    async (revisionId: string) => {
      setBusyId(revisionId);
      setFeedback(null);
      try {
        try {
          await postApiV1RevisionsIdReview(revisionId, {
            decision: "verify",
          });
        } catch (error) {
          const status = error instanceof ApiClientError ? error.status : 0;
          const code =
            error instanceof ApiClientError
              ? error.info?.error?.code
              : undefined;
          const message =
            error instanceof ApiClientError
              ? (error.info?.error?.message ?? error.message)
              : "Request failed";
          if (status === 409) await refreshQueue();
          setFeedback({
            tone: "error",
            text: `${t(status === 409 ? "conflict" : "verifyRejected")} (${code ?? status}): ${message}${status === 409 ? t("queueRefreshed") : ""}`,
          });
          return;
        }
        setFeedback({
          tone: "ok",
          text: t("verifiedRevision", { id: `${revisionId.slice(0, 8)}…` }),
        });
        await refreshQueue();
      } finally {
        setBusyId(null);
      }
    },
    [refreshQueue, t],
  );

  const handleReject = useCallback(
    async (revisionId: string, reason: string) => {
      const trimmed = reason.trim();
      if (!trimmed) {
        setFeedback({
          tone: "error",
          text: t("rejectionReasonRequired"),
        });
        return;
      }
      setBusyId(revisionId);
      setFeedback(null);
      try {
        try {
          await postApiV1RevisionsIdReview(revisionId, {
            decision: "reject",
            reason: trimmed,
          });
        } catch (error) {
          const status = error instanceof ApiClientError ? error.status : 0;
          const code =
            error instanceof ApiClientError
              ? error.info?.error?.code
              : undefined;
          const message =
            error instanceof ApiClientError
              ? (error.info?.error?.message ?? error.message)
              : "Request failed";
          if (status === 409) await refreshQueue();
          setFeedback({
            tone: "error",
            text: `${t(status === 409 ? "conflict" : "rejectFailed")} (${code ?? status}): ${message}${status === 409 ? t("queueRefreshed") : ""}`,
          });
          return;
        }
        setRejectOpenId(null);
        setRejectReason("");
        setFeedback({
          tone: "ok",
          text: t("rejectedRevision", { id: `${revisionId.slice(0, 8)}…` }),
        });
        await refreshQueue();
      } finally {
        setBusyId(null);
      }
    },
    [refreshQueue, t],
  );

  const handlePublish = useCallback(
    async (entity: DomainEntityName, recordId: string) => {
      const key = `publish:${entity}:${recordId}`;
      setBusyId(key);
      setFeedback(null);
      try {
        try {
          const published = await postApiV1Publish({
            entity: entity as Parameters<typeof postApiV1Publish>[0]["entity"],
            recordId,
          });
          const fieldCount = Object.keys(published.provenance ?? {}).length;
          setFeedback({
            tone: "ok",
            text: t("publishedRecord", {
              entity,
              id: `${recordId.slice(0, 8)}…`,
              count: fieldCount,
            }),
          });
        } catch (error) {
          const status = error instanceof ApiClientError ? error.status : 0;
          const code =
            error instanceof ApiClientError
              ? error.info?.error?.code
              : undefined;
          const message =
            error instanceof ApiClientError
              ? (error.info?.error?.message ?? error.message)
              : "Unable to publish";
          const details =
            error instanceof ApiClientError
              ? error.info?.error?.details
              : undefined;
          const detailText = Array.isArray(details)
            ? details
                .map((detail) => {
                  const entry = detail as { path?: string; message?: string };
                  return `${entry.path ?? "field"}: ${entry.message ?? "invalid"}`;
                })
                .join("; ")
            : "";
          const refreshed = status === 409 || status === 422;
          if (refreshed) await refreshQueue();
          setFeedback({
            tone: "error",
            text: `${t(status === 409 ? "conflict" : "publishFailed")} (${code ?? status}): ${message}${detailText ? ` [${detailText}]` : ""}${refreshed ? t("queueRefreshed") : ""}`,
          });
        }
      } finally {
        setBusyId(null);
      }
    },
    [refreshQueue, t],
  );

  const counts = useMemo(() => {
    let pending = 0;
    let verified = 0;
    let rejected = 0;
    for (const r of revisions) {
      if (r.review.status === "pending") pending += 1;
      else if (r.review.status === "verified") verified += 1;
      else if (r.review.status === "rejected") rejected += 1;
    }
    return { pending, verified, rejected, total: revisions.length };
  }, [revisions]);

  const rows = useMemo<RevisionRowView[]>(() => {
    const activeHeads = computeActiveVerifiedHeads(revisions);
    const pendingByTarget = new Map<string, number>();
    for (const rev of revisions) {
      if (rev.review.status !== "pending") continue;
      const key = `${rev.entity}:${rev.recordId}:${rev.field}`;
      pendingByTarget.set(key, (pendingByTarget.get(key) ?? 0) + 1);
    }

    const q = query.trim().toLowerCase();

    return revisions
      .filter((rev) => {
        if (statusFilter !== "all" && rev.review.status !== statusFilter) {
          return false;
        }
        if (entityFilter !== "all" && rev.entity !== entityFilter) {
          return false;
        }
        if (!q) return true;
        return (
          rev.entity.toLowerCase().includes(q) ||
          rev.field.toLowerCase().includes(q) ||
          rev.recordId.toLowerCase().includes(q) ||
          rev.rawValue.toLowerCase().includes(q) ||
          rev.source.publisher.toLowerCase().includes(q) ||
          rev.source.locator.toLowerCase().includes(q)
        );
      })
      .map((rev) => {
        const targetKey = `${rev.entity}:${rev.recordId}:${rev.field}`;
        const activeHead = activeHeads.get(targetKey);
        const stalePredecessor =
          rev.review.status === "pending" &&
          ((activeHead !== undefined && rev.supersedesId !== activeHead.id) ||
            (activeHead === undefined && rev.supersedesId !== undefined));

        return {
          revision: rev,
          targetKey,
          recordKey: `${rev.entity}:${rev.recordId}`,
          entityField: `${rev.entity}.${rev.field}`,
          activeHead,
          competingPendingCount: pendingByTarget.get(targetKey) ?? 0,
          stalePredecessor,
          retrievedAt: rev.source.retrievedAt,
        };
      });
  }, [revisions, statusFilter, entityFilter, query]);

  const columns = useMemo(
    () =>
      [
        columnHelper.accessor("entityField", {
          header: t("targetField"),
          cell: (info) => {
            const { revision } = info.row.original;
            const pubKey = `publish:${revision.entity}:${revision.recordId}`;
            return (
              <div className="space-y-1">
                <div className="font-semibold">{info.getValue()}</div>
                <div className="font-mono text-xs text-muted-foreground">
                  {t("recordLabel", {
                    id: `${revision.recordId.slice(0, 8)}…`,
                  })}
                </div>
                <div className="font-mono text-xs text-muted-foreground">
                  {t("revLabel", { id: `${revision.id.slice(0, 8)}…` })}
                </div>
                <RevisionEvidence revisionId={revision.id} />
                <RevisionComments
                  revisionId={revision.id}
                  canComment={Boolean(user)}
                />
                {canReview && (
                  <button
                    type="button"
                    disabled={busyId === pubKey}
                    onClick={() =>
                      void handlePublish(revision.entity, revision.recordId)
                    }
                    className="mt-1 inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-2 py-1 text-xs font-medium hover:border-primary hover:text-primary disabled:opacity-50"
                  >
                    <UploadCloud size={12} aria-hidden="true" />
                    {t("publishRecord")}
                  </button>
                )}
              </div>
            );
          },
        }),
        columnHelper.display({
          id: "claim",
          header: t("claim"),
          cell: (info) => {
            const {
              revision,
              activeHead,
              competingPendingCount,
              stalePredecessor,
            } = info.row.original;
            return (
              <div className="space-y-1.5 max-w-xs">
                <div className="font-mono text-xs font-semibold break-all">
                  {summarizeValue(revision.value)}
                </div>
                <div className="break-all text-xs text-muted-foreground">
                  {tCommon("raw", {
                    value: `${summarizeValue(revision.rawValue)}${revision.rawUnit ? ` ${revision.rawUnit}` : ""}`,
                  })}
                </div>
                {activeHead && activeHead.id !== revision.id && (
                  <div className="rounded bg-muted/60 px-2 py-1 text-xs">
                    <span className="text-muted-foreground">
                      {t("currentHead")}
                    </span>{" "}
                    <span className="font-mono break-all">
                      {summarizeValue(activeHead.value)}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      ({activeHead.id.slice(0, 8)}…)
                    </span>
                  </div>
                )}
                {competingPendingCount > 1 &&
                  revision.review.status === "pending" && (
                    <div className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle size={12} aria-hidden="true" />
                      {t("competingClaims", { count: competingPendingCount })}
                    </div>
                  )}
                {stalePredecessor && (
                  <div className="inline-flex items-center gap-1 rounded bg-red-500/15 px-2 py-0.5 text-xs font-medium text-red-700 dark:text-red-400">
                    <AlertTriangle size={12} aria-hidden="true" />
                    {activeHead
                      ? t("needsSupersedes", {
                          id: `${activeHead.id.slice(0, 8)}…`,
                        })
                      : t("unexpectedSupersedes")}
                  </div>
                )}
              </div>
            );
          },
        }),
        columnHelper.accessor("retrievedAt", {
          header: t("sourceEvidence"),
          cell: (info) => {
            const { source } = info.row.original.revision;
            return (
              <div className="space-y-0.5 text-xs max-w-xs">
                <div className="font-medium">
                  {source.publisher}{" "}
                  <span className="rounded bg-muted px-1.5 py-0.5 uppercase">
                    {source.kind}
                  </span>
                </div>
                <div className="text-muted-foreground">{source.locator}</div>
                <div className="tabular-nums text-muted-foreground">
                  {t("retrieved", {
                    date: `${source.retrievedAt.slice(0, 19).replace("T", " ")}Z`,
                  })}
                </div>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-primary underline-offset-2 hover:underline"
                >
                  {t("openPrimarySource")}
                </a>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: "actions",
          header: t("actions"),
          cell: (info) => {
            const { revision } = info.row.original;
            const { review } = revision;

            if (review.status === "verified") {
              return (
                <div className="space-y-0.5 text-xs">
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    {t("verified")}
                  </span>
                  <div className="text-muted-foreground">
                    {t("byReviewer", {
                      id: `${review.reviewerId.slice(0, 8)}…`,
                    })}
                  </div>
                  <div className="tabular-nums text-muted-foreground">
                    {review.verifiedAt.slice(0, 19).replace("T", " ")}Z
                  </div>
                </div>
              );
            }

            if (review.status === "rejected") {
              return (
                <div className="space-y-0.5 text-xs max-w-xs">
                  <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-2 py-0.5 font-semibold text-red-700 dark:text-red-400">
                    <XCircle size={12} aria-hidden="true" />
                    {t("rejected")}
                  </span>
                  <div className="font-medium text-foreground">
                    {t("reason", { reason: review.reason })}
                  </div>
                  <div className="text-muted-foreground">
                    {t("byReviewer", {
                      id: `${review.reviewerId.slice(0, 8)}…`,
                    })}
                  </div>
                </div>
              );
            }

            if (!canReview) {
              return (
                <span className="inline-block rounded bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  {t("pendingLocked")}
                </span>
              );
            }

            const isBusy = busyId === revision.id;
            const isRejecting = rejectOpenId === revision.id;

            return (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleVerify(revision.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    <CheckCircle2 size={13} aria-hidden="true" />
                    {t("verify")}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setRejectOpenId(isRejecting ? null : revision.id);
                      setRejectReason("");
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:border-red-500 hover:text-red-600 disabled:opacity-50"
                  >
                    <XCircle size={13} aria-hidden="true" />
                    {t("reject")}
                  </button>
                </div>

                {isRejecting && (
                  <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-2">
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder={t("rejectPlaceholder")}
                      className="w-full rounded border border-border bg-card px-2 py-1 text-xs focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !rejectReason.trim()}
                      onClick={() =>
                        void handleReject(revision.id, rejectReason)
                      }
                      className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {t("confirmRejection")}
                    </button>
                  </div>
                )}
              </div>
            );
          },
        }),
      ] as ColumnDef<typeof features, RevisionRowView, unknown>[],
    [
      busyId,
      canReview,
      handlePublish,
      handleReject,
      handleVerify,
      rejectOpenId,
      rejectReason,
      t,
      tCommon,
      user,
    ],
  );

  const table = useTable({
    features,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });

  return (
    <div className="mt-8 space-y-6">
      <Card className="p-6">
        {sessionState.isPending ? (
          <p className="text-sm text-muted-foreground">
            {t("checkingSession")}
          </p>
        ) : user ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-muted p-2.5 text-primary">
                  <ShieldCheck size={20} aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{user.name}</span>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold uppercase">
                      {userRole}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {user.email} · {t("actorLabel", { id: user.id })}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:border-primary"
              >
                <LogOut size={14} aria-hidden="true" />
                {t("signOut")}
              </button>
            </div>
            {!canReview && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                {t.rich("roleNotice", {
                  email: user.email,
                  c: (chunks) => <code>{chunks}</code>,
                  cmd: (chunks) => <code>{chunks}</code>,
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 md:items-center">
            <div>
              <h2 className="text-lg font-semibold">
                {t("reviewerAuthTitle")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("reviewerAuthBody")}
              </p>
            </div>
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="flex gap-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signin");
                    setAuthError(null);
                  }}
                  className={`rounded-md px-3 py-1.5 ${authMode === "signin" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                >
                  {t("signIn")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signup");
                    setAuthError(null);
                  }}
                  className={`rounded-md px-3 py-1.5 ${authMode === "signup" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                >
                  {t("createAccount")}
                </button>
              </div>
              {authMode === "signup" && (
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder={t("fullName")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              )}
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder={t("email")}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={8}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={t("password")}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              {authError && (
                <p className="text-xs font-medium text-red-600">{authError}</p>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {authBusy
                  ? t("authenticating")
                  : authMode === "signin"
                    ? t("signIn")
                    : t("createSubmitterAccount")}
              </button>
            </form>
          </div>
        )}
      </Card>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.tone === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          {(
            [
              ["pending", t("statusPending", { count: counts.pending })],
              ["verified", t("statusVerified", { count: counts.verified })],
              ["rejected", t("statusRejected", { count: counts.rejected })],
              ["all", t("statusAll", { count: counts.total })],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => void setStatusFilter(val)}
              className={`rounded-lg border px-3 py-1.5 ${
                statusFilter === val
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={isRefreshing}
          onClick={() => void refreshQueue()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium hover:border-primary disabled:opacity-50"
        >
          <RefreshCw
            size={13}
            aria-hidden="true"
            className={isRefreshing ? "animate-spin" : ""}
          />
          {t("refreshQueue")}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-56">
          <span className="sr-only">{t("filterRevisionsAria")}</span>
          <Search
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => void setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("entityLabel")}</span>
          <select
            value={entityFilter}
            onChange={(e) => void setEntityFilter(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm focus:border-primary focus:outline-none"
          >
            <option value="all">{t("allEntities")}</option>
            {ENTITIES.map((entity) => (
              <option key={entity} value={entity}>
                {entity}
              </option>
            ))}
          </select>
        </label>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <th key={header.id} className="px-4 py-3 font-medium">
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="inline-flex items-center gap-1.5 hover:text-foreground"
                          >
                            <table.FlexRender header={header} />
                            {sorted === "asc" ? (
                              <ArrowUp size={14} aria-hidden="true" />
                            ) : sorted === "desc" ? (
                              <ArrowDown size={14} aria-hidden="true" />
                            ) : (
                              <ArrowUpDown
                                size={14}
                                aria-hidden="true"
                                className="opacity-40"
                              />
                            )}
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    {t("noMatch")}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-muted/20"
                  >
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3.5 align-top">
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
