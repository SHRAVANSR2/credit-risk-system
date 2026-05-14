import React, { useState } from "react";
import { submitDecision } from "../services/api";
import ScoreGauge from "./ScoreGauge";

const DECISION_STYLES = {
  AUTO_APPROVE: {
    bg: "bg-emerald-500/10", border: "border-emerald-500/30",
    text: "text-emerald-400", badge: "bg-emerald-500/20 text-emerald-300",
    label: "AUTO APPROVED",
  },
  MANUAL_REVIEW: {
    bg: "bg-amber-500/10", border: "border-amber-500/30",
    text: "text-amber-400", badge: "bg-amber-500/20 text-amber-300",
    label: "MANUAL REVIEW",
  },
  AUTO_REJECT: {
    bg: "bg-red-500/10", border: "border-red-500/30",
    text: "text-red-400", badge: "bg-red-500/20 text-red-300",
    label: "AUTO REJECTED",
  },
};

export default function ResultCard({ result, applicationType, onReset }) {
  const [deciding,      setDeciding]      = useState(false);
  const [finalDecision, setFinalDecision] = useState(result.decision);
  const [blockchainHash, setBlockchainHash] = useState(null);
  const [error,         setError]         = useState("");

  React.useEffect(() => {
    setFinalDecision(result.decision);
    setBlockchainHash(null);
    setError("");
  }, [result.id]);

  const style    = DECISION_STYLES[finalDecision] || DECISION_STYLES["MANUAL_REVIEW"];
  const isManual = finalDecision === "MANUAL_REVIEW";

  const decide = async (decision) => {
    setError("");
    setDeciding(true);
    try {
      const { data } = await submitDecision({
        application_id:   result.id,
        application_type: applicationType,
        decision,
      });
      setFinalDecision(decision === "APPROVED" ? "AUTO_APPROVE" : "AUTO_REJECT");
      if (data.blockchain_hash) setBlockchainHash(data.blockchain_hash);
    } catch (e) {
      setError(e.response?.data?.detail || "Decision failed");
    } finally {
      setDeciding(false);
    }
  };

  return (
    <div className={`rounded-2xl border p-6 ${style.bg} ${style.border}`}>
      <div className="flex items-start justify-between mb-6">
        <div>
          <span className={`text-xs font-bold tracking-widest uppercase px-3 py-1 rounded-full ${style.badge}`}>
            {DECISION_STYLES[finalDecision]?.label}
          </span>
          <h3 className="text-white font-bold text-xl mt-3">{result.name}</h3>
          <p className="text-slate-500 text-sm">Application #{result.id}</p>
        </div>
        <ScoreGauge score={result.credit_score} size="sm" />
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-slate-50 rounded-xl p-4">
          <p className="text-slate-500 text-xs mb-1">Probability of Default</p>
          <p className="text-white font-bold text-lg">
            {(result.probability_of_default * 100).toFixed(2)}%
          </p>
        </div>
        <div className="bg-slate-50 rounded-xl p-4">
          <p className="text-slate-500 text-xs mb-1">Credit Score</p>
          <p className={`font-bold text-lg ${style.text}`}>{result.credit_score.toFixed(4)}</p>
        </div>
      </div>

      {/* Score Interpretation */}
      <div className="bg-slate-50 rounded-xl p-4 mb-6 text-sm text-slate-500">
        <span className="font-medium text-zinc-300">Threshold: </span>
        Score &gt; 8 = Auto Approve &nbsp;|&nbsp; 3–8 = Manual Review &nbsp;|&nbsp; &lt; 3 = Auto Reject
      </div>

      {/* Manual override buttons */}
      {isManual && (
        <div className="space-y-3">
          <p className="text-amber-400 text-sm font-medium">⚠️  Manual decision required</p>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="flex gap-3">
            <button
              onClick={() => decide("APPROVED")} disabled={deciding}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white
                         font-semibold py-2.5 rounded-xl text-sm transition"
            >
              ✓ Approve
            </button>
            <button
              onClick={() => decide("REJECTED")} disabled={deciding}
              className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white
                         font-semibold py-2.5 rounded-xl text-sm transition"
            >
              ✗ Reject
            </button>
          </div>
        </div>
      )}

      {/* Blockchain hash */}
      {blockchainHash && (
        <div className="mt-4 bg-slate-50 rounded-xl p-3">
          <p className="text-slate-400 text-xs mb-1">Blockchain Hash</p>
          <p className="text-zinc-300 text-xs font-mono break-all">{blockchainHash}</p>
        </div>
      )}

      {/* New assessment button */}
      <button
        onClick={onReset}
        className="w-full mt-4 border border-slate-200 hover:border-zinc-500 text-slate-500
                   hover:text-white py-2.5 rounded-xl text-sm transition"
      >
        ← New Assessment
      </button>
    </div>
  );
}