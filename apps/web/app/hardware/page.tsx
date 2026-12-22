import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { HardwareTopicLogo } from "../../components/hardware-topic-logo";
import { HARDWARE_TOPICS } from "../../lib/hardware-topics";

export default async function HardwarePage() {
  const t = await getTranslations("Hardware");

  return (
    <main id="main-content" className="mx-auto max-w-6xl px-6 py-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("title")}
        </h1>
        <p className="mt-2.5 max-w-2xl text-muted-foreground">
          {t("description")}
        </p>
      </div>

      <section className="mt-8">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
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
