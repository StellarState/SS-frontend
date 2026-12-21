
import { PaymentInstructions } from "@/components/payment/PaymentInstructions";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Payment instructions — StellarSettle",
};

export default async function PaymentInstructionsPage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;

  return (
    <main className="container mx-auto max-w-5xl px-4 py-10 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pay your invoice</h1>
        <p className="text-sm text-muted-foreground">
          Review your payment instructions and settlement progress.
        </p>
      </div>
      <PaymentInstructions token={token ?? ""} />
    </main>
  );
}
