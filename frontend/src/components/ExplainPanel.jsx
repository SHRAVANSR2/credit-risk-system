import React, { useState } from "react";
import { getExplanation, downloadExplanationPdf } from "../services/api";

// ── Feature label lookup ──────────────────────────────────────────────────────
const FEATURE_LABELS = {
  annual_inc:                   "Annual Income",
  loan_amnt:                    "Loan Amount",
  term:                         "Loan Term",
  emp_length:                   "Employment Length",
  dti:                          "Debt-to-Income",
  revol_util:                   "Revolving Utilization",
  delinq_2yrs:                  "Delinquencies (2yr)",
  open_acc:                     "Open Accounts",
  pub_rec:                      "Public Records",
  loan_to_income:               "Loan-to-Income",
  A1:                           "A1 — Working Capital",
  A2:                           "A2 — Equity Ratio",
  A3:                           "A3 — Operating Profit",
  A4:                           "A4 — Current Ratio",
  A6:                           "A6 — Net Profit",
  A7:                           "A7 — Leverage",
  A9:                           "A9 — Cash Flow",
  A19:                          "A19 — Retained Earnings",
  A34:                          "A34 — Short-term Debt",
  A36:                          "A36 — Cash Buffer",
  cash_flow_adequacy:           "Cash Flow Adequacy",
  cash_interest_stress:         "Cash Interest Stress",
  short_term_solvency_pressure: "ST Solvency Pressure",
  operating_volatility_3y:      "Operating Volatility",
  debt_expansion_risk:          "Debt Expansion Risk",
};

const label = (f) => FEATURE_LABELS[f] || f;

