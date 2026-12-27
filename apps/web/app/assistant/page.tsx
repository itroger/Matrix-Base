import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { Skeleton } from "@matrix-base/ui/components/skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AssistantPanel } from "../../components/assistant-panel";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  const t = await getTranslations("Assistant");
  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
      <Link
        href="/"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("back")}
      </Link>
      <div className="mt-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-2.5 max-w-2xl text-muted-foreground">
          {t("description")}
        </p>
      </div>
      <Suspense
        fallback={
          <Card className="mt-8 space-y-3 p-6">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-10 w-32" />
          </Card>
        }
      >
        <AssistantPanel />
      </Suspense>
    </main>
  );
}
