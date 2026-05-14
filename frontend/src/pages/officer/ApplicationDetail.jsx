import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import NavBar from "../../components/NavBar";
import StatusBadge, { resolveStatus } from "../../components/StatusBadge";
import DecisionModal from "../../components/DecisionModal";
import ExplainPanel from "../../components/ExplainPanel";
import {
  getIndividualApplication,
  getCorporateApplication,
  submitDecision,
  overrideDecision,
} from "../../services/api";
import { usePdfExport } from "../../hooks/usePdfExport.js";
import ScoreGauge from "../../components/ScoreGauge";
import { useVoiceContext } from "../../context/VoiceContext";

// ── Animated Score Gauge ──────────────────────────────────────────────────────
function AnimatedGauge({ score, maxScore }) {
  const [displayed, setDisplayed] = useState(0);
  const animRef = useRef(null);

  useEffect(() => {
    const duration = 1200;
    const start    = performance.now();
    const animate  = (now) => {
      const pct = Math.min((now - start) / duration, 1);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - pct, 3);
      setDisplayed(score * eased);
      if (pct < 1) animRef.current = requestAnimationFrame(animate);
    };
    animRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animRef.current);
  }, [score]);

  const pct    = Math.min(Math.max(displayed / maxScore, 0), 1);
  const color  = pct > 0.8 ? "#10b981" : pct >= 0.3 ? "#f59e0b" : "#ef4444";
  const radius = 56;
  const circ   = 2 * Math.PI * radius;
  const dash   = circ * 0.75;
  const offset = dash * (1 - Math.min(Math.max(score / maxScore, 0), 1));

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width="150" height="150" className="-rotate-[135deg]">
        <circle cx="75" cy="75" r={radius} fill="none" stroke="#1e293b"
          strokeWidth="10" strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
        <circle cx="75" cy="75" r={radius} fill="none" stroke={color}
          strokeWidth="10" strokeDasharray={`${dash} ${circ}`}
          strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.16,1,0.3,1)" }} />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-3xl font-bold" style={{ color }}>
          {displayed.toFixed(2)}
        </span>
        <span className="text-zinc-400 text-xs mt-0.5">/ {maxScore}</span>
      </div>
    </div>
  );

}

