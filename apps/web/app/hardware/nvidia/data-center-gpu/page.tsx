import { NvidiaTopicPage } from "../../../../components/nvidia-topic-page";

export const dynamic = "force-dynamic";

export default async function HardwareNvidiaDataCenterGpuPage() {
  return <NvidiaTopicPage topic="data-center-gpu" />;
}
