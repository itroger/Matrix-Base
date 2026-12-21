"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { shouldHideSiteChrome } from "../lib/site-chrome";

export function SiteFooter() {
  const pathname = usePathname();
  const tHome = useTranslations("Home");
  const tNav = useTranslations("Nav");

  if (shouldHideSiteChrome(pathname)) {
    return null;
  }

  return (
    <footer className="mt-auto border-t border-border bg-card/50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-primary text-[10px] font-bold text-primary-foreground">
            M
          </span>
          <span>{tHome("footer")}</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/hardware" className="hover:text-foreground">
            {tNav("hardware")}
          </Link>
          <Link href="/models" className="hover:text-foreground">
            {tNav("models")}
          </Link>
          <Link href="/technologies" className="hover:text-foreground">
            {tNav("technologies")}
          </Link>
          <Link href="/news" className="hover:text-foreground">
            {tNav("news")}
          </Link>
          <Link href="/assistant" className="hover:text-foreground">
            {tNav("assistant")}
          </Link>
        </div>
      </div>
    </footer>
  );
}
