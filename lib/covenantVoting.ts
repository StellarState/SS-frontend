export interface PrincipalVote {
  eligible_principal: number;
  approval_principal: number;
  rejection_principal: number;
  quorum_percentage: number;
  expires_at: string;
  status: "open" | "approved" | "rejected" | "expired";
}

export interface CovenantVoteProgress {
  participation_principal: number;
  participation_percentage: number;
  approval_percentage: number;
  quorum_met: boolean;
  expired: boolean;
  can_vote: boolean;
}

export function covenantVoteProgress(proposal: PrincipalVote, now: number = Date.now()): CovenantVoteProgress {
  const eligible = Math.max(0, proposal.eligible_principal);
  const approval = Math.max(0, proposal.approval_principal);
  const rejection = Math.max(0, proposal.rejection_principal);
  const participation = approval + rejection;
  const participationPercentage = eligible > 0 ? participation / eligible * 100 : 0;
  const approvalPercentage = participation > 0 ? approval / participation * 100 : 0;
  const expiry = Date.parse(proposal.expires_at);
  const expired = !Number.isFinite(expiry) || now >= expiry || proposal.status === "expired";
  return {
    participation_principal: participation,
    participation_percentage: participationPercentage,
    approval_percentage: approvalPercentage,
    quorum_met: participationPercentage >= proposal.quorum_percentage,
    expired,
    can_vote: proposal.status === "open" && !expired,
  };
}