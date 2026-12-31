import { redirect } from "next/navigation";

// Analytics became the free asset search; old shortcuts and links still arrive here.
export default function AnalyticsPage() {
  redirect("/dashboard/assets");
}
