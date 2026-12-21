import { NvidiaTopicPage } from "../../../../components/nvidia-topic-page";

export const dynamic = "force-dynamic";

export default async function HardwareNvidiaPlatformPage() {
  return <NvidiaTopicPage topic="platform" />;
}
