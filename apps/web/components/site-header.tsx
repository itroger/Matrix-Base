"use client";

import { Button } from "@matrixbase/ui/components/button";
import { cn } from "@matrixbase/ui/lib/utils";
import { Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  const tNav = useTranslations("Nav");
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryLinks = [
    { href: "/hardware", label: tNav("hardware") },
    { href: "/models", label: tNav("models") },
    { href: "/benchmarks", label: tNav("benchmarks") },
    { href: "/technologies", label: tNav("technologies") },
    { href: "/articles", label: tNav("articles") },
    { href: "/market-observations", label: tNav("market") },
  ];

  const workspaceLinks = [
    { href: "/compare", label: tNav("compare") },
    { href: "/assistant", label: tNav("assistant") },
    { href: "/submit", label: tNav("submit") },
    { href: "/audit", label: tNav("audit") },
    { href: "/review", label: tNav("review") },
  ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-lg font-bold tracking-tight text-foreground transition-opacity hover:opacity-85"
          >
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary text-xs font-extrabold text-primary-foreground">
              M
            </span>
            <span>
              Matrix<span className="text-primary">Base</span>
            </span>
          </Link>

          <nav
            aria-label={tNav("ariaLabel")}
            className="hidden items-center gap-1 lg:flex"
          >
            {primaryLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
            <span className="mx-1.5 h-4 w-px bg-border" aria-hidden="true" />
            {workspaceLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1">
          <Link
            href="/search"
            aria-label={tNav("search")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
              isActive("/search")
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Search size={14} aria-hidden="true" />
            <span className="hidden sm:inline">{tNav("search")}</span>
          </Link>
          <LanguageSwitcher />
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 lg:hidden"
            aria-label={tNav("ariaLabel")}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X size={16} aria-hidden="true" />
            ) : (
              <Menu size={16} aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-background px-6 py-4 lg:hidden">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {[...primaryLinks, ...workspaceLinks].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
