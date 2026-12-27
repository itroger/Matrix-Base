import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { ArrowLeft } from "lucide-react";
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
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          404
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{t("title")}</h1>
        <p className="mt-3 text-muted-foreground">{t("description")}</p>
        <Link
          href="/"
          className={buttonVariants({ variant: "default", className: "mt-6" })}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {t("back")}
        </Link>
      </Card>
    </main>
  );
}
