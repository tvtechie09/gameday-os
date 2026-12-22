import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JpSportsDemo } from "@/components/demo/jp-sports-demo";
import { jpDemoAvailable } from "@/lib/demo/jp-sports";

export const metadata: Metadata = { title: "JP Sports · Townstand Venue Preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function JpSportsDemoPage() {
  // Deliberately preview/dev only. The existing Vercel Authentication policy
  // protects preview traffic. This route adds no login, roles or grants.
  if (!jpDemoAvailable(process.env.NODE_ENV, process.env.VERCEL_ENV)) notFound();
  return <JpSportsDemo />;
}
