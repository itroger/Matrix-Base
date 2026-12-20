import { Card } from "@matrixbase/ui/components/card";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function NotFound() {
  const t = await getTranslations("NotFound");
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-[70vh] max-w-2xl flex-col justify-center px-6 py-12"
    >
      <Card className="p-8">
        <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 text-muted-foreground">{t("description")}</p>
        <Link
          href="/"
          className="mt-6 inline-block text-sm font-medium text-primary"
        >
          {t("back")}
        </Link>
      </Card>
    </main>
  );
}
