import React from "react";

// ── AI Decision badges (what the model decided) ───────────────────────────────
const AI_STYLES = {
  AUTO_APPROVE:  { bg: "bg-emerald-500/15", text: "text-emerald-400", border: "border-emerald-500/30", label: "Auto Approved"  },
  AUTO_REJECT:   { bg: "bg-red-500/15",     text: "text-red-400",     border: "border-red-500/30",     label: "Auto Rejected"  },
  MANUAL_REVIEW: { bg: "bg-amber-500/15",   text: "text-amber-400",   border: "border-amber-500/30",   label: "Manual Review"  },
};

// ── Final outcome badges (what actually happens to the loan) ──────────────────
const OUTCOME_STYLES = {
  APPROVED:              { bg: "bg-emerald-500/15", text: "text-emerald-400", border: "border-emerald-500/30", label: "Approved"               },
  REJECTED:              { bg: "bg-red-500/15",     text: "text-red-400",     border: "border-red-500/30",     label: "Rejected"               },
  OVERRIDDEN_APPROVED:   { bg: "bg-emerald-500/15",  text: "text-emerald-400",  border: "border-emerald-500/30",  label: "Overridden · Approved"  },
  OVERRIDDEN_REJECTED:   { bg: "bg-emerald-500/15",  text: "text-emerald-400",  border: "border-emerald-500/30",  label: "Overridden · Rejected"  },
  AWAITING_REVIEW:       { bg: "bg-amber-500/15",   text: "text-amber-400",   border: "border-amber-500/30",   label: "Awaiting Review"        },
  AWAITING_CONFIRMATION: { bg: "bg-zinc-500/15",   text: "text-zinc-400",   border: "border-zinc-500/30",   label: "Awaiting Decision"  },
};

/**
 * Derive the AI decision key from initial_decision.
 */
export function getAIDecision(initial) {
  if (initial === "AUTO_APPROVE")  return "AUTO_APPROVE";
  if (initial === "AUTO_REJECT")   return "AUTO_REJECT";
  if (initial === "MANUAL_REVIEW") return "MANUAL_REVIEW";
  return null;
}

/**
 * Derive the final outcome key from the application record.
 *
 * Rules:
 *  - AUTO_APPROVE  → Approved  (unless overridden to Rejected)
 *  - AUTO_REJECT   → Rejected  (unless overridden to Approved)
 *  - MANUAL_REVIEW → Awaiting Review (until officer decides)
 *  - Officer overrides any of the above → Overridden
 */
export function getFinalOutcome(initial, finalDecision, manualOverride) {
  // Officer overrode — always show Overridden · <their decision>
  if (manualOverride && finalDecision === "APPROVED") return "OVERRIDDEN_APPROVED";
  if (manualOverride && finalDecision === "REJECTED") return "OVERRIDDEN_REJECTED";

  // Manual review — pending or decided
  if (initial === "MANUAL_REVIEW" && !finalDecision)               return "AWAITING_REVIEW";
  if (initial === "MANUAL_REVIEW" && finalDecision === "APPROVED") return "APPROVED";
  if (initial === "MANUAL_REVIEW" && finalDecision === "REJECTED") return "REJECTED";

  // Auto decisions — wait for loan officer confirmation before showing final status
  if (initial === "AUTO_APPROVE" && !finalDecision)               return "AWAITING_CONFIRMATION";
  if (initial === "AUTO_APPROVE" && finalDecision === "APPROVED") return "APPROVED";
  if (initial === "AUTO_APPROVE" && finalDecision === "REJECTED") return "REJECTED";

  if (initial === "AUTO_REJECT"  && !finalDecision)               return "AWAITING_CONFIRMATION";
  if (initial === "AUTO_REJECT"  && finalDecision === "APPROVED") return "APPROVED";
  if (initial === "AUTO_REJECT"  && finalDecision === "REJECTED") return "REJECTED";

  return null;
}

/** @deprecated Use getAIDecision + getFinalOutcome instead */
export function resolveStatus(initial, final, manualOverride, confirmedBy) {
  return getFinalOutcome(initial, final, manualOverride) || "AWAITING_REVIEW";
}

export function AIDecisionBadge({ initial, small = false }) {
  const key = getAIDecision(initial);
  const s = AI_STYLES[key] || AI_STYLES.MANUAL_REVIEW;
  return (
    <span className={`inline-flex items-center border rounded-full font-medium
                      ${small ? "text-xs px-2 py-0.5" : "text-xs px-3 py-1"}
                      ${s.bg} ${s.text} ${s.border}`}>
      {s.label}
    </span>
  );
}

export function OutcomeBadge({ initial, finalDecision, manualOverride, small = false }) {
  const key = getFinalOutcome(initial, finalDecision, manualOverride);
  const s = OUTCOME_STYLES[key] || AI_STYLES[key] || OUTCOME_STYLES.AWAITING_REVIEW;
  return (
    <span className={`inline-flex items-center border rounded-full font-medium
                      ${small ? "text-xs px-2 py-0.5" : "text-xs px-3 py-1"}
                      ${s.bg} ${s.text} ${s.border}`}>
      {s.label}
    </span>
  );
}

// Default export for backwards compat — renders the final outcome badge
export default function StatusBadge({ status, small = false }) {
  const s = OUTCOME_STYLES[status] || AI_STYLES[status] || OUTCOME_STYLES.AWAITING_REVIEW;
  return (
    <span className={`inline-flex items-center border rounded-full font-medium
                      ${small ? "text-xs px-2 py-0.5" : "text-xs px-3 py-1"}
                      ${s.bg} ${s.text} ${s.border}`}>
      {s.label}
    </span>
  );
}