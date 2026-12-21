
import { DebtorConfirmation } from "@/components/debtor/DebtorConfirmation";

/**
 * Public debtor confirmation landing page (#574). Lives outside the dashboard
 * route groups, so it needs no wallet connection or login.
 */
export default async function DebtorConfirmationPage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  return <DebtorConfirmation token={params.token ?? ""} />;
}
