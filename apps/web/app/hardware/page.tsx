import { buttonVariants } from "@matrixbase/ui/components/button";
import { Card } from "@matrixbase/ui/components/card";
import { cn } from "@matrixbase/ui/lib/utils";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../components/hardware-topic-logo";
import { HARDWARE_TOPICS, type HardwareTopic } from "../../lib/hardware-topics";

const TOPIC_STYLES: Record<
  HardwareTopic,
  { logoBox: string; cardHover: string; accent: string }
> = {
  nvidia: {
    logoBox: "bg-black text-white ring-1 ring-neutral-800",
    cardHover: "group-hover:border-[#76B900]",
    accent: "group-hover:text-[#76B900]",
  },
  intel: {
    logoBox: "bg-white ring-1 ring-[#0071C5]/25",
    cardHover: "group-hover:border-[#0071C5]",
    accent: "group-hover:text-[#0071C5]",
  },
  amd: {
    logoBox: "bg-black text-white ring-1 ring-neutral-800",
    cardHover: "group-hover:border-[#ED1C24]",
    accent: "group-hover:text-[#ED1C24]",
  },
  apple: {
    logoBox: "bg-[#F5F5F7] text-[#1D1D1F]",
    cardHover: "group-hover:border-[#1D1D1F]",
    accent: "group-hover:text-[#1D1D1F]",
  },
};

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
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {HARDWARE_TOPICS.map((topic) => (
            <Link
              key={topic}
              href={`/hardware/${topic}`}
              className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card
                className={cn(
                  "flex h-full flex-col p-5 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-sm",
                  TOPIC_STYLES[topic].cardHover,
                )}
              >
                <div
                  className={cn(
                    "flex h-24 items-center justify-center rounded-lg px-5",
                    TOPIC_STYLES[topic].logoBox,
                  )}
                >
                  <HardwareTopicLogo topic={topic} />
                </div>
                <div className="mt-5 flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">
                      {t(`topic.${topic}.name`)}
                    </h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {t(`topic.${topic}.description`)}
                    </p>
                  </div>
                  <ArrowUpRight
                    className={cn(
                      "mt-1 shrink-0 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
                      TOPIC_STYLES[topic].accent,
                    )}
                    size={18}
                    aria-hidden="true"
                  />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
