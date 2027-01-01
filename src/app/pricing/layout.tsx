import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing | MCUSTOCK AI",
  description: "Plans and credits for MCUSTOCK AI.",
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
