import Link from "next/link";
import { notFound } from "next/navigation";

const sections = {
  hardware: ["Hardware", "Explore GPU, CPU, memory and storage."],
  models: ["AI Models", "Explore model variants and hardware requirements."],
  benchmarks: [
    "Benchmarks",
    "Explore verified and comparable performance results.",
  ],
  technologies: [
    "Technologies",
    "Explore computing architectures and emerging technology.",
  ],
} as const;

export function generateStaticParams() {
  return Object.keys(sections).map((section) => ({ section }));
}

export default async function SectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!Object.hasOwn(sections, section)) notFound();
  const [title, description] = sections[section as keyof typeof sections];
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <Link href="/" className="text-sm font-medium text-primary">
        ← MatrixBase
      </Link>
      <h1 className="mt-10 text-4xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 text-muted-foreground">{description}</p>
      <div className="mt-8 rounded-xl border border-border bg-card p-8">
        <h2 className="text-lg font-semibold">No published records yet</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Verified data will appear here once the catalog is populated.
        </p>
      </div>
    </main>
  );
}
