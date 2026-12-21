"use client";

import {
  Check,
  Copy,
  Facebook,
  Link2,
  Linkedin,
  Loader2,
  Mail,
  Send,
  Twitter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const REWARD_PER_REFERRAL = 25;
const REWARD_CURRENCY = "XLM";

interface ReferralCodeCardProps {
  referralCode: string;
  referralLink: string;
  copied: boolean;
  isRegenerating: boolean;
  onCopyLink: () => void;
  onRegenerateCode: () => void;
}

export function ReferralCodeCard({
  referralCode,
  referralLink,
  copied,
  isRegenerating,
  onCopyLink,
  onRegenerateCode,
}: ReferralCodeCardProps) {
  const shareTargets = [
    {
      label: "Share on X",
      icon: Twitter,
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(
        `Join me on StellarSettle and invest in tokenized invoices! ${referralLink}`
      )}`,
    },
    {
      label: "Share on Facebook",
      icon: Facebook,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`,
    },
    {
      label: "Share on LinkedIn",
      icon: Linkedin,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`,
    },
    {
      label: "Share via Telegram",
      icon: Send,
      href: `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent("Join me on StellarSettle!")}`,
    },
    {
      label: "Share via email",
      icon: Mail,
      href: `mailto:?subject=${encodeURIComponent("Join me on StellarSettle")}&body=${encodeURIComponent(`Sign up with my referral link: ${referralLink}`)}`,
    },
  ];

  return (
    <Card data-testid="referral-code-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="size-5" aria-hidden="true" /> Referral Code & Link Settings
        </CardTitle>
        <CardDescription>
          Unique copyable link. Earn {REWARD_PER_REFERRAL} {REWARD_CURRENCY} per funded and retained referral.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="referral-link-input">Referral link</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="referral-link-input"
              type="text"
              value={referralLink}
              readOnly
              aria-describedby="referral-code-hint"
              onFocus={(e) => e.target.select()}
              data-testid="referral-link-input"
            />
            <Button
              type="button"
              onClick={onCopyLink}
              aria-live="polite"
              aria-label="Copy referral link to clipboard"
              data-testid="copy-referral-link-btn"
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <p id="referral-code-hint">
              Your unique referral code: <span className="font-mono font-medium text-foreground" data-testid="referral-code-display">{referralCode || "—"}</span>
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRegenerateCode}
              disabled={isRegenerating || !referralCode}
              className="text-xs h-7 text-primary"
              data-testid="regenerate-code-btn"
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                  Generating...
                </>
              ) : (
                "Generate New Code"
              )}
            </Button>
          </div>
        </div>

        <div>
          <p id="share-label" className="mb-2 text-sm font-medium">
            Share via
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="share-label">
            {shareTargets.map(({ label, icon: Icon, href }) => (
              <Button key={label} type="button" variant="outline" size="icon" asChild>
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
                  <Icon aria-hidden="true" />
                </a>
              </Button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
