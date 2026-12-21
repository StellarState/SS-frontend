"use client";

import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { usePageTitle } from "@/hooks/usePageTitle";
import { hasAdminRole } from "@/lib/adminAuth";

export function AdminReviewToolPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const { jwt, isInitializing } = useAuth();
  usePageTitle(title);
  if (isInitializing) return null;
  if (!hasAdminRole(jwt)) {
    return <main className="container mx-auto flex justify-center px-4 py-16"><Card className="w-full max-w-md" data-testid="admin-review-denied"><CardContent className="flex flex-col items-center space-y-3 pt-6 text-center"><ShieldAlert className="h-12 w-12 text-destructive" /><h1 className="text-xl font-bold">Access denied</h1><p className="text-sm text-muted-foreground">Connect an admin wallet to review these cases.</p></CardContent></Card></main>;
  }
  return <main className="container mx-auto max-w-7xl space-y-6 px-4 py-8"><header><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-muted-foreground">{description}</p></header>{children}</main>;
}