// ── Field display helpers ─────────────────────────────────────────────────────
function FieldGrid({ fields }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {fields.map(([label, value]) => (
        <div key={label} className="bg-zinc-900 rounded-xl p-3">
          <p className="text-zinc-500 text-xs mb-0.5">{label}</p>
          <p className="text-white text-sm font-medium">{value ?? "—"}</p>
        </div>
      ))}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ApplicationDetail() {
  const { type, id } = useParams();
  const navigate     = useNavigate();

  const [app,          setApp]          = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState("");
  const [modalOpen,    setModalOpen]    = useState(false);
  const [modalMode,    setModalMode]    = useState("manual");   // "manual" | "override"
  const [deciding,     setDeciding]     = useState(false);
  const [actionError,  setActionError]  = useState("");
  const [successMsg,   setSuccessMsg]   = useState("");
  const { exportPdf, exporting }        = usePdfExport();
  const { setAppContext, speakFeedback } = useVoiceContext();

  useEffect(() => {
    async function load() {
      try {
        const fn = type === "individual" ? getIndividualApplication : getCorporateApplication;
        const { data } = await fn(id);
        setApp(data);
        setAppContext({ ...data, _page: "application_detail", _type: type });   // ← publish to Voice Assistant
      } catch {
        setError("Application not found or you do not have permission to view it.");
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => setAppContext(null);  // clear on unmount
  }, [type, id]);

  const openDecide   = () => { setModalMode("manual");   setModalOpen(true); setActionError(""); };
  const openOverride = () => { setModalMode("override");  setModalOpen(true); setActionError(""); };

  const handleConfirm = async (decision, reason) => {
    setDeciding(true);
    try {
      if (modalMode === "manual") {
        await submitDecision({
          application_id:   parseInt(id),
          application_type: type,
          decision,
          reason,
        });
      } else {
        await overrideDecision(type, id, {
          application_id:   parseInt(id),
          application_type: type,
          decision,
          reason,
        });
      }
      // Reload the updated application
      const fn = type === "individual" ? getIndividualApplication : getCorporateApplication;
      const { data } = await fn(id);
      setApp(data);
      setModalOpen(false);
      // Sync updated decision state into voice context
      setAppContext(prev => prev ? { ...prev, ...data, _page: "application_detail", _type: type } : prev);
      const decisionLabel = decision === "APPROVED" ? "approved" : "rejected";
      const name = data.applicant_name || data.company_name || "the applicant";
      speakFeedback(`Decision recorded — ${name}'s application has been ${decisionLabel}.`);
      setSuccessMsg(`Decision recorded: ${decision}`);
      setTimeout(() => setSuccessMsg(""), 4000);
    } catch (err) {
      setActionError(err.response?.data?.detail || "Failed to save decision.");
    } finally {
      setDeciding(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <NavBar title="Application Detail" accent="violet" />
        <div className="flex items-center justify-center py-32">
          <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
        </div>
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="min-h-screen bg-slate-50">
        <NavBar title="Application Detail" accent="violet" />
        <div className="max-w-xl mx-auto px-6 py-20 text-center">
          <p className="text-red-400 text-sm mb-4">{error || "Application not found."}</p>
          <button onClick={() => navigate("/officer/dashboard")}
            className="text-emerald-400 hover:text-emerald-300 text-sm">
            ← Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const applicantName  = app.applicant_name || app.company_name;
  const status         = resolveStatus(app.initial_decision, app.final_decision, app.manual_override);
  const isManual       = app.initial_decision === "MANUAL_REVIEW" && !app.final_decision;
  const isAutoDecided  = ["AUTO_APPROVE", "AUTO_REJECT"].includes(app.initial_decision);
  const isOverridden   = app.manual_override && isAutoDecided;
  const canStillDecide = isManual;
  // Override only for AUTO decisions not yet overridden
  const canOverride    = isAutoDecided && !isOverridden;

  // Build field arrays for display
  const isIndividual = type === "individual";
  const appFields = isIndividual ? [
    ["Age",                    `${app.age} years`],
    ["Annual Income",          app.annual_income != null ? `$${app.annual_income.toLocaleString()}` : null],
    ["Loan Amount",            app.loan_amount   != null ? `$${app.loan_amount.toLocaleString()}`   : null],
    ["Loan Term",              app.term          != null ? `${app.term} months`                     : null],
    ["Employment Length",      app.emp_length    != null ? `${app.emp_length} years`                : null],
    ["Debt-to-Income",         app.dti           != null ? `${app.dti}%`                            : null],
    ["Revolving Utilization",  app.revol_util    != null ? `${app.revol_util}%`                     : null],
    ["Delinquencies (2yr)",    app.delinq_2yrs],
    ["Open Accounts",          app.open_acc],
    ["Public Records",         app.pub_rec],
  ] : [
    ["A1 — Working Capital / Total Assets",          app.a1],
    ["A2 — Equity / Total Assets",                   app.a2],
    ["A3 — Operating Profit / Total Assets",         app.a3],
    ["A4 — Current Assets / ST Liabilities",         app.a4],
    ["A6 — Net Profit / Total Assets",               app.a6],
    ["A7 — Total Liabilities / Total Assets",        app.a7],
    ["A9 — Cash Flow / Total Liabilities",           app.a9],
    ["A19 — Retained Earnings / Total Assets",       app.a19],
    ["A34 — Short-term Liabilities / Total Liab.",   app.a34],
    ["A36 — Cash / Total Assets",                    app.a36],
    ["Operating Volatility (3Y)",                    app.operating_volatility_3y],
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar title="Application Detail" accent="violet" />

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-6">

        {/* Back + actions row */}
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => navigate("/officer/dashboard")}
            className="flex items-center gap-2 text-zinc-400 hover:text-white text-sm transition"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Dashboard
          </button>

          <div className="flex items-center gap-3">
            {successMsg && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400
                              text-sm rounded-xl px-4 py-2">
                ✓ {successMsg}
              </div>
            )}
            {/* PDF Export */}
            <button
              onClick={() => exportPdf(app, type)}
              disabled={exporting}
              className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700
                         hover:border-zinc-500 text-zinc-300 hover:text-white text-sm font-medium
                         px-4 py-2 rounded-xl transition disabled:opacity-50"
            >
              {exporting ? (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  Generating…
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Export PDF
                </>
              )}
            </button>
          </div>
        </div>

        {/* Top section — identity + score */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-start gap-6">

            {/* Left — applicant info */}
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-3">
                <StatusBadge status={status} />
                <span className={`text-xs px-2.5 py-1 rounded-full font-medium border
                  ${isIndividual
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                    : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  }`}>
                  {isIndividual ? "Individual" : "Corporate"}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-white mb-1">{applicantName}</h1>
              <p className="text-zinc-400 text-sm mb-4">Application #{app.id}</p>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-zinc-500 text-xs">Submitted by</p>
                  <p className="text-white font-medium">{app.created_by || "—"}</p>
                </div>
                <div>
                  <p className="text-zinc-500 text-xs">Submitted on</p>
                  <p className="text-white font-medium">
                    {new Date(app.created_at).toLocaleDateString("en-US", {
                      day: "numeric", month: "long", year: "numeric",
                    })}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 text-xs">AI Decision</p>
                  <p className="text-white font-medium">
                    {app.initial_decision?.replace("_", " ") || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-zinc-500 text-xs">Probability of Default</p>
                  <p className="text-white font-bold">
                    {app.probability_of_default != null
                      ? `${(app.probability_of_default * 100).toFixed(2)}%`
                      : "—"}
                  </p>
                </div>
              </div>
            </div>

            {/* Right — score gauge */}
            <div className="flex flex-col items-center gap-2">
              <p className="text-zinc-400 text-xs">Credit Score</p>
              {app.credit_score != null && <ScoreGauge score={app.credit_score} />}
              <div className="text-xs text-zinc-600 text-center">
                <span className="text-emerald-400">&gt;8</span> Approve ·{" "}
                <span className="text-amber-400">3–8</span> Review ·{" "}
                <span className="text-red-400">&lt;3</span> Reject
              </div>
            </div>
          </div>
        </div>

        {/* Override audit trail */}
        {isOverridden && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5">
            <p className="text-emerald-400 text-sm font-semibold mb-2">Officer Decision Override</p>
            <div className="grid sm:grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-zinc-500 text-xs">Decided By</p>
                <p className="text-white font-medium">{app.overridden_by || "—"}</p>
              </div>
              <div>
                <p className="text-zinc-500 text-xs">Final Decision</p>
                <p className={`font-bold ${app.final_decision === "APPROVED" ? "text-emerald-400" : "text-red-400"}`}>
                  {app.final_decision}
                </p>
              </div>
              <div>
                <p className="text-zinc-500 text-xs">Decided On</p>
                <p className="text-white font-medium">
                  {app.overridden_at
                    ? new Date(app.overridden_at).toLocaleDateString("en-US", {
                        day: "numeric", month: "long", year: "numeric",
                      })
                    : "—"}
                </p>
              </div>
            </div>
            {app.override_reason && (
              <div className="mt-3 bg-slate-50 rounded-xl p-3">
                <p className="text-zinc-500 text-xs mb-1">Reason</p>
                <p className="text-zinc-300 text-sm">{app.override_reason}</p>
              </div>
            )}
          </div>
        )}

        {/* Main two-column layout */}
        <div className="grid lg:grid-cols-3 gap-6">

          {/* Left — applicant fields + SHAP */}
          <div className="lg:col-span-2 space-y-6">

            {/* Entered Data */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-white font-semibold mb-4 text-sm">
                {isIndividual ? "Applicant Details" : "Financial Ratios"} — as entered by bank employee
              </h2>
              <FieldGrid fields={appFields} />
            </div>

            {/* Explain Panel */}
            <ExplainPanel
              applicationId={id}
              applicationType={type}
              onExplainLoaded={(explanation) => {
                setAppContext(prev => prev ? {
                  ...prev,
                  shap_values:           explanation.shap_contributions,
                  contributions:         explanation.shap_contributions,
                  expected_value:        explanation.expected_value,
                  reasoning:             explanation.reasoning,
                } : prev);
              }}
            />
          </div>

          {/* Right — decision controls + blockchain */}
          <div className="space-y-5">

            {/* Decision Controls */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h3 className="text-white font-semibold text-sm mb-4">Decision Controls</h3>

              {actionError && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm
                                rounded-xl p-3 mb-4">
                  {actionError}
                </div>
              )}

              {/* MANUAL_REVIEW — needs a decision */}
              {canStillDecide && (
                <div className="space-y-3">
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-sm">
                    <p className="text-amber-400 font-medium">⚠ Manual decision required</p>
                    <p className="text-zinc-400 text-xs mt-1">
                      This application scored in the review range and requires your decision.
                    </p>
                  </div>
                  <button
                    onClick={openDecide}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold
                               py-3 rounded-xl text-sm transition"
                  >
                    Make Decision
                  </button>
                </div>
              )}

              {/* AUTO decision — show AI verdict + override option */}
              {canOverride && (
                <div className="space-y-3">
                  <div className={`rounded-xl p-3 text-sm border ${
                    app.initial_decision === "AUTO_APPROVE"
                      ? "bg-emerald-500/10 border-emerald-500/30"
                      : "bg-red-500/10 border-red-500/30"
                  }`}>
                    <p className={`font-semibold ${
                      app.initial_decision === "AUTO_APPROVE" ? "text-emerald-400" : "text-red-400"
                    }`}>
                      {app.initial_decision === "AUTO_APPROVE" ? "✓ Auto Approved by AI" : "✗ Auto Rejected by AI"}
                    </p>
                    <p className="text-zinc-400 text-xs mt-1.5">
                      Review the details above — do you want to override this AI decision?
                    </p>
                  </div>
                  <button
                    onClick={openOverride}
                    className="w-full border border-zinc-600 hover:border-emerald-500 text-zinc-300
                               hover:text-emerald-400 font-medium py-3 rounded-xl text-sm transition"
                  >
                    Override AI Decision
                  </button>
                </div>
              )}

              {/* Already decided by officer + not auto */}
              {!canStillDecide && !canOverride && (
                <div className="bg-zinc-900 rounded-xl p-3 text-sm text-zinc-400 text-center">
                  Decision finalised
                </div>
              )}
            </div>

            {/* Blockchain */}
            {app.blockchain_hash && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                <h3 className="text-white font-semibold text-sm mb-3">Blockchain Audit</h3>
                <div className="space-y-2">
                  <div>
                    <p className="text-zinc-500 text-xs mb-1">Hash</p>
                    <p className="text-zinc-300 text-xs font-mono break-all bg-zinc-800
                                  rounded-lg p-2">{app.blockchain_hash}</p>
                  </div>
                  {app.blockchain_tx && (
                    <div>
                      <p className="text-zinc-500 text-xs mb-1">Transaction</p>
                      <p className="text-zinc-300 text-xs font-mono break-all bg-zinc-800
                                    rounded-lg p-2">{app.blockchain_tx}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Decision Modal */}
      <DecisionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onConfirm={handleConfirm}
        mode={modalMode}
        currentDecision={app.initial_decision}
        applicantName={applicantName}
        loading={deciding}
      />
    </div>
  );
}