import { buttonVariants } from "@matrixbase/ui/components/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../components/hardware-topic-logo";
import { HARDWARE_TOPICS } from "../../lib/hardware-topics";

export default async function HardwarePage() {
  const t = await getTranslations("Hardware");
  const tCommon = await getTranslations("Common");

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
      <Link
        href="/"
        className={buttonVariants({
          variant: "ghost",
          size: "sm",
          className: "-ml-2.5 text-muted-foreground",
        })}
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {tCommon("backToMatrixBase")}
      </Link>

      <div className="mt-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-2.5 max-w-2xl text-muted-foreground">
          {t("description")}
        </p>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-semibold tracking-tight">
          {t("topicsTitle")}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {t("topicsDescription")}
        </p>
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {HARDWARE_TOPICS.map((topic) => (
            <Link
              key={topic}
              href={`/hardware/${topic}`}
              aria-label={t(`topic.${topic}.name`)}
              className="group flex h-36 items-center justify-center rounded-xl outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <HardwareTopicLogo topic={topic} />
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
