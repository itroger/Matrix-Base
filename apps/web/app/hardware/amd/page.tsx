import { HardwareTopicPage } from "../../../components/hardware-topic-page";

export const dynamic = "force-dynamic";

export default async function HardwareAmdPage() {
  return <HardwareTopicPage topic="amd" />;
}
