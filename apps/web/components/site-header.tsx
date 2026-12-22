"use client";

import { Button } from "@matrixbase/ui/components/button";
import { cn } from "@matrixbase/ui/lib/utils";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { shouldHideSiteChrome } from "../lib/site-chrome";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";

interface SiteHeaderProps {
  assistantOpen?: boolean;
  onToggleAssistant?: () => void;
}

export function SiteHeader({
  assistantOpen = false,
  onToggleAssistant,
}: SiteHeaderProps) {
  const tNav = useTranslations("Nav");
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryLinks = [
    { href: "/models", label: tNav("models") },
    { href: "/apps", label: tNav("apps") },
    { href: "/hardware", label: tNav("hardware") },
    { href: "/technologies", label: tNav("technologies") },
    { href: "/news", label: tNav("news") },
  ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  if (shouldHideSiteChrome(pathname)) {
    return null;
  }

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-7">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-foreground transition-opacity hover:opacity-80"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 120 120"
              className="h-5 w-5 shrink-0"
              fill="none"
              aria-hidden="true"
            >
              <path
                className="fill-foreground"
                d="M42 20H26C21.5817 20 18 23.5817 18 28V92C18 96.4183 21.5817 100 26 100H42V88H30V32H42V20Z"
              />
              <path
                className="fill-foreground"
                d="M78 20H94C98.4183 20 102 23.5817 102 28V92C102 96.4183 98.4183 100 94 100H78V88H90V32H78V20Z"
              />
              <rect
                className="fill-foreground"
                x="42"
                y="42"
                width="15"
                height="15"
                rx="3"
              />
              <rect
                className="fill-[#c86242] dark:fill-[#d97757]"
                x="63"
                y="42"
                width="15"
                height="15"
                rx="3"
              />
              <rect
                className="fill-foreground"
                x="42"
                y="63"
                width="15"
                height="15"
                rx="3"
              />
              <rect
                className="fill-foreground"
                x="63"
                y="63"
                width="15"
                height="15"
                rx="3"
              />
            </svg>
            <span className="tracking-[-0.02em]">MatrixBase</span>
          </Link>

          <nav
            aria-label={tNav("ariaLabel")}
            className="hidden items-center gap-0.5 lg:flex"
          >
            {primaryLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[14px] transition-colors duration-150",
                  isActive(item.href)
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleAssistant?.()}
            aria-expanded={assistantOpen}
            className={cn(
              "hidden h-8 items-center rounded-full border px-3 text-[13px] font-medium transition-all duration-150 sm:inline-flex",
              assistantOpen
                ? "border-foreground/25 bg-accent text-foreground"
                : "border-border bg-background text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:border-foreground/20 hover:bg-accent/60",
            )}
          >
            <span>{tNav("assistant")}</span>
          </button>

          <span
            className="mx-0.5 hidden h-4 w-px bg-border sm:inline-block"
            aria-hidden="true"
          />

          <div className="flex items-center gap-0.5">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-full lg:hidden"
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
          <div className="flex flex-col gap-1">
            {primaryLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive(item.href)
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-border pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onToggleAssistant?.();
                }}
                className="flex h-9 w-full items-center justify-center rounded-full border border-border bg-background text-sm font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-accent/60"
              >
                <span>{tNav("assistant")}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      </header>
    </>
  );
}
