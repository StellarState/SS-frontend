
import { PoolDetail } from "@/components/pools/PoolDetail";

export default async function PoolDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;

  return (
    <main className="container mx-auto px-4 py-8 pb-24">
      <PoolDetail poolId={params.id} />
    </main>
  );
}
