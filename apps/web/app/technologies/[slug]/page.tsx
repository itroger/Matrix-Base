import { Badge } from "@matrix-base/ui/components/badge";
import { buttonVariants } from "@matrix-base/ui/components/button";
import { Card } from "@matrix-base/ui/components/card";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { fetchCatalogTechnologyBySlug } from "../../../lib/api";

export const dynamic = "force-dynamic";

export default async function TechnologyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Technologies");
  const result = await fetchCatalogTechnologyBySlug(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
        <Link
          href="/technologies"
          className={buttonVariants({
            variant: "ghost",
            size: "sm",
            className: "-ml-2.5 text-muted-foreground",
          })}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          {t("backToTechnologies")}
        </Link>
        <Card className="mt-8 p-8">
          <h1 className="text-xl font-semibold">{t("unavailableTitle")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("unavailableBody")}
          </p>
        </Card>
      </main>
    );
  }

  const { technology } = result.data;

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-6 py-10">
      <Link
        href="/technologies"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t("backToTechnologies")}
      </Link>

      <header className="mt-6">
        <Badge variant="secondary">{technology.category}</Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {technology.name}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
          {technology.summary}
        </p>
      </header>
    </main>
  );
}
