"use client";

import { AdminToolPage } from "@/components/admin/AdminToolPage";
import { DiscountRatesEditor } from "@/components/admin/DiscountRatesEditor";

export default function DiscountRatesPage() {
  return (
    <AdminToolPage
      title="Discount rate table"
      description="Schedule risk-tier and tenor rates and compare quote outcomes before publishing."
    >
      <DiscountRatesEditor />
    </AdminToolPage>
  );
}
