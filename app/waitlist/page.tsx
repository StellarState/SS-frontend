import { staticMetadata } from "@/lib/public-route-metadata";
import { WaitlistPage } from "@/components/waitlist/WaitlistPage";

export const metadata = staticMetadata("waitlist");

export default function Page() {
  return <WaitlistPage />;
}
