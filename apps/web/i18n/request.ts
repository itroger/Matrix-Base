import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

export const locales = ["en", "zh"] as const;
export type AppLocale = (typeof locales)[number];

export function resolveLocale(value: string | undefined): AppLocale {
  return value === "zh" ? "zh" : "en";
}

export default getRequestConfig(async () => {
  const store = await cookies();
  const locale = resolveLocale(store.get("NEXT_LOCALE")?.value);
  const messages = (await import(`../messages/${locale}.json`)).default;
  return { locale, messages };
});
