import { notFound } from "next/navigation";
import SystemCarePage from "../page";

const categories = ["temporary", "browser", "apps", "storage", "large", "duplicates", "downloads", "startup", "status", "security", "maintenance", "history", "applications"];

export function generateStaticParams() {
  return categories.map((category) => ({ category }));
}

export default async function ScopedCleanupPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (!categories.includes(category)) notFound();
  return <SystemCarePage />;
}
