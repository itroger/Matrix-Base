import { notFound } from "next/navigation";
import { ModelTopicPage } from "../../../components/model-topic-page";
import { isModelTopic } from "../../../lib/model-topics";

export const dynamic = "force-dynamic";

export default async function ModelTopicRoutePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (isModelTopic(slug)) {
    return <ModelTopicPage topic={slug} />;
  }

  notFound();
}
