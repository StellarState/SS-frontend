import { RouteNotFoundFallback } from "@/components/layout/RouteNotFoundFallback";

export default function TicketNotFound() {
  return (
    <RouteNotFoundFallback
      title="Support ticket not found"
      description="The requested support ticket does not exist or you do not have access to it."
      backHref="/help/tickets"
      backLabel="Back to Tickets"
      testId="ticket-not-found"
    />
  );
}
