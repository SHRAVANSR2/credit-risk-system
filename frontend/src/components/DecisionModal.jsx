import React, { useState, useEffect } from "react";

/**
 * DecisionModal — used by Loan Officer for:
 *   1. MANUAL_REVIEW → APPROVE or REJECT (via /decide)
 *   2. AUTO_APPROVE / AUTO_REJECT → Change Decision (via /override)
 *
 * Props:
 *   isOpen        — boolean
 *   onClose       — fn()
 *   onConfirm     — fn(decision, reason) — called with final values
 *   mode          — "manual" | "override"
 *   currentDecision — the existing AI decision string (for override mode display)
 *   applicantName — string
 *   loading       — boolean
 */
export default function DecisionModal({
  isOpen,
  onClose,
  onConfirm,
  mode = "manual",
  currentDecision = "",
  applicantName = "",
  loading = false,
  externalError = "",
}) {
  const [decision, setDecision] = useState("APPROVED");
  const [reason,   setReason]   = useState("");
  const [error,    setError]    = useState("");

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setDecision("APPROVED");
      setReason("");
      setError("");
    }
  }, [isOpen]);

  const handleConfirm = () => {
    if (!reason.trim() || reason.trim().length < 10) {
      setError("Please provide a reason of at least 10 characters. This is required for audit purposes.");
      return;
    }
    setError("");
    onConfirm(decision, reason.trim());
  };

  if (!isOpen) return null;

  const isOverride = mode === "override";
  const accentColor = decision === "APPROVED" ? "emerald" : "red";

  const DECISION_STYLES = {
    AUTO_APPROVE:  "text-emerald-400",
    AUTO_REJECT:   "text-red-400",
    MANUAL_REVIEW: "text-amber-400",
    APPROVED:      "text-emerald-400",
    REJECTED:      "text-red-400",
  };

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-200">
          <div>
            <h2 className="text-white font-bold text-lg">
              {isOverride ? "Change AI Decision" : "Make Decision"}
            </h2>
            <p className="text-slate-500 text-sm mt-0.5">{applicantName}</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500
                       hover:text-white hover:bg-zinc-800 transition"
          >
            ✕
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">

          {/* Override context banner */}
          {isOverride && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-sm">
              <p className="text-amber-400 font-medium mb-0.5">Overriding AI Decision</p>
              <p className="text-slate-500 text-xs">
                Current AI decision:{" "}
                <span className={`font-semibold ${DECISION_STYLES[currentDecision] || "text-zinc-300"}`}>
                  {currentDecision?.replace("_", " ")}
                </span>
                . This action is permanently logged with your name and reason.
              </p>
            </div>
          )}

          {/* Decision selector */}
          <div>
            <label className="block text-sm text-slate-500 mb-3">Your Decision</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDecision("APPROVED")}
                className={`py-3 rounded-xl border text-sm font-semibold transition
                  ${decision === "APPROVED"
                    ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-400"
                    : "bg-zinc-800 border-slate-200 text-slate-500 hover:border-zinc-500"
                  }`}
              >
                ✓ Approve
              </button>
              <button
                type="button"
                onClick={() => setDecision("REJECTED")}
                className={`py-3 rounded-xl border text-sm font-semibold transition
                  ${decision === "REJECTED"
                    ? "bg-red-500/20 border-red-500/50 text-red-400"
                    : "bg-zinc-800 border-slate-200 text-slate-500 hover:border-zinc-500"
                  }`}
              >
                ✗ Reject
              </button>
            </div>
          </div>

          {/* Mandatory reason */}
          <div>
            <label className="block text-sm text-slate-500 mb-1.5">
              Reason <span className="text-zinc-600">(required — minimum 10 characters)</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => { setReason(e.target.value); setError(""); }}
              rows={4}
              placeholder={
                isOverride
                  ? "Explain why you are overriding the AI decision…"
                  : decision === "APPROVED"
                  ? "Explain why this application is being approved…"
                  : "Explain why this application is being rejected…"
              }
              className={`w-full bg-zinc-800 border text-white rounded-xl px-4 py-3 text-sm
                         focus:outline-none focus:ring-1 transition placeholder:text-slate-300 resize-none
                         ${error
                           ? "border-red-500 focus:border-red-500 focus:ring-red-500"
                           : "border-slate-200 focus:border-emerald-500 focus:ring-emerald-500"
                         }`}
            />
            <div className="flex items-center justify-between mt-1">
              {error
                ? <p className="text-red-400 text-xs">{error || externalError}</p>
                : <span />
              }
              <p className={`text-xs ml-auto ${reason.trim().length >= 10 ? "text-slate-400" : "text-amber-500"}`}>
                {reason.trim().length} / 10 min
              </p>
            </div>
          </div>

          {/* Audit note */}
          <div className="bg-white rounded-xl p-3 text-xs text-slate-400">
            This decision will be permanently recorded with your username, timestamp, and reason,
            and a new blockchain hash will be generated.
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-slate-200">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-500
                       hover:text-white hover:border-zinc-500 text-sm transition"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={loading}
            className={`flex-1 py-2.5 rounded-xl text-white text-sm font-semibold transition
              disabled:opacity-50 flex items-center justify-center gap-2
              ${decision === "APPROVED"
                ? "bg-emerald-600 hover:bg-emerald-500"
                : "bg-red-600 hover:bg-red-500"
              }`}
          >
            {loading ? (
              <>
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Saving…
              </>
            ) : (
              `Confirm ${decision === "APPROVED" ? "Approval" : "Rejection"}`
            )}
          </button>
        </div>
      </div>
    </div>
  );
}