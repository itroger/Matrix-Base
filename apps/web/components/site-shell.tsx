"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { AssistantDrawer } from "./assistant-drawer";
import { SiteHeader } from "./site-header";

export function SiteShell({
  skipToContentLabel,
  children,
}: {
  skipToContentLabel: string;
  children: ReactNode;
}) {
  const [assistantOpen, setAssistantOpen] = useState(false);

  return (
    <div className="flex min-h-screen">
      <div className="flex min-w-0 flex-1 flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
        >
          {skipToContentLabel}
        </a>
        <SiteHeader
          assistantOpen={assistantOpen}
          onToggleAssistant={() => setAssistantOpen((prev) => !prev)}
        />
        <div className="flex-1">{children}</div>
      </div>

      {assistantOpen && (
        <AssistantDrawer
          open={assistantOpen}
          onClose={() => setAssistantOpen(false)}
        />
      )}
    </div>
  );
}
