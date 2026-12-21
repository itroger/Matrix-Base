import { NvidiaTopicPage } from "../../../../components/nvidia-topic-page";

export const dynamic = "force-dynamic";

export default async function HardwareNvidiaRtxProPage() {
  return <NvidiaTopicPage topic="rtx-pro" />;
}
