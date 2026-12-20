"use client";

import { RevisionCommentListResponse } from "@matrixbase/schemas";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare, Send } from "lucide-react";
import { type FormEvent, useState } from "react";

export function RevisionComments({
  revisionId,
  canComment,
}: {
  revisionId: string;
  canComment: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    data: comments = [],
    refetch,
    isFetching,
    isError,
  } = useQuery({
    queryKey: ["revision-comments", revisionId],
    queryFn: async () => {
      const response = await fetch(
        `/api/v1/revisions/${encodeURIComponent(revisionId)}/comments`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = RevisionCommentListResponse.safeParse(
        await response.json(),
      );
      if (!parsed.success) throw new Error("Unexpected comments response");
      return parsed.data.items;
    },
    enabled: open,
    staleTime: 30_000,
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/v1/revisions/${encodeURIComponent(revisionId)}/comments`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ body: trimmed }),
        },
      );
      if (!response.ok) {
        setFeedback("Failed to add comment");
        return;
      }
      setBody("");
      await refetch();
    } catch {
      setFeedback("Could not reach MatrixBase API.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-1 text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <MessageSquare size={12} aria-hidden="true" />
        {open
          ? "Hide comments"
          : comments.length > 0
            ? `Comments (${comments.length})`
            : "Comments"}
        {open && isFetching ? " …" : ""}
      </button>
      {open && (
        <div className="mt-1 max-w-xs space-y-1.5 rounded-lg border border-border bg-muted/20 p-2">
          {isError ? (
            <p className="text-muted-foreground">Comments unavailable.</p>
          ) : comments.length === 0 ? (
            <p className="text-muted-foreground">No comments yet.</p>
          ) : (
            comments.map((comment) => (
              <div key={comment.id} className="rounded bg-card px-2 py-1">
                <div className="font-mono text-[10px] text-muted-foreground">
                  {comment.authorRole} · {comment.authorId.slice(0, 8)}… ·{" "}
                  {comment.createdAt.slice(0, 19).replace("T", " ")}Z
                </div>
                <div className="whitespace-pre-wrap break-words text-xs">
                  {comment.body}
                </div>
              </div>
            ))
          )}
          {canComment ? (
            <form onSubmit={handleSubmit} className="space-y-1">
              <textarea
                rows={2}
                value={body}
                maxLength={4000}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Add a review comment…"
                className="w-full rounded border border-border bg-card px-2 py-1 text-xs focus:border-primary focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="submit"
                  disabled={submitting || !body.trim()}
                  className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  <Send size={11} aria-hidden="true" />
                  Post comment
                </button>
                {feedback && (
                  <span className="text-[10px] text-red-600">{feedback}</span>
                )}
              </div>
            </form>
          ) : (
            <p className="text-muted-foreground">Sign in to add a comment.</p>
          )}
        </div>
      )}
    </div>
  );
}
