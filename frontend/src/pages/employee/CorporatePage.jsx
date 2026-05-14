import React, { useState, useRef, useCallback, useEffect } from "react";
import NavBar from "../../components/NavBar";
import { predictCorporate } from "../../services/api";
import { useNavigate } from "react-router-dom";
import { useVoiceContext } from "../../context/VoiceContext";

// ── Tooltip ───────────────────────────────────────────────────────────────────
function Tooltip({ text }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative inline-flex ml-1">
      <button type="button"
        onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)} onBlur={() => setShow(false)}
        className="w-4 h-4 rounded-full bg-zinc-700 text-zinc-400 hover:text-white flex items-center justify-center text-xs transition">
        ?
      </button>
      {show && (
        <div className="absolute left-6 top-0 z-20 w-56 bg-zinc-800 border border-zinc-700 rounded-xl p-3 text-xs text-zinc-300 shadow-xl leading-relaxed">
          {text}
        </div>
      )}
    </span>
  );
}

// ── Field definitions ─────────────────────────────────────────────────────────
const FIELDS = [
  { name: "company_name", label: "Company Name", type: "text", placeholder: "Acme Corp Ltd", hint: "", span: 2,
    validate: v => !v.trim() ? "Company name is required" : null },
  { name: "a1",  label: "A1 — Working Capital / Total Assets",        type: "number", placeholder: "0.20", hint: "ratio",
    tooltip: "Measures short-term liquidity. Healthy range: 0.1 – 0.4.",
    validate: v => v === "" ? "Required" : null },
  { name: "a2",  label: "A2 — Equity / Total Assets",                  type: "number", placeholder: "0.55", hint: "ratio",
    tooltip: "Proportion of assets financed by shareholders. Healthy: 0.3 – 0.7.",
    validate: v => v === "" ? "Required" : null },
  { name: "a3",  label: "A3 — Operating Profit / Total Assets",        type: "number", placeholder: "0.15", hint: "ratio",
    tooltip: "Operational efficiency. Positive = profitable. Range: -0.2 to 0.3.",
    validate: v => v === "" ? "Required" : null },
  { name: "a4",  label: "A4 — Current Assets / Short-term Liabilities",type: "number", placeholder: "2.20", hint: "ratio",
    tooltip: "Current ratio. Above 1.0 means company can cover short-term debts. Ideal: 1.5 – 2.5.",
    validate: v => v === "" ? "Required" : v <= 0 ? "Must be greater than 0" : null },
  { name: "a6",  label: "A6 — Net Profit / Total Assets",              type: "number", placeholder: "0.12", hint: "ratio",
    tooltip: "Return on assets. Positive = profitable. Range: -0.1 to 0.2.",
    validate: v => v === "" ? "Required" : null },
  { name: "a7",  label: "A7 — Total Liabilities / Total Assets",       type: "number", placeholder: "0.45", hint: "ratio",
    tooltip: "Leverage ratio. Lower is safer. Above 0.8 = high debt. Range: 0.3 – 0.7.",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
  { name: "a9",  label: "A9 — Cash Flow / Total Liabilities",          type: "number", placeholder: "0.25", hint: "ratio",
    tooltip: "Cash flow adequacy. Needs Cash Flow Statement — enter manually. Healthy: above 0.1.",
    validate: v => v === "" ? "Required" : null },
  { name: "a19", label: "A19 — Retained Earnings / Total Assets",      type: "number", placeholder: "0.30", hint: "ratio",
    tooltip: "Accumulated profitability. Higher = stronger financial history. Range: -0.5 to 0.6.",
    validate: v => v === "" ? "Required" : null },
  { name: "a34", label: "A34 — Short-term Liabilities / Total Liabilities", type: "number", placeholder: "0.35", hint: "ratio",
    tooltip: "Proportion of debt that is short-term. Higher = more near-term pressure. Range: 0 – 1.",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : v > 1 ? "Must be 0–1" : null },
  { name: "a36", label: "A36 — Cash / Total Assets",                   type: "number", placeholder: "0.15", hint: "ratio",
    tooltip: "Cash position. Very high may indicate underinvestment. Typical: 0.03 – 0.15.",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
  { name: "operating_volatility_3y", label: "Operating Volatility (3Y)", type: "number", placeholder: "0.04", hint: "ratio",
    tooltip: "Std deviation of operating profit / avg assets over 3 years. Lower = more stable. Enter manually.",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
];

// Fields that can be auto-extracted
const EXTRACTED_FIELDS = new Set(["a1","a2","a3","a4","a6","a7","a19","a34","a36"]);

const SAMPLE_DATA = {
  company_name: "Nexus Technologies Ltd",
  a1: "0.18", a2: "0.45", a3: "0.09", a4: "1.65", a6: "0.06",
  a7: "0.55", a9: "0.14", a19: "0.28", a34: "0.42", a36: "0.08",
  operating_volatility_3y: "0.04",
};

const DEFAULT = Object.fromEntries(FIELDS.map(f => [f.name, ""]));

// ── PDF Text Extractor (reuses pdf.js from index.html) ────────────────────────
async function extractPDFText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const typedArray = new Uint8Array(e.target.result);
        const pdf = await window.pdfjsLib.getDocument({ data: typedArray }).promise;
        let fullText = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          fullText += content.items.map(item => item.str).join(" ") + "\n";
        }
        resolve(fullText);
      } catch (err) { reject(err); }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

// ── Number parser — handles "1,500,000.00" or "1500000" ──────────────────────
function parseNum(str) {
  if (!str) return null;
  const n = parseFloat(str.replace(/,/g, ""));
  return isNaN(n) ? null : n;
}

// ── Extract a labelled value from text ───────────────────────────────────────
// Looks for "Label $ 1,500,000.00" or "Label 1,500,000"
function extractValue(text, ...labels) {
  for (const label of labels) {
    // Match label followed by optional $ and number
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`${escaped}\\s*\\$?\\s*([\\d,]+(?:\\.\\d{1,2})?)`, 'i');
    const match = text.match(pattern);
    if (match) {
      const val = parseNum(match[1]);
      if (val !== null && val > 0) return val;
    }
  }
  return null;
}