// ── Waterfall Chart ───────────────────────────────────────────────────────────
function WaterfallChart({ contributions, expectedValue }) {
  const entries   = Object.entries(contributions);
  const total     = entries.reduce((s, [, v]) => s + v, 0);
  const predicted = expectedValue + total;
  const maxAbs    = Math.max(...entries.map(([, v]) => Math.abs(v)), 0.0001);
  const scale = (v) => (Math.abs(v) / maxAbs) * 80;

  return (
    <div className="space-y-1">
      <div className="flex items-center text-xs text-slate-400 mb-2 gap-2">
        <span className="w-44 shrink-0 text-right">Feature</span>
        <span className="flex-1 text-center">← Reduces risk · Increases risk →</span>
        <span className="w-16 text-right">SHAP</span>
      </div>

      <div className="flex items-center gap-2 text-xs py-1 border-b border-slate-200">
        <span className="text-slate-400 w-44 shrink-0 text-right italic">Base rate</span>
        <div className="flex-1 h-2 bg-zinc-800 rounded-full" />
        <span className="w-16 text-right font-mono text-slate-400">
          {expectedValue.toFixed(4)}
        </span>
      </div>

      {entries.map(([feature, value]) => {
        const isRisk   = value > 0;
        const barWidth = scale(value);
        return (
          <div key={feature} className="flex items-center gap-2 text-xs py-0.5">
            <span className="text-slate-500 w-44 shrink-0 text-right truncate" title={label(feature)}>
              {label(feature)}
            </span>
            <div className="flex-1 h-2 flex items-center">
              <div className="flex-1 flex justify-end">
                {!isRisk && (
                  <div className="h-2 rounded-l-full bg-emerald-500 transition-all duration-500" style={{ width: `${barWidth}%` }} />
                )}
              </div>
              <div className="w-px h-3 bg-zinc-600 mx-0.5 shrink-0" />
              <div className="flex-1">
                {isRisk && (
                  <div className="h-2 rounded-r-full bg-red-500 transition-all duration-500" style={{ width: `${barWidth}%` }} />
                )}
              </div>
            </div>
            <span className={`w-16 text-right font-mono shrink-0 ${isRisk ? "text-red-400" : "text-emerald-400"}`}>
              {isRisk ? "+" : "−"}{Math.abs(value).toFixed(4)}
            </span>
          </div>
        );
      })}

      <div className="flex items-center gap-2 text-xs py-1 border-t border-slate-200 mt-1">
        <span className="text-zinc-300 w-44 shrink-0 text-right font-semibold italic">Predicted (raw)</span>
        <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${predicted > expectedValue ? "bg-red-500/60" : "bg-emerald-500/60"}`}
            style={{ width: `${Math.min(Math.abs((predicted / (expectedValue || 1)) * 50), 100)}%` }}
          />
        </div>
        <span className="w-16 text-right font-mono text-white font-semibold">{predicted.toFixed(4)}</span>
      </div>

      <p className="text-xs text-zinc-600 mt-2">
        Predicted&nbsp;=&nbsp;base&nbsp;rate ({expectedValue.toFixed(4)}) +
        sum of contributions. Positive values increase default probability;
        negative values reduce it.
      </p>
    </div>
  );
}

// ── Reasoning Cards ───────────────────────────────────────────────────────────
function ReasoningCards({ reasoning }) {
  if (!reasoning || reasoning.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-slate-400 text-sm">No knowledge-graph reasoning available for this application.</p>
        <p className="text-zinc-600 text-xs mt-1">This usually means Neo4j is not connected or no entries exist for these features yet.</p>
      </div>
    );
  }

  const sorted = [...reasoning].sort((a, b) => {
    if (a.direction === b.direction) return Math.abs(b.shap) - Math.abs(a.shap);
    return a.direction === "risk" ? -1 : 1;
  });

  return (
    <div className="space-y-3">
      {sorted.map((item) => {
        const isRisk      = item.direction === "risk";
        const borderColor = isRisk ? "border-red-500/30" : "border-emerald-500/30";
        const tagColor    = isRisk
          ? "bg-red-500/10 text-red-400 border border-red-500/20"
          : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
        const dotColor    = isRisk ? "bg-red-500" : "bg-emerald-500";

        return (
          <div key={item.feature} className={`bg-zinc-800/50 border ${borderColor} rounded-xl p-4`}>
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full shrink-0 mt-0.5 ${dotColor}`} />
                <span className="text-white text-xs font-semibold">{label(item.feature)}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${tagColor}`}>
                  {isRisk ? "↑ Increases risk" : "↓ Reduces risk"}
                </span>
                <span className={`text-xs font-mono ${isRisk ? "text-red-400" : "text-emerald-400"}`}>
                  {isRisk ? "+" : "−"}{Math.abs(item.shap).toFixed(4)}
                </span>
              </div>
            </div>
            {item.concept && (
              <p className="text-slate-500 text-xs mb-1">
                <span className="text-slate-400">Concept: </span>{item.concept}
                {item.risk_factor && <><span className="text-slate-400"> · Risk: </span><span>{item.risk_factor}</span></>}
              </p>
            )}
            {item.explanation && <p className="text-slate-500 text-xs leading-relaxed">{item.explanation}</p>}
            {item.review_hint && (
              <div className="mt-2 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                <p className="text-amber-400 text-xs"><span className="font-semibold">Review hint: </span>{item.review_hint}</p>
              </div>
            )}
            <p className="text-zinc-600 text-xs mt-2">
              Actual value: <span className="font-mono text-slate-500">{item.value}</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}

// ── Confidence Band ───────────────────────────────────────────────────────────
function ConfidenceBand({ pd, creditScore }) {
  const pdPct           = Math.round(pd * 100);
  const distFromLower   = Math.abs(creditScore - 3);
  const distFromUpper   = Math.abs(creditScore - 8);
  const distFromNearest = Math.min(distFromLower, distFromUpper);
  const uncertainty     = Math.max(3, Math.round(12 - distFromNearest * 3.6));
  const low             = Math.max(0,   pdPct - uncertainty);
  const high            = Math.min(100, pdPct + uncertainty);

  const confidenceLabel =
    distFromNearest > 2   ? "High"
    : distFromNearest > 1 ? "Moderate"
    : "Low";

  const confidenceColor =
    distFromNearest > 2   ? "text-emerald-400"
    : distFromNearest > 1 ? "text-amber-400"
    : "text-red-400";

  const bandColor =
    pdPct > 60  ? "bg-red-500"
    : pdPct > 30 ? "bg-amber-500"
    : "bg-emerald-500";

  return (
    <div className="bg-zinc-800/50 border border-zinc-700 rounded-xl p-4 mt-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-zinc-300 text-xs font-medium">PD Estimate &amp; Uncertainty Range</p>
          <p className="text-zinc-600 text-xs mt-0.5 font-mono">
            {pdPct}% PD &nbsp;·&nbsp; ±{uncertainty}pp &nbsp;·&nbsp; {low}%–{high}%
          </p>
        </div>
      </div>
      <div className="relative h-5 bg-zinc-700 rounded-full overflow-hidden mb-2">
        <div
          className="absolute top-0 h-full bg-zinc-500/40 rounded-full"
          style={{ left: `${low}%`, width: `${high - low}%` }}
        />
        <div
          className={`absolute top-0 h-full ${bandColor} rounded-full transition-all duration-700`}
          style={{ width: `${pdPct}%`, opacity: 0.85 }}
        />
        <div className="absolute top-0 h-full w-px bg-white/20" style={{ left: "30%" }} />
        <div className="absolute top-0 h-full w-px bg-white/20" style={{ left: "60%" }} />
      </div>
      <div className="flex items-center justify-between text-xs mb-2.5">
        <span className="text-slate-400">0% PD</span>
        <span className="text-zinc-600 text-xs">shaded band = ±{uncertainty}pp uncertainty</span>
        <span className="text-slate-400">100% PD</span>
      </div>
      <p className="text-zinc-600 text-xs leading-relaxed">
        {distFromNearest <= 1
          ? "This application scores near a decision boundary. Manual review of individual factors is recommended."
          : distFromNearest <= 2
          ? "Score is moderately distant from boundaries. Review the top risk factors before finalising."
          : "Score is well within its band. The prediction is stable and unlikely to shift with small input variation."
        }
      </p>
    </div>
  );
}

// ── Report Display ────────────────────────────────────────────────────────────
function ReportDisplay({ text }) {
  const lines = text.split("\n").filter((l) => l.trim());
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {lines.map((line, i) => {
        const trimmed  = line.trim();
        const isHeader = trimmed.length < 60 && !['.', ',', ':', ';'].includes(trimmed.at(-1));
        return isHeader ? (
          <p key={i} className="text-white font-semibold mt-4 first:mt-0">{trimmed}</p>
        ) : (
          <p key={i} className="text-slate-500">{trimmed}</p>
        );
      })}
    </div>
  );
}

// ── Tab button ────────────────────────────────────────────────────────────────
function Tab({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 py-2 rounded-lg text-xs font-semibold transition
        ${active ? "bg-zinc-700 text-white" : "text-slate-400 hover:text-zinc-300"}`}
    >
      {children}
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ExplainPanel({ applicationId, applicationType, onExplainLoaded }) {
  const [state,       setState]       = useState("idle");
  const [data,        setData]        = useState(null);
  const [errorMsg,    setErrorMsg]    = useState("");
  const [downloading, setDownloading] = useState(false);
  const [activeTab,   setActiveTab]   = useState("chart");

  const load = async () => {
    setState("loading");
    setErrorMsg("");
    try {
      const { data: result } = await getExplanation(applicationType, applicationId);
      setData(result);
      setState("done");
      // Notify parent so voice assistant context gets SHAP data
      if (onExplainLoaded) onExplainLoaded(result);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || "Failed to generate explanation.");
      setState("error");
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const response = await downloadExplanationPdf(applicationType, applicationId);
      const url  = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href  = url;
      const name = data?.applicant_name || data?.company_name || `application_${applicationId}`;
      link.setAttribute("download", `evaluation_${applicationId}_${name.replace(/\s+/g, "_")}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch { /* silently fail */ }
    finally { setDownloading(false); }
  };

  const PanelHeader = () => (
    <div className="flex items-center gap-2 mb-4">
      <div className="w-6 h-6 bg-emerald-500/20 rounded-md flex items-center justify-center">
        <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
      </div>
      <h3 className="text-white font-semibold text-sm">Why did the AI decide this?</h3>
    </div>
  );

  if (state === "idle") {
    return (
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 shadow-sm">
        <PanelHeader />
        <div className="rounded-xl border border-dashed border-zinc-700 p-6 text-center mb-4">
          <div className="w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center mx-auto mb-3">
            <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
            </svg>
          </div>
          <p className="text-slate-500 text-sm font-medium mb-1">SHAP Explainability</p>
          <p className="text-zinc-600 text-xs leading-relaxed mb-4">
            Generate a waterfall chart, knowledge-graph reasoning, and an AI analyst report for this application.
          </p>
          <button onClick={load} className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition">
            Generate Explanation
          </button>
        </div>
      </div>
    );
  }

  if (state === "loading") {
    return (
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 shadow-sm">
        <PanelHeader />
        <div className="flex flex-col items-center py-8 gap-4">
          <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <div className="text-center">
            <p className="text-white text-sm font-medium mb-1">Generating explanation…</p>
            <p className="text-slate-400 text-xs">Running SHAP analysis and building analyst report</p>
          </div>
        </div>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 shadow-sm">
        <PanelHeader />
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-sm text-red-400 mb-4">{errorMsg}</div>
        <button onClick={load} className="text-emerald-400 hover:text-emerald-300 text-sm transition">↺ Try again</button>
      </div>
    );
  }

  const reasoningCount = data?.reasoning?.length ?? 0;

  return (
    <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 bg-emerald-500/20 rounded-md flex items-center justify-center">
            <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <h3 className="text-white font-semibold text-sm">Why did the AI decide this?</h3>
        </div>
        <button
          onClick={handleDownloadPdf}
          disabled={downloading}
          className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white
                     border border-zinc-600 hover:border-zinc-400 px-3 py-1.5 rounded-lg
                     transition disabled:opacity-50"
        >
          {downloading ? (
            <><svg className="animate-spin w-3 h-3" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>Downloading…</>
          ) : (
            <><svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>Download PDF</>
          )}
        </button>
      </div>

      <div className="flex gap-1 mb-5 bg-zinc-800 rounded-xl p-1">
        <Tab active={activeTab === "chart"}     onClick={() => setActiveTab("chart")}>Waterfall Chart</Tab>
        <Tab active={activeTab === "reasoning"} onClick={() => setActiveTab("reasoning")}>
          Reasoning
          {reasoningCount > 0 && (
            <span className="ml-1.5 bg-emerald-500/30 text-emerald-300 text-xs rounded-full px-1.5 py-0.5">{reasoningCount}</span>
          )}
        </Tab>
        <Tab active={activeTab === "report"} onClick={() => setActiveTab("report")}>Analyst Report</Tab>
      </div>

      {activeTab === "chart" && (
        <>
          <WaterfallChart contributions={data.shap_contributions} expectedValue={data.expected_value ?? 0} />
          <ConfidenceBand pd={data.probability_of_default} creditScore={data.credit_score} />
        </>
      )}
      {activeTab === "reasoning" && (
        <div className="max-h-[32rem] overflow-y-auto pr-1"><ReasoningCards reasoning={data.reasoning} /></div>
      )}
      {activeTab === "report" && (
        <div className="max-h-96 overflow-y-auto pr-1"><ReportDisplay text={data.report} /></div>
      )}
    </div>
  );
}