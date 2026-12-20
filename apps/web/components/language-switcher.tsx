"use client";

import { Languages } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";

export function LanguageSwitcher() {
  const t = useTranslations("Locale");
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const nextLocale = locale === "zh" ? "en" : "zh";

  return (
    <button
      type="button"
      disabled={isPending}
      aria-label={t("switchLabel")}
      onClick={() => {
        // biome-ignore lint/suspicious/noDocumentCookie: next-intl cookie locale without i18n routing
        document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
        startTransition(() => router.refresh());
      }}
      className="fixed bottom-4 right-16 z-50 inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-sm hover:border-primary disabled:opacity-50"
    >
      <Languages size={14} aria-hidden="true" />
      {nextLocale.toUpperCase()}
    </button>
  );
}
