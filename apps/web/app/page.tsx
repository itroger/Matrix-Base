import { Card } from "@matrixbase/ui/components/card";
import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Cpu,
  Layers3,
  Network,
  Search,
} from "lucide-react";
import Link from "next/link";

const sections = [
  {
    href: "/hardware",
    title: "Hardware",
    detail: "GPU, CPU, memory and storage specifications.",
    icon: Cpu,
  },
  {
    href: "/models",
    title: "AI Models",
    detail: "Model architecture, variants and deployment requirements.",
    icon: Layers3,
  },
  {
    href: "/benchmarks",
    title: "Benchmarks",
    detail: "Comparable results, test conditions and performance metrics.",
    icon: ChartNoAxesCombined,
  },
  {
    href: "/technologies",
    title: "Technologies",
    detail: "Computing architecture, standards and emerging techniques.",
    icon: Network,
  },
];

export default function Home() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card">
        <nav
          className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-6 py-5"
          aria-label="Main navigation"
        >
          <Link href="/" className="text-xl font-bold tracking-tight">
            Matrix<span className="text-primary">Base</span>
          </Link>
          <div className="flex flex-wrap gap-5 text-sm font-medium text-muted-foreground">
            {sections.map(({ href, title }) => (
              <Link key={href} href={href} className="hover:text-primary">
                {title}
              </Link>
            ))}
            <Link href="/search" className="hover:text-primary">
              Search
            </Link>
            <Link href="/review" className="hover:text-primary">
              Review
            </Link>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 pt-20 pb-16">
        <div className="max-w-3xl">
          <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-6xl">
            Understand computing
            <br className="hidden sm:block" /> through data.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            Explore hardware, AI models, performance benchmarks and the
            technologies shaping modern computing.
          </p>
          <search className="mt-7 block max-w-xl">
            <form action="/search" className="flex flex-wrap gap-2">
              <label htmlFor="site-search" className="sr-only">
                Search MatrixBase
              </label>
              <div className="relative min-w-[220px] flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  size={16}
                  aria-hidden="true"
                />
                <input
                  id="site-search"
                  name="q"
                  type="search"
                  placeholder="Search hardware, AI models, benchmarks…"
                  className="w-full rounded-lg border border-border bg-card py-2.5 pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                Search
              </button>
            </form>
          </search>
        </div>
        <section
          aria-label="Explore MatrixBase"
          className="mt-12 grid gap-4 sm:grid-cols-2"
        >
          {sections.map(({ href, title, detail, icon: Icon }) => (
            <Link
              href={href}
              key={href}
              className="group rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Card className="h-full p-6 transition-colors group-hover:border-primary">
                <div className="flex items-center justify-between">
                  <div className="rounded-lg bg-muted p-3 text-primary">
                    <Icon size={24} aria-hidden="true" />
                  </div>
                  <ArrowUpRight
                    className="text-muted-foreground group-hover:text-primary"
                    size={18}
                    aria-hidden="true"
                  />
                </div>
                <h2 className="mt-5 text-xl font-semibold">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {detail}
                </p>
              </Card>
            </Link>
          ))}
        </section>
        <p className="mt-10 text-sm text-muted-foreground">
          The database is being prepared. Product specifications and benchmark
          results will be published with verifiable sources.
        </p>
      </main>
      <footer className="mx-auto max-w-6xl border-t border-border px-6 py-5 text-sm text-muted-foreground">
        MatrixBase
      </footer>
    </div>
  );
}
