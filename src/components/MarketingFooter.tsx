import Link from "next/link";

const LINKS = [
  { href: "/docs", label: "Docs" },
  { href: "/pricing", label: "Pricing" },
  { href: "/download", label: "Windows app" },
];

export default function MarketingFooter() {
  return (
    <footer className="border-t border-foreground/[0.08] py-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 sm:px-6 lg:px-8 text-xs text-foreground/55 sm:flex-row sm:items-center sm:justify-between">
        <p>MCUSTOCK AI · Creative software for Windows.</p>
        <div className="flex flex-wrap gap-4 font-bold">
          {LINKS.map((link) => <Link key={link.href} href={link.href} className="hover:text-primary">{link.label}</Link>)}
        </div>
      </div>
    </footer>
  );
}
