import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuditWorkbench } from "../../components/audit-workbench";

export const dynamic = "force-dynamic";

export default async function AuditPage() {
  const t = await getTranslations("Audit");
  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        {t("back")}
      </Link>
      <div className="mt-10">
        <h1 className="text-4xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 max-w-3xl text-muted-foreground">
          {t("description")}
        </p>
      </div>
      <Suspense
        fallback={
          <Card className="mt-8 p-8 text-sm text-muted-foreground">
            {t("loading")}
          </Card>
        }
      >
        <AuditWorkbench />
      </Suspense>
    </main>
  );
}
