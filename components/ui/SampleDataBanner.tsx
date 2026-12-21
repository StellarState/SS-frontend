"use client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { isDemoMode } from "@/lib/sampleData";
interface SampleDataBannerProps { feature?: string; className?: string; }
export function SampleDataBanner({ feature, className }: SampleDataBannerProps) {
  if (process.env.NODE_ENV === "production" && !isDemoMode()) return null;
  return (
    <Alert className={className}>
      <AlertTitle>Sample data</AlertTitle>
      <AlertDescription>
        This screen shows sample or simulated values{feature ? ` (${feature})` : ""}. They are not real transaction results.
      </AlertDescription>
    </Alert>
  );
}
export default SampleDataBanner;
