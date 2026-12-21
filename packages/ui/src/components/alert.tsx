import type { ComponentProps } from "react";
import { cn } from "../lib/utils";

export type AlertVariant = "default" | "destructive" | "warning" | "info";

const alertVariantClasses: Record<AlertVariant, string> = {
  default: "border-border bg-card text-card-foreground",
  destructive:
    "border-destructive/40 bg-destructive/5 text-destructive dark:border-destructive/50",
  warning:
    "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  info: "border-primary/30 bg-primary/5 text-foreground",
};

export interface AlertProps extends ComponentProps<"div"> {
  variant?: AlertVariant;
}

export function Alert({
  className,
  variant = "default",
  ...props
}: AlertProps) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(
        "relative w-full rounded-xl border p-4 text-sm",
        alertVariantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: ComponentProps<"h5">) {
  return (
    <h5
      data-slot="alert-title"
      className={cn("font-semibold leading-none tracking-tight", className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("mt-1.5 text-sm leading-relaxed opacity-90", className)}
      {...props}
    />
  );
}
