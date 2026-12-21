import { NvidiaTopicPage } from "../../../../components/nvidia-topic-page";

export const dynamic = "force-dynamic";

export default async function HardwareNvidiaDgxSparkPage() {
  return <NvidiaTopicPage topic="dgx-spark" />;
}
