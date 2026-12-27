"use client";

import { Button } from "@matrix-base/ui/components/button";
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
    <Button
      variant="ghost"
      size="sm"
      disabled={isPending}
      aria-label={t("switchLabel")}
      onClick={() => {
        // biome-ignore lint/suspicious/noDocumentCookie: next-intl cookie locale without i18n routing
        document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
        startTransition(() => router.refresh());
      }}
      className="h-8 gap-1.5 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
    >
      <Languages size={14} aria-hidden="true" />
      <span>{nextLocale.toUpperCase()}</span>
    </Button>
  );
}
