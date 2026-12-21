import { TicketDetail } from "@/components/help/TicketDetail";

export default async function TicketDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <TicketDetail ticketId={params.id} />;
}
