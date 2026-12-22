import { AmdGpuTopicPage } from "../../../../components/amd-gpu-topic-page";

export const dynamic = "force-dynamic";

export default async function HardwareAmdRadeonRx9000Page() {
  return <AmdGpuTopicPage topic="radeon-rx-9000" />;
}
