import { getTranslations } from "next-intl/server";
import { MotherboardDetailPage } from "../../../../components/motherboard-detail-page";

export const dynamic = "force-dynamic";

export default async function AsusMotherboardDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations("Hardware");
  return (
    <MotherboardDetailPage
      slug={slug}
      backHref="/hardware/asus"
      backLabel={t("asusDetail.backToAsus")}
    />
  );
}
