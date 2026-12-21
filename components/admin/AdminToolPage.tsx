"use client";

import type { ReactNode } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";

interface AdminToolPageProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function AdminToolPage({ title, description, children }: AdminToolPageProps) {
  usePageTitle(title);

  return (
    <main className="container mx-auto max-w-7xl space-y-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </main>
  );
}