// ── Balance Sheet Parser ──────────────────────────────────────────────────────
function parseBalanceSheet(text) {
  const result = {
    currentAssets:    null,
    fixedAssets:      null,
    totalAssets:      null,
    currentLiab:      null,
    longTermLiab:     null,
    totalLiab:        null,
    retainedEarnings: null,
    totalEquity:      null,
    cash:             null,
  };

  result.totalAssets      = extractValue(text, "Total Assets");
  result.currentAssets    = extractValue(text, "CURRENT ASSETS Total", "Current Assets Total");
  result.currentLiab      = extractValue(text, "CURRENT LIABILITIES Total", "Current Liabilities Total");
  result.longTermLiab     = extractValue(text, "LONG-TERM LIABILITIES Total", "Long-Term Liabilities Total");
  result.totalLiab        = extractValue(text, "Total Liabilities");
  result.totalEquity      = extractValue(text, "Total Owner's Equity", "Total Equity", "Total Shareholders Equity");
  result.retainedEarnings = extractValue(text, "Retained Earnings");
  result.cash             = extractValue(text, "Cash");

  // Fallback: derive currentAssets from "Total $" after CURRENT ASSETS section
  if (!result.currentAssets) {
    const m = text.match(/CURRENT ASSETS[\s\S]*?Total\s+\$\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (m) result.currentAssets = parseNum(m[1]);
  }

  // Fallback: derive currentLiab from "Total $" after CURRENT LIABILITIES section
  if (!result.currentLiab) {
    const m = text.match(/CURRENT LIABILITIES[\s\S]*?Total\s+\$\s*([\d,]+(?:\.\d{1,2})?)/i);
    if (m) result.currentLiab = parseNum(m[1]);
  }

  // Derive totalLiab if missing
  if (!result.totalLiab && result.currentLiab && result.longTermLiab) {
    result.totalLiab = result.currentLiab + result.longTermLiab;
  }

  return result;
}

// ── Income Statement Parser ───────────────────────────────────────────────────
function parseIncomeStatement(text) {
  return {
    operatingIncome: extractValue(text, "Total Operating Income"),
    netProfit:       extractValue(text, "Total Net Profit/Loss", "Total Net Profit", "Net Profit"),
  };
}

// ── Ratio Calculator ──────────────────────────────────────────────────────────
function calculateRatios(bs, is_) {
  const ratios = {};
  const warnings = [];

  const ta  = bs.totalAssets;
  const ca  = bs.currentAssets;
  const cl  = bs.currentLiab;
  const tl  = bs.totalLiab;
  const eq  = bs.totalEquity;
  const re  = bs.retainedEarnings;
  const csh = bs.cash;
  const op  = is_.operatingIncome;
  const np  = is_.netProfit;

  if (!ta) { warnings.push("Total Assets not found — cannot calculate ratios."); return { ratios, warnings }; }

  if (ca && cl)  { ratios.a1 = +((ca - cl) / ta).toFixed(4); }
  else           { warnings.push("A1: Missing Current Assets or Current Liabilities."); }

  if (eq)        { ratios.a2 = +(eq / ta).toFixed(4); }
  else           { warnings.push("A2: Total Equity not found."); }

  if (op !== null) { ratios.a3 = +(op / ta).toFixed(4); }
  else           { warnings.push("A3: Operating Income not found — upload Income Statement."); }

  if (ca && cl && cl > 0) { ratios.a4 = +(ca / cl).toFixed(4); }
  else           { warnings.push("A4: Cannot calculate current ratio."); }

  if (np !== null) { ratios.a6 = +(np / ta).toFixed(4); }
  else           { warnings.push("A6: Net Profit not found — upload Income Statement."); }

  if (tl)        { ratios.a7 = +(tl / ta).toFixed(4); }
  else           { warnings.push("A7: Total Liabilities not found."); }

  if (re)        { ratios.a19 = +(re / ta).toFixed(4); }
  else           { warnings.push("A19: Retained Earnings not found."); }

  if (cl && tl && tl > 0) { ratios.a34 = +(cl / tl).toFixed(4); }
  else           { warnings.push("A34: Cannot calculate short-term liabilities ratio."); }

  if (csh)       { ratios.a36 = +(csh / ta).toFixed(4); }
  else           { warnings.push("A36: Cash not found."); }

  return { ratios, warnings };
}

// ── Single Upload Panel ───────────────────────────────────────────────────────
function UploadPanel({ title, subtitle, icon, onExtracted, status, setStatus, extracted, fileName, setFileName, reset }) {
  const fileRef = useRef();

  const processFile = useCallback(async (file) => {
    if (!file || file.type !== "application/pdf") { setStatus("error"); return; }
    setFileName(file.name);
    setStatus("loading");
    try {
      if (!window.pdfjsLib) throw new Error("pdf.js not loaded");
      const text = await extractPDFText(file);
      onExtracted(text);
    } catch (err) {
      console.error(err);
      setStatus("error");
    }
  }, [onExtracted, setStatus, setFileName]);

  const onDrop = (e) => { e.preventDefault(); processFile(e.dataTransfer.files?.[0]); };
  const onDragOver = (e) => e.preventDefault();

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-lg">{icon}</span>
        <div>
          <p className="text-white text-sm font-semibold">{title}</p>
          <p className="text-zinc-500 text-xs">{subtitle}</p>
        </div>
        {status === "success" && <span className="ml-auto text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 px-2 py-0.5 rounded-full">✓ Extracted</span>}
        {status === "partial" && <span className="ml-auto text-xs bg-amber-500/15 text-amber-400 border border-amber-500/25 px-2 py-0.5 rounded-full">⚠ Partial</span>}
        {status === "error"   && <span className="ml-auto text-xs bg-red-500/15 text-red-400 border border-red-500/25 px-2 py-0.5 rounded-full">✗ Failed</span>}
      </div>

      {status === "idle" && (
        <div onDrop={onDrop} onDragOver={onDragOver} onClick={() => fileRef.current.click()}
          className="border-2 border-dashed border-zinc-700 hover:border-emerald-500/30 rounded-xl p-4
                     flex items-center gap-3 cursor-pointer transition group mt-3">
          <div className="w-8 h-8 rounded-full bg-zinc-800 group-hover:bg-emerald-500/10 flex items-center justify-center transition shrink-0">
            <svg className="w-4 h-4 text-zinc-500 group-hover:text-emerald-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div>
            <p className="text-zinc-400 text-xs group-hover:text-white transition">Drop PDF or click to browse</p>
          </div>
          <input ref={fileRef} type="file" accept="application/pdf" onChange={e => processFile(e.target.files?.[0])} className="hidden" />
        </div>
      )}

      {status === "loading" && (
        <div className="flex items-center gap-3 mt-3 p-3 border border-zinc-700 rounded-xl">
          <svg className="animate-spin w-4 h-4 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <p className="text-zinc-400 text-xs">Reading {fileName}…</p>
        </div>
      )}

      {(status === "success" || status === "partial") && (
        <div className={`mt-3 rounded-xl border p-3 ${status === "success" ? "border-emerald-500/25 bg-emerald-500/5" : "border-amber-500/25 bg-amber-500/5"}`}>
          <div className="flex items-center justify-between">
            <p className="text-xs text-zinc-400 truncate">{fileName}</p>
            <button onClick={reset} className="text-xs text-zinc-500 hover:text-white transition ml-2 shrink-0">✕</button>
          </div>
          {extracted && (
            <div className="mt-2 grid grid-cols-2 gap-1">
              {Object.entries(extracted).filter(([,v]) => v !== null).map(([k, v]) => (
                <div key={k} className="text-xs flex justify-between gap-1">
                  <span className="text-zinc-500 truncate">{k}</span>
                  <span className="text-white font-mono">{typeof v === 'number' && v > 100 ? `$${(v/1000000).toFixed(2)}M` : v?.toLocaleString?.() ?? v}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {status === "error" && (
        <div className="mt-3 rounded-xl border border-red-500/25 bg-red-500/5 p-3 flex items-center justify-between">
          <p className="text-xs text-zinc-400">Could not read PDF. Try again.</p>
          <button onClick={reset} className="text-xs text-zinc-500 hover:text-white transition">Retry</button>
        </div>
      )}
    </div>
  );
}

// ── Submission Confirmation ───────────────────────────────────────────────────
function SubmissionConfirmation({ result, onNew }) {
  const statusStyles = {
    AUTO_APPROVE:  { bg: "bg-emerald-500/10", border: "border-emerald-500/30", text: "text-emerald-400", icon: "✓", label: "Approved",      aiLabel: "AUTO APPROVED" },
    AUTO_REJECT:   { bg: "bg-red-500/10",     border: "border-red-500/30",     text: "text-red-400",     icon: "✗", label: "Rejected",      aiLabel: "AUTO REJECTED" },
    MANUAL_REVIEW: { bg: "bg-amber-500/10",   border: "border-amber-500/30",   text: "text-amber-400",   icon: "⏳", label: "Under Review", aiLabel: "MANUAL REVIEW" },
  };
  const s = statusStyles[result.decision] || statusStyles.MANUAL_REVIEW;
  return (
    <div className={`rounded-2xl border p-6 ${s.bg} ${s.border}`}>
      <div className="text-center mb-6">
        <div className={`w-16 h-16 rounded-full ${s.bg} border ${s.border} flex items-center justify-center mx-auto mb-4 text-3xl`}>{s.icon}</div>
        <h3 className="text-white font-bold text-xl mb-1">Application Submitted</h3>
        <p className="text-zinc-400 text-sm">The corporate assessment has been completed.</p>
      </div>
      <div className="space-y-3 mb-6">
        <div className="bg-slate-50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-zinc-400 text-sm">Company</span>
          <span className="text-white font-medium text-sm">{result.name}</span>
        </div>
        <div className="bg-slate-50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-zinc-400 text-sm">Application ID</span>
          <span className="text-white font-mono text-sm">{result.id}</span>
        </div>
        <div className="bg-slate-50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-zinc-400 text-sm">AI Decision</span>
          <span className={`text-xs font-bold tracking-widest px-2.5 py-1 rounded-full ${s.bg} border ${s.border} ${s.text}`}>{s.aiLabel}</span>
        </div>
        <div className="bg-slate-50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-zinc-400 text-sm">Final Status</span>
          <span className={`text-sm font-semibold ${s.text}`}>{s.label}</span>
        </div>
      </div>
      <div className={`rounded-xl border p-3 mb-4 text-xs text-center ${s.bg} ${s.border} ${s.text}`}>
        {result.decision === "MANUAL_REVIEW" ? "Under review by a Loan Officer."
          : result.decision === "AUTO_APPROVE" ? "Approved. A Loan Officer will confirm."
          : "Rejected. A Loan Officer may review."}
      </div>
      <button onClick={onNew} className="w-full border border-zinc-700 hover:border-zinc-500 text-zinc-400 hover:text-white py-2.5 rounded-xl text-sm transition">
        ← New Assessment
      </button>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function CorporatePage() {
  const navigate = useNavigate();
  const { setAppContext } = useVoiceContext();

  const [form,        setForm]        = useState(DEFAULT);
  const [touched,     setTouched]     = useState({});
  const [result,      setResult]      = useState(null);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [extractedSet, setExtractedSet] = useState(new Set());
  const [calcWarnings, setCalcWarnings] = useState([]);

  // Share live form data with Voice Assistant so it can review real entered values
  useEffect(() => {
    setAppContext({ ...form, _page: "corporate_loan_form" });
    return () => setAppContext(null);
  }, [form]);

  // Balance Sheet upload state
  const [bsStatus,   setBsStatus]   = useState("idle");
  const [bsFileName, setBsFileName] = useState("");
  const [bsData,     setBsData]     = useState(null);

  // Income Statement upload state
  const [isStatus,   setIsStatus]   = useState("idle");
  const [isFileName, setIsFileName] = useState("");
  const [isData,     setIsData]     = useState(null);

  // Called whenever either PDF changes — recalculate ratios
  const recalculate = useCallback((bsParsed, isParsed) => {
    if (!bsParsed) return;
    const { ratios, warnings } = calculateRatios(bsParsed, isParsed || { operatingIncome: null, netProfit: null });
    const newExtracted = new Set(Object.keys(ratios).filter(k => EXTRACTED_FIELDS.has(k)));
    const updates = {};
    for (const [k, v] of Object.entries(ratios)) {
      updates[k] = String(v);
    }
    setForm(prev => ({ ...prev, ...updates }));
    setExtractedSet(newExtracted);
    setCalcWarnings(warnings);
    if (Object.keys(updates).length > 0) {
      setTouched(prev => ({ ...prev, ...Object.fromEntries(Object.keys(updates).map(k => [k, true])) }));
    }

    // Set status
    const extracted = Object.keys(ratios).length;
    if (extracted >= 7) setBsStatus("success");
    else if (extracted > 0) setBsStatus("partial");
  }, []);

  const handleBalanceSheet = useCallback((text) => {
    const parsed = parseBalanceSheet(text);
    setBsData(parsed);
    recalculate(parsed, isData);
  }, [isData, recalculate]);

  const handleIncomeStatement = useCallback((text) => {
    const parsed = parseIncomeStatement(text);
    setIsData(parsed);
    setIsStatus(parsed.operatingIncome || parsed.netProfit ? "success" : "error");
    recalculate(bsData, parsed);
  }, [bsData, recalculate]);

  const resetBS = () => { setBsStatus("idle"); setBsFileName(""); setBsData(null);
    setForm(prev => { const n={...prev}; ["a1","a2","a4","a7","a19","a34","a36"].forEach(k=>n[k]=""); return n; });
    setExtractedSet(new Set()); };

  const resetIS = () => { setIsStatus("idle"); setIsFileName(""); setIsData(null);
    setForm(prev => { const n={...prev}; ["a3","a6"].forEach(k=>n[k]=""); return n; });
    setExtractedSet(prev => { const n=new Set(prev); ["a3","a6"].forEach(k=>n.delete(k)); return n; }); };

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const blur   = (e) => setTouched({ ...touched, [e.target.name]: true });
  const getError = (field) => (!touched[field.name] ? null : field.validate?.(form[field.name]) ?? null);
  const loadSample = () => { setForm(SAMPLE_DATA); setTouched({}); setExtractedSet(new Set()); };

  const submit = (e) => {
    e.preventDefault();
    setTouched(Object.fromEntries(FIELDS.map(f => [f.name, true])));
    if (FIELDS.some(f => f.validate && f.validate(form[f.name]))) return;
    setConfirmOpen(true);
  };

  const doSubmit = async () => {
    setConfirmOpen(false); setError(""); setLoading(true);
    try {
      const payload = {
        company_name: form.company_name,
        a1: parseFloat(form.a1), a2: parseFloat(form.a2), a3: parseFloat(form.a3),
        a4: parseFloat(form.a4), a6: parseFloat(form.a6), a7: parseFloat(form.a7),
        a9: parseFloat(form.a9), a19: parseFloat(form.a19), a34: parseFloat(form.a34),
        a36: parseFloat(form.a36),
        operating_volatility_3y: parseFloat(form.operating_volatility_3y),
      };
      const { data } = await predictCorporate(payload);
      setResult(data);
      // Push prediction result into voice context so AI knows the outcome
      setAppContext({
        _page: "corporate_loan_result",
        company_name:           data.name || form.company_name,
        application_id:         data.id,
        decision:               data.decision,
        probability_of_default: data.probability_of_default,
        credit_score:           data.credit_score,
        a1: form.a1, a2: form.a2, a3: form.a3, a4: form.a4,
        a6: form.a6, a7: form.a7, a9: form.a9, a19: form.a19,
        a34: form.a34, a36: form.a36,
      });
    } catch (err) {
      setError(err.response?.data?.detail || "Submission failed. Please try again.");
    } finally { setLoading(false); }
  };

  const extractedCount = extractedSet.size;

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar title="Corporate Loan Assessment" accent="violet" />

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">Corporate Credit Risk Assessment</h1>
            <p className="text-zinc-400 text-sm">Upload financial statements to auto-calculate ratios, or enter manually.</p>
          </div>
          <button onClick={loadSample}
            className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 hover:text-white border border-zinc-700 hover:border-zinc-500 px-3 py-2 rounded-lg transition">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Load Sample Data
          </button>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">

            {/* ── Upload Section ── */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-6 h-6 bg-emerald-500/20 rounded-md flex items-center justify-center text-emerald-400 text-xs font-bold">📊</span>
                <h2 className="text-white font-semibold text-sm">Financial Statement Auto-Fill</h2>
                <span className="ml-auto text-xs text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">Optional</span>
              </div>
              <p className="text-zinc-500 text-xs mb-4 ml-8">
                Upload Protoolio Balance Sheet + Income Statement PDFs. Ratios are calculated automatically.
                <span className="text-emerald-400 ml-1">A9 and Operating Volatility always require manual entry.</span>
              </p>

              <div className="grid sm:grid-cols-2 gap-4">
                <UploadPanel
                  title="Balance Sheet"
                  subtitle="Calculates A1 A2 A4 A7 A19 A34 A36"
                  icon="🏦"
                  status={bsStatus} setStatus={setBsStatus}
                  fileName={bsFileName} setFileName={setBsFileName}
                  extracted={bsData}
                  onExtracted={handleBalanceSheet}
                  reset={resetBS}
                />
                <UploadPanel
                  title="Income Statement"
                  subtitle="Calculates A3 A6"
                  icon="📈"
                  status={isStatus} setStatus={setIsStatus}
                  fileName={isFileName} setFileName={setIsFileName}
                  extracted={isData}
                  onExtracted={handleIncomeStatement}
                  reset={resetIS}
                />
              </div>

              {/* Warnings */}
              {calcWarnings.length > 0 && (
                <div className="mt-4 space-y-1.5">
                  {calcWarnings.map((w, i) => (
                    <div key={i} className="flex gap-2 text-xs text-amber-300 bg-amber-500/5 border border-amber-500/20 rounded-lg p-2">
                      <span className="shrink-0">⚠</span><span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {extractedCount > 0 && (
                <p className="text-xs text-emerald-400 mt-3">
                  ✓ {extractedCount} ratio{extractedCount > 1 ? "s" : ""} calculated from financial statements. Review highlighted fields below.
                </p>
              )}
            </div>

            {/* ── Form ── */}
            <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-white font-semibold mb-1 flex items-center gap-2">
                <span className="w-6 h-6 bg-emerald-500/20 rounded-md flex items-center justify-center text-emerald-400 text-xs font-bold">C</span>
                Financial Ratios
              </h2>
              <p className="text-zinc-500 text-xs mb-5">
                {extractedCount > 0
                  ? <><span className="text-emerald-400">{extractedCount} ratio{extractedCount > 1 ? "s" : ""} auto-calculated</span> from uploaded statements. Complete remaining fields.</>
                  : "Enter ratios manually or upload financial statements above to auto-fill."}
              </p>

              {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg p-3 mb-4">{error}</div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                {FIELDS.map(f => {
                  const fieldError  = getError(f);
                  const isExtracted = extractedSet.has(f.name);
                  const isManual    = (f.name === "a9" || f.name === "operating_volatility_3y");
                  return (
                    <div key={f.name} className={f.span === 2 ? "sm:col-span-2" : ""}>
                      <label className="block text-sm mb-1.5 flex items-center gap-2">
                        <span className={isExtracted ? "text-emerald-300" : "text-zinc-400"}>
                          {f.label}
                          {f.hint && <span className="text-zinc-600 ml-1">({f.hint})</span>}
                        </span>
                        {f.tooltip && <Tooltip text={f.tooltip} />}
                        {isExtracted && (
                          <span className="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 px-1.5 py-0.5 rounded-full font-medium">
                            Auto-calculated
                          </span>
                        )}
                        {isManual && (
                          <span className="text-xs bg-zinc-700/50 text-zinc-500 border border-zinc-600/25 px-1.5 py-0.5 rounded-full">
                            Manual
                          </span>
                        )}
                      </label>
                      <input
                        name={f.name} type={f.type} value={form[f.name]}
                        onChange={handle} onBlur={blur}
                        placeholder={f.placeholder}
                        step={f.type === "number" ? "any" : undefined}
                        className={`w-full bg-zinc-800 border text-white rounded-lg px-4 py-2.5 text-sm
                                   focus:outline-none focus:ring-1 transition placeholder:text-slate-300
                                   ${fieldError
                                     ? "border-red-500 focus:border-red-500 focus:ring-red-500"
                                     : isExtracted
                                     ? "border-emerald-500/40 focus:border-emerald-500 focus:ring-emerald-500 bg-emerald-500/5"
                                     : "border-zinc-700 focus:border-emerald-500 focus:ring-emerald-500"
                                   }`}
                      />
                      {fieldError && <p className="text-red-400 text-xs mt-1">{fieldError}</p>}
                    </div>
                  );
                })}
              </div>

              <button type="submit" disabled={loading}
                className="w-full mt-6 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-600 text-white font-semibold py-3 rounded-xl text-sm transition flex items-center justify-center gap-2">
                {loading ? (
                  <>
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                    </svg>
                    Running AI Model…
                  </>
                ) : "Submit Assessment →"}
              </button>
            </form>
          </div>

          {/* Right panel */}
          <div className="lg:col-span-1">
            {confirmOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
                   onClick={e => { if (e.target === e.currentTarget) setConfirmOpen(false); }}>
                <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-2xl p-6">
                  <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-center mx-auto mb-4">
                    <svg className="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h3 className="text-white font-bold text-lg text-center mb-1">Confirm Submission</h3>
                  <p className="text-zinc-400 text-sm text-center mb-5">
                    Submit corporate assessment for <span className="text-white font-medium">{form.company_name}</span>?
                  </p>
                  <div className="bg-zinc-900 rounded-xl p-3 mb-5 space-y-1.5 text-xs">
                    <div className="flex justify-between"><span className="text-zinc-500">A1 Working Capital</span><span className="text-white">{form.a1}</span></div>
                    <div className="flex justify-between"><span className="text-zinc-500">A4 Current Ratio</span><span className="text-white">{form.a4}</span></div>
                    <div className="flex justify-between"><span className="text-zinc-500">A7 Leverage</span><span className="text-white">{form.a7}</span></div>
                    <div className="flex justify-between"><span className="text-zinc-500">A2 Equity Ratio</span><span className="text-white">{form.a2}</span></div>
                    {extractedCount > 0 && (
                      <div className="flex justify-between pt-1 border-t border-zinc-700">
                        <span className="text-zinc-500">Source</span>
                        <span className="text-emerald-400">{extractedCount} ratios from statements</span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-3">
                    <button onClick={() => setConfirmOpen(false)}
                      className="flex-1 py-2.5 rounded-xl border border-zinc-700 text-zinc-400 hover:text-white hover:border-zinc-500 text-sm transition">
                      Go Back
                    </button>
                    <button onClick={doSubmit}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition">
                      Confirm & Submit
                    </button>
                  </div>
                </div>
              </div>
            )}

            {result ? (
              <SubmissionConfirmation key={result.id} result={result}
                onNew={() => { setResult(null); setForm(DEFAULT); setTouched({}); setExtractedSet(new Set()); }} />
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-white font-semibold text-sm">How Ratios Are Calculated</h3>
                <div className="space-y-2 text-xs text-zinc-400">
                  {[
                    ["A1", "( CA − CL ) / Total Assets",      "Balance Sheet"],
                    ["A2", "Total Equity / Total Assets",      "Balance Sheet"],
                    ["A3", "Operating Income / Total Assets",  "Income Statement"],
                    ["A4", "Current Assets / Current Liab.",   "Balance Sheet"],
                    ["A6", "Net Profit / Total Assets",        "Income Statement"],
                    ["A7", "Total Liabilities / Total Assets", "Balance Sheet"],
                    ["A19","Retained Earnings / Total Assets", "Balance Sheet"],
                    ["A34","Current Liab. / Total Liab.",      "Balance Sheet"],
                    ["A36","Cash / Total Assets",              "Balance Sheet"],
                    ["A9", "Cash Flow / Total Liab.",          "Manual entry"],
                  ].map(([ratio, formula, source]) => (
                    <div key={ratio} className="bg-zinc-900 rounded-lg px-3 py-2">
                      <div className="flex justify-between mb-0.5">
                        <span className="text-emerald-400 font-mono font-semibold">{ratio}</span>
                        <span className={`text-xs ${source === "Manual entry" ? "text-zinc-500" : "text-zinc-500"}`}>{source}</span>
                      </div>
                      <p className="text-zinc-500 font-mono text-xs">{formula}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}