import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SubmissionWorkbench } from "../../components/submission-workbench";

export const dynamic = "force-dynamic";

export default async function SubmitPage() {
  const t = await getTranslations("Submit");
  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-12">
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
        <SubmissionWorkbench />
      </Suspense>
    </main>
  );
}
