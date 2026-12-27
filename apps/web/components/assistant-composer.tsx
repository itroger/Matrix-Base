"use client";

import { cn } from "@matrix-base/ui/lib/utils";
import { ArrowUp, Loader2, Square } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
} from "react";

export interface AssistantComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop?: () => void;
  isPending: boolean;
  variant?: "hero" | "docked";
  placeholder: string;
  submitLabel: string;
  submittingLabel: string;
  stopLabel?: string;
  ariaLabel?: string;
  id?: string;
  maxLength?: number;
  minLength?: number;
  minLengthHint?: string;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  footerLeft?: ReactNode;
  className?: string;
}

const MAX_TEXTAREA_HEIGHT = 224;

function autoResize(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
}

export function AssistantComposer({
  value,
  onChange,
  onSubmit,
  onStop,
  isPending,
  variant = "docked",
  placeholder,
  submitLabel,
  submittingLabel,
  stopLabel = "Stop",
  ariaLabel,
  id,
  maxLength = 500,
  minLength = 3,
  minLengthHint,
  inputRef: externalRef,
  footerLeft,
  className,
}: AssistantComposerProps) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = externalRef ?? internalRef;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (value.length === 0) {
      el.style.height = "auto";
      return;
    }
    autoResize(el);
  }, [value, textareaRef]);

  const trimmedLength = value.trim().length;
  const isTooShort = trimmedLength > 0 && trimmedLength < minLength;
  const canSubmit = !isPending && trimmedLength >= minLength;

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (canSubmit) {
        onSubmit();
      }
    }
  }

  return (
    <div className={cn("w-full", className)}>
      <form
        onSubmit={handleFormSubmit}
        className={cn(
          "relative overflow-visible rounded-2xl border border-[#b87b28]/35 bg-card transition-all duration-150 dark:border-[#e0a458]/35",
          "shadow-[0_4px_24px_-6px_rgba(0,0,0,0.12)] dark:shadow-[0_10px_36px_-8px_rgba(0,0,0,0.5)]",
          "focus-within:border-[#b87b28]/65 focus-within:ring-4 focus-within:ring-[#b87b28]/10 dark:focus-within:border-[#e0a458]/65 dark:focus-within:ring-[#e0a458]/10",
        )}
      >
        <textarea
          ref={textareaRef}
          id={id}
          aria-label={ariaLabel}
          rows={variant === "hero" ? 3 : 2}
          value={value}
          disabled={isPending}
          maxLength={maxLength}
          onChange={(event) => {
            onChange(event.target.value);
            autoResize(event.target);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={cn(
            "max-h-56 w-full resize-none bg-transparent px-3.5 pt-3.5 pb-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/80 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:px-4",
            variant === "hero" && "min-h-[84px]",
          )}
        />

        <div className="flex items-center justify-between gap-2 rounded-b-2xl border-t border-border/60 bg-secondary/50 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
            {footerLeft ?? (
              <span className="truncate font-mono text-[11px] text-muted-foreground/80">
                {value.length > 0
                  ? `${value.length} / ${maxLength}`
                  : "Enter ↵"}
              </span>
            )}
          </div>

          {isPending && onStop ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={stopLabel}
              title={stopLabel}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-foreground text-background shadow-xs transition-opacity hover:opacity-85"
            >
              <Square size={12} fill="currentColor" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSubmit}
              aria-label={submitLabel}
              title={`${submitLabel} (Enter)`}
              className={cn(
                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all duration-150",
                canSubmit
                  ? "cursor-pointer bg-[#c86242] text-white shadow-xs hover:bg-[#b85637] dark:bg-[#d97757] dark:text-[#141311] dark:hover:bg-[#e28769]"
                  : "cursor-not-allowed bg-muted text-muted-foreground/50",
              )}
            >
              {isPending ? (
                <Loader2
                  size={15}
                  className="animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <ArrowUp size={16} strokeWidth={2.25} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </form>

      {!isPending && isTooShort && minLengthHint && (
        <p role="alert" className="mt-2 px-2 text-[11px] text-muted-foreground">
          {minLengthHint}
        </p>
      )}

      {isPending && (
        <div className="mt-2 flex h-4 items-center gap-2 px-2 font-mono text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                style={{ animationDelay: `${idx * 120}ms` }}
                className="matrix-composer-dot inline-block h-1.5 w-1.5 rounded-[2px] bg-[#c86242] dark:bg-[#d97757]"
              />
            ))}
          </span>
          <span role="status">{submittingLabel}</span>
        </div>
      )}
    </div>
  );
}
