"use client";

import { useState } from "react";
import {
  Plus,
  Edit2,
  Trash2,
  Power,
  TrendingUp,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useWallet } from "@/context/WalletContext";
import { useAutoInvestRules } from "@/hooks/useAutoInvestRules";
import { RuleFormDialog } from "./RuleFormDialog";
import { AutoInvestHistory } from "./AutoInvestHistory";

export interface AutoInvestRule {
  id: string;
  name: string;
  category: string;
  minYield: number;
  maxFaceValue: number;
  riskTier: string;
  maxPerInvoice: number;
  isEnabled: boolean;
  createdAt: string;
}

export function AutoInvestRulesPage() {
  const { address } = useWallet();
  const {
    rules,
    history,
    isLoading,
    isError,
    create,
    update,
    toggle,
    remove,
  } = useAutoInvestRules(address);
  const [showFormDialog, setShowFormDialog] = useState(false);
  const [editingRule, setEditingRule] = useState<AutoInvestRule | null>(null);
  const [balanceThreshold] = useState(1000); // XLM

  const historyItems = history.map((event) => ({
    id: event.id,
    invoiceId: event.invoice_id,
    ruleName: event.sector ?? "Auto-invest",
    amount: event.amount,
    yield: event.yield_percentage,
    timestamp: event.executed_at,
    status: "completed" as const,
  }));

  if (!address) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader>
            <CardTitle>Connect Wallet</CardTitle>
            <CardDescription>
              Please connect your wallet to manage auto-invest rules
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const handleSaveRule = (rule: Omit<AutoInvestRule, "id" | "createdAt">) => {
    if (editingRule) {
      update.mutate(
        { id: editingRule.id, rule },
        { onSettled: () => setEditingRule(null) },
      );
    } else {
      create.mutate(rule);
    }
    setShowFormDialog(false);
  };

  const handleDeleteRule = (id: string) => {
    remove.mutate(id);
  };

  const handleToggleRule = (rule: AutoInvestRule) => {
    toggle.mutate({ id: rule.id, isEnabled: !rule.isEnabled });
  };

  const handleEditRule = (rule: AutoInvestRule) => {
    setEditingRule(rule);
    setShowFormDialog(true);
  };

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Auto-Invest Rules</h1>
        <p className="text-muted-foreground mt-1">
          Set up automatic investment rules for hands-free portfolio growth
        </p>
      </div>

      {isError && (
        <Card className="mb-6 border-red-200 bg-red-50" role="alert">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-red-900">
              <AlertCircle className="size-5" aria-hidden="true" />
              Could not load your rules
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-red-800">
              Refresh the page to try again.
            </p>
          </CardContent>
        </Card>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 text-muted-foreground mb-6" data-testid="rules-loading">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Loading your auto-invest rules…
        </div>
      )}

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Rules</CardDescription>
            <CardTitle className="text-3xl">
              {rules.filter((r) => r.isEnabled).length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Rules</CardDescription>
            <CardTitle className="text-3xl">{rules.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Balance Threshold</CardDescription>
            <CardTitle className="text-3xl">
              {balanceThreshold.toLocaleString()} XLM
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Active Rules Section */}
      <Card className="mb-6">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="size-5" aria-hidden="true" />
              Active Rules
            </CardTitle>
            <CardDescription>
              Manage and configure your auto-invest rules
            </CardDescription>
          </div>
          <Button
            onClick={() => {
              setEditingRule(null);
              setShowFormDialog(true);
            }}
            size="sm"
          >
            <Plus className="size-4 mr-2" aria-hidden="true" />
            New Rule
          </Button>
        </CardHeader>
        <CardContent>
          {!isLoading && rules.length === 0 ? (
            <div className="text-center py-8" data-testid="rules-empty">
              <p className="text-muted-foreground mb-4">No rules created yet</p>
              <Button
                onClick={() => {
                  setEditingRule(null);
                  setShowFormDialog(true);
                }}
                variant="outline"
              >
                Create Your First Rule
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rule Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Min Yield</TableHead>
                    <TableHead>Max Face Value</TableHead>
                    <TableHead>Risk Tier</TableHead>
                    <TableHead>Max Per Invoice</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="font-medium">{rule.name}</TableCell>
                      <TableCell>{rule.category}</TableCell>
                      <TableCell>{rule.minYield}%</TableCell>
                      <TableCell>
                        ${rule.maxFaceValue.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{rule.riskTier}</Badge>
                      </TableCell>
                      <TableCell>
                        ${rule.maxPerInvoice.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={rule.isEnabled ? "default" : "secondary"}
                        >
                          {rule.isEnabled ? "Enabled" : "Disabled"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleRule(rule)}
                            title={
                              rule.isEnabled ? "Disable rule" : "Enable rule"
                            }
                          >
                            <Power className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditRule(rule)}
                          >
                            <Edit2 className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteRule(rule.id)}
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Auto-Invest History */}
      <AutoInvestHistory history={historyItems} />

      {/* Rule Form Dialog */}
      <RuleFormDialog
        open={showFormDialog}
        onOpenChange={setShowFormDialog}
        onSave={handleSaveRule}
        editingRule={editingRule}
      />
    </main>
  );
}
