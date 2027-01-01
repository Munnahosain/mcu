import Link from "next/link";

const SECTIONS = [
  { title: "Product", links: [{ href: "/#features", label: "Features" }, { href: "/pricing", label: "Pricing" }, { href: "/download", label: "Windows app" }] },
  { title: "Resources", links: [{ href: "/docs", label: "Documentation" }, { href: "/support", label: "Support" }] },
];

export default function MarketingFooter() {
  return (
    <footer className="border-t border-foreground/15 py-12">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-[2fr_1fr_1fr] sm:px-6 lg:px-8">
        <div><p className="text-lg font-semibold tracking-tight">MCUSTOCK AI</p><p className="mt-2 text-sm text-foreground/65">Creative software for Windows.</p></div>
        {SECTIONS.map((section) => <nav key={section.title} aria-label={section.title}>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-foreground/60">{section.title}</h2>
          <div className="flex flex-col items-start gap-2 text-sm">{section.links.map((link) => <Link key={link.href} href={link.href} className="hover:underline focus-visible:underline">{link.label}</Link>)}</div>
        </nav>)}
      </div>
    </footer>
  );
}
