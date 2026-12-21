"use client";

import { useParams } from "next/navigation";
import { UnderwriterPublicProfile } from "@/components/underwriting/UnderwriterPublicProfile";
import { usePageTitle } from "@/hooks/usePageTitle";

export default function UnderwriterProfilePage() {
  const params = useParams<{ address: string }>();
  usePageTitle("Underwriter profile");
  return <main className="container mx-auto max-w-5xl space-y-6 px-4 py-8"><UnderwriterPublicProfile address={params.address} /></main>;
}
