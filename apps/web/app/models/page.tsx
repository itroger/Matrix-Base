import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ModelTopicLogo } from "../../components/model-topic-logo";
import { MODEL_TOPICS } from "../../lib/model-topics";

export default async function ModelsPage() {
  const t = await getTranslations("Models");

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
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {MODEL_TOPICS.map((topic) => (
            <Link
              key={topic}
              href={`/models/${topic}`}
              aria-label={t(`topic.${topic}.name`)}
              className="group flex h-28 items-center justify-center rounded-xl outline-none transition-transform duration-150 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ModelTopicLogo topic={topic} />
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
