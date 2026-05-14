import React, { useState, useRef, useCallback, useEffect } from "react";
import NavBar from "../../components/NavBar";
import { predictIndividual } from "../../services/api";
import { useVoiceContext } from "../../context/VoiceContext";

// ── PDF.js (loaded from CDN via script tag — add to index.html if not present)
// <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
// <script>pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';</script>

// ── Field definitions ─────────────────────────────────────────────────────────
const FIELDS = [
  { name: "applicant_name", label: "Applicant Full Name",   type: "text",   placeholder: "John Doe",   hint: "",       span: 2,
    validate: v => !v.trim() ? "Full name is required" : null },
  { name: "age",            label: "Age",                   type: "number", placeholder: "35",         hint: "years",
    validate: v => !v ? "Required" : v < 18 ? "Must be 18 or older" : v > 100 ? "Must be under 100" : null },
  { name: "annual_income",  label: "Annual Income",         type: "number", placeholder: "65000",      hint: "USD",
    validate: v => !v ? "Required" : v <= 0 ? "Must be greater than 0" : null },
  { name: "loan_amount",    label: "Loan Amount",           type: "number", placeholder: "20000",      hint: "USD",
    validate: v => !v ? "Required" : v <= 0 ? "Must be greater than 0" : null },
  { name: "term",           label: "Loan Term",             type: "number", placeholder: "36",         hint: "months",
    validate: v => !v ? "Required" : v <= 0 ? "Must be greater than 0" : null },
  { name: "emp_length",     label: "Employment Length",     type: "number", placeholder: "5",          hint: "years",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
  { name: "dti",            label: "Debt-to-Income Ratio",  type: "number", placeholder: "15.5",       hint: "%",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : v > 100 ? "Cannot exceed 100%" : null },
  { name: "revol_util",     label: "Revolving Utilization", type: "number", placeholder: "45.2",       hint: "%",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : v > 100 ? "Cannot exceed 100%" : null },
  { name: "delinq_2yrs",    label: "Delinquencies (2 yrs)", type: "number", placeholder: "0",          hint: "count",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
  { name: "open_acc",       label: "Open Accounts",         type: "number", placeholder: "8",          hint: "count",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
  { name: "pub_rec",        label: "Public Records",        type: "number", placeholder: "0",          hint: "count",
    validate: v => v === "" ? "Required" : v < 0 ? "Cannot be negative" : null },
];

// Fields auto-filled by payslip — shown as read-only with badge when extracted
const EXTRACTED_FIELDS = new Set(["applicant_name", "annual_income", "emp_length"]);

const DEFAULT = Object.fromEntries(FIELDS.map(f => [f.name, ""]));

// ── Income range guard (model trained on $30k–$150k) ─────────────────────────
const INCOME_MIN = 30000;
const INCOME_MAX = 150000;

// ── PDF Text Extraction ───────────────────────────────────────────────────────
async function extractTextFromPDF(file) {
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
          const pageText = content.items.map(item => item.str).join(" ");
          fullText += pageText + "\n";
        }
        resolve(fullText);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

// ── Payslip Parser ────────────────────────────────────────────────────────────
function parsePayslip(text) {
  const result = { applicant_name: null, annual_income: null, emp_length: null, warnings: [] };

  // ── Name extraction ──
  const namePatterns = [
    /employee\s+name\s*[:\-]\s*([A-Za-z][A-Za-z\s'\-\.]{2,50})/i,
    /\bname\s*[:\-]\s*([A-Za-z][A-Za-z\s'\-\.]{2,50})/i,
    /employee\s*[:\-]\s*([A-Za-z][A-Za-z\s'\-\.]{2,50})/i,
    /staff\s+name\s*[:\-]\s*([A-Za-z][A-Za-z\s'\-\.]{2,50})/i,
  ];
  for (const pattern of namePatterns) {
    const match = text.match(pattern);
    if (match) {
      const name = match[1].trim().replace(/\s{2,}/g, " ").split(/\b(department|designation|id|emp|date)\b/i)[0].trim();
      if (name.split(" ").length >= 2) {
        result.applicant_name = name;
        break;
      }
    }
  }

  // ── Monthly salary extraction ──
  const CCY = /[$₹€£]?\s*/;
  const AMT = /([\d,]+(?:\.\d{1,2})?)/;
  const SEP = /\s*[:\-]?\s*/;

  const salaryPatterns = [
    new RegExp(`gross\\s+pay${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`gross\\s+earnings${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`gross\\s+salary${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`total\\s+earnings${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`basic\\s+salary${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`basic\\s+pay${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`monthly\\s+salary${SEP.source}${CCY.source}${AMT.source}`, "i"),
    new RegExp(`net\\s+pay${SEP.source}${CCY.source}${AMT.source}`, "i"),
  ];
  for (const pattern of salaryPatterns) {
    const match = text.match(pattern);
    if (match) {
      const monthly = parseFloat(match[1].replace(/,/g, ""));
      if (monthly > 0) {
        result.annual_income = Math.round(monthly * 12);
        break;
      }
    }
  }

  // ── Joining date extraction → emp_length ──
  const joiningPatterns = [
    /(?:date\s+of\s+joining|joining\s+date|join\s+date|joined\s+on|start\s+date|commencement\s+date)\s*[:\-]\s*(\d{1,2}[\s\/\-](?:\w+|\d{1,2})[\s\/\-]\d{2,4})/i,
    /(?:date\s+of\s+joining|joining\s+date|join\s+date|joined\s+on|start\s+date)\s*[:\-]\s*(\d{4}[\-\/]\d{1,2}[\-\/]\d{1,2})/i,
  ];
  for (const pattern of joiningPatterns) {
    const match = text.match(pattern);
    if (match) {
      const dateStr = match[1].trim();
      const parsed = new Date(dateStr);
      if (!isNaN(parsed.getTime())) {
        const today = new Date();
        const yearsFloat = (today - parsed) / (1000 * 60 * 60 * 24 * 365.25);
        result.emp_length = Math.floor(yearsFloat);
        break;
      }
    }
  }

  // ── Income range warnings ──
  if (result.annual_income !== null) {
    if (result.annual_income < INCOME_MIN) {
      result.warnings.push(`Extracted income ($${result.annual_income.toLocaleString()}) is below the model's trained range ($${INCOME_MIN.toLocaleString()}–$${INCOME_MAX.toLocaleString()}). Prediction reliability may be reduced.`);
    } else if (result.annual_income > INCOME_MAX) {
      result.warnings.push(`Extracted income ($${result.annual_income.toLocaleString()}) exceeds the model's trained range ($${INCOME_MIN.toLocaleString()}–$${INCOME_MAX.toLocaleString()}). Prediction reliability may be reduced.`);
    }
  }

  return result;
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
        <p className="text-zinc-400 text-sm">The assessment has been completed successfully.</p>
      </div>
      <div className="space-y-3 mb-6">
        <div className="bg-slate-50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-zinc-400 text-sm">Applicant</span>
          <span className="text-white font-medium text-sm">{result.name}</span>
        </div>
        <div className="bg-slate-50 rounded-xl p-4 flex justify-between items-center">
          <span className="text-zinc-400 text-sm">Application ID</span>
          <span className="text-white font-mono text-sm">#{result.id}</span>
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
        {result.decision === "MANUAL_REVIEW"
          ? "This application is under review by a Loan Officer."
          : result.decision === "AUTO_APPROVE"
          ? "This application has been approved. A Loan Officer may review this decision."
          : "This application has been rejected. A Loan Officer may review this decision."}
      </div>
      <button onClick={onNew} className="w-full border border-zinc-700 hover:border-zinc-500 text-zinc-400 hover:text-white py-2.5 rounded-xl text-sm transition">
        ← New Assessment
      </button>
    </div>
  );
}

// ── Payslip Upload Panel ──────────────────────────────────────────────────────
function PayslipUploader({ onExtracted, extractedFields }) {
  const [status, setStatus]     = useState("idle");
  const [fileName, setFileName] = useState("");
  const [warnings, setWarnings] = useState([]);
  const [extracted, setExtracted] = useState(null);
  const fileRef = useRef();

  const processFile = useCallback(async (file) => {
    if (!file || file.type !== "application/pdf") {
      setStatus("error");
      return;
    }
    setFileName(file.name);
    setStatus("loading");
    setWarnings([]);

    try {
      if (!window.pdfjsLib) {
        throw new Error("PDF.js not loaded. Please add the pdf.js script to index.html.");
      }
      const text = await extractTextFromPDF(file);
      const parsed = parsePayslip(text);

      const filled = Object.entries(parsed).filter(([k, v]) => k !== "warnings" && v !== null);
      setExtracted(parsed);
      setWarnings(parsed.warnings || []);

      if (filled.length === 0) {
        setStatus("error");
      } else {
        setStatus("success"); // ← removed "partial"; any successful extract is now "success"
      }

      onExtracted(parsed);
    } catch (err) {
      console.error("PDF extraction error:", err);
      setStatus("error");
    }
  }, [onExtracted]);

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const onDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const onDragOver = (e) => e.preventDefault();

  const reset = () => {
    setStatus("idle");
    setFileName("");
    setWarnings([]);
    setExtracted(null);
    fileRef.current.value = "";
    onExtracted({ applicant_name: null, annual_income: null, emp_length: null, warnings: [] });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm mb-6">
      <div className="flex items-center gap-2 mb-4">
        <span className="w-6 h-6 bg-emerald-500/20 rounded-md flex items-center justify-center text-emerald-400 text-xs font-bold">📄</span>
        <h2 className="text-white font-semibold text-sm">Payslip Auto-Fill</h2>
        <span className="ml-auto text-xs text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded-full">Optional</span>
      </div>
      <p className="text-zinc-500 text-xs mb-4">
        Upload a PDF payslip to auto-fill <span className="text-emerald-400">applicant name</span>, <span className="text-emerald-400">annual income</span>, and <span className="text-emerald-400">employment length</span>. All processing happens in your browser — the file is never uploaded.
      </p>

      {status === "idle" && (
        <div
          onDrop={onDrop}
          onDragOver={onDragOver}
          onClick={() => fileRef.current.click()}
          className="border-2 border-dashed border-zinc-700 hover:border-emerald-500/30 rounded-xl p-6
                     flex flex-col items-center gap-3 cursor-pointer transition group"
        >
          <div className="w-10 h-10 rounded-full bg-zinc-800 group-hover:bg-emerald-500/10 flex items-center justify-center transition">
            <svg className="w-5 h-5 text-zinc-500 group-hover:text-emerald-400 transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div className="text-center">
            <p className="text-zinc-400 text-sm group-hover:text-white transition">Drop payslip PDF here</p>
            <p className="text-zinc-600 text-xs mt-0.5">or click to browse</p>
          </div>
          <input ref={fileRef} type="file" accept="application/pdf" onChange={onFileChange} className="hidden" />
        </div>
      )}

      {status === "loading" && (
        <div className="border border-zinc-700 rounded-xl p-5 flex items-center gap-4">
          <svg className="animate-spin w-5 h-5 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
          <div>
            <p className="text-white text-sm font-medium">Reading payslip…</p>
            <p className="text-zinc-500 text-xs">{fileName}</p>
          </div>
        </div>
      )}

      {status === "success" && extracted && (  /* ← was: status === "success" || status === "partial" */
        <div className="space-y-3">
          <div className={`border rounded-xl p-4 border-emerald-500/30 bg-emerald-500/5`}>
            <div className="flex items-center justify-between mb-3">
              <span className={`text-sm font-medium text-emerald-400`}>
                ✓ Extraction complete
              </span>
              <button onClick={reset} className="text-xs text-zinc-500 hover:text-white transition">✕ Remove</button>
            </div>
            <div className="space-y-1.5">
              {[
                { key: "applicant_name", label: "Name",              format: v => v },
                { key: "annual_income",  label: "Annual Income",     format: v => `$${v.toLocaleString()}` },
                { key: "emp_length",     label: "Employment Length", format: v => `${v} year${v !== 1 ? "s" : ""}` },
              ]
                .filter(({ key }) => extracted[key] !== null) /* ← only show found fields */
                .map(({ key, label, format }) => (
                  <div key={key} className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">{label}</span>
                    <span className="text-white font-medium">{format(extracted[key])}</span>
                  </div>
                ))}
            </div>
          </div>

          {warnings.map((w, i) => (
            <div key={i} className="border border-amber-500/30 bg-amber-500/5 rounded-xl p-3 flex gap-2">
              <span className="text-amber-400 text-xs shrink-0 mt-0.5">⚠</span>
              <p className="text-amber-300 text-xs">{w}</p>
            </div>
          ))}

          <p className="text-zinc-600 text-xs">Auto-filled fields are highlighted in the form below. Review before submitting.</p>
        </div>
      )}

      {status === "error" && (
        <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-red-400 text-sm">✗ Could not extract data</span>
            <button onClick={reset} className="ml-auto text-xs text-zinc-500 hover:text-white transition">Try again</button>
          </div>
          <p className="text-zinc-500 text-xs">
            The payslip format may not be supported. Please fill in the fields manually, or try a different document.
          </p>
        </div>
      )}
    </div>
  );
}


// ── Main Page ─────────────────────────────────────────────────────────────────
export default function IndividualPage() {
  // ── removed: useNavigate (no longer needed after fix) ──
  const { setAppContext } = useVoiceContext();

  const [form,         setForm]         = useState(DEFAULT);
  const [touched,      setTouched]      = useState({});
  const [result,       setResult]       = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState("");
  const [confirmOpen,  setConfirmOpen]  = useState(false);
  const [extractedSet, setExtractedSet] = useState(new Set());

  // Share live form data with Voice Assistant so it can review real entered values
  useEffect(() => {
    setAppContext({ ...form, _page: "individual_loan_form" });
    return () => setAppContext(null);
  }, [form]);

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const blur   = (e) => setTouched({ ...touched, [e.target.name]: true });
  const getError = (field) => (!touched[field.name] ? null : field.validate?.(form[field.name]) ?? null);

  const handleExtracted = useCallback((parsed) => {
    const newExtracted = new Set();
    const updates = {};

    if (parsed.applicant_name)        { updates.applicant_name = parsed.applicant_name;           newExtracted.add("applicant_name"); }
    if (parsed.annual_income !== null) { updates.annual_income  = String(parsed.annual_income);   newExtracted.add("annual_income"); }
    if (parsed.emp_length    !== null) { updates.emp_length     = String(parsed.emp_length);       newExtracted.add("emp_length"); }

    setForm(prev => ({ ...prev, ...updates }));
    setExtractedSet(newExtracted);

    if (Object.keys(updates).length > 0) {
      setTouched(prev => ({ ...prev, ...Object.fromEntries(Object.keys(updates).map(k => [k, true])) }));
    }
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const allTouched = Object.fromEntries(FIELDS.map(f => [f.name, true]));
    setTouched(allTouched);
    const hasErrors = FIELDS.some(f => f.validate && f.validate(form[f.name]));
    if (hasErrors) return;
    setConfirmOpen(true);
  };

  // ── FIX: capture response and show result card instead of navigating away ──
  const doSubmit = async () => {
    setConfirmOpen(false);
    setError("");
    setLoading(true);
    try {
      const payload = {
        ...form,
        age:           parseInt(form.age),
        annual_income: parseFloat(form.annual_income),
        loan_amount:   parseFloat(form.loan_amount),
        term:          parseInt(form.term),
        emp_length:    parseFloat(form.emp_length),
        dti:           parseFloat(form.dti),
        revol_util:    parseFloat(form.revol_util),
        delinq_2yrs:   parseInt(form.delinq_2yrs),
        open_acc:      parseInt(form.open_acc),
        pub_rec:       parseInt(form.pub_rec),
      };
      const { data } = await predictIndividual(payload);  // ← capture response
      setResult(data);                                     // ← show SubmissionConfirmation
      // Push prediction result into voice context so AI knows the outcome
      setAppContext({
        _page: "individual_loan_result",
        applicant_name:       data.name || form.applicant_name,
        application_id:       data.id,
        decision:             data.decision,
        probability_of_default: data.probability_of_default,
        credit_score:         data.credit_score,
        loan_amount:          form.loan_amount,
        annual_income:        form.annual_income,
        dti:                  form.dti,
      });
    } catch (err) {
      setError(err.response?.data?.detail || "Submission failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const incomeValue = parseFloat(form.annual_income);
  const incomeOutOfRange = form.annual_income && !isNaN(incomeValue) && (incomeValue < INCOME_MIN || incomeValue > INCOME_MAX);

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar title="Individual Loan Assessment" accent="violet" />

      <main className="max-w-5xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white mb-1">Individual Credit Risk Assessment</h1>
          <p className="text-zinc-400 text-sm">Upload a payslip to auto-fill key fields, or enter details manually.</p>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Form column */}
          <div className="lg:col-span-2">
            <PayslipUploader onExtracted={handleExtracted} extractedFields={extractedSet} />

            <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-white font-semibold mb-1 flex items-center gap-2">
                <span className="w-6 h-6 bg-emerald-500/20 rounded-md flex items-center justify-center text-emerald-400 text-xs font-bold">A</span>
                Applicant Details
              </h2>
              <p className="text-zinc-500 text-xs mb-5">
                {extractedSet.size > 0
                  ? <><span className="text-emerald-400">{extractedSet.size} field{extractedSet.size > 1 ? "s" : ""} auto-filled</span> from payslip. Complete the remaining fields below.</>
                  : "Fields marked with * are required. Upload a payslip above to auto-fill some fields."
                }
              </p>

              {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg p-3 mb-4">{error}</div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                {FIELDS.map(f => {
                  const fieldError   = getError(f);
                  const isExtracted  = extractedSet.has(f.name);
                  const isIncomeWarn = f.name === "annual_income" && incomeOutOfRange;

                  return (
                    <div key={f.name} className={f.span === 2 ? "sm:col-span-2" : ""}>
                      <label className="block text-sm mb-1.5 flex items-center gap-2">
                        <span className={isExtracted ? "text-emerald-300" : "text-zinc-400"}>
                          {f.label}
                          {f.hint && <span className="text-zinc-600 ml-1">({f.hint})</span>}
                        </span>
                        {isExtracted && (
                          <span className="text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 px-1.5 py-0.5 rounded-full font-medium">
                            Auto-filled
                          </span>
                        )}
                      </label>
                      <input
                        name={f.name}
                        type={f.type}
                        value={form[f.name]}
                        onChange={handle}
                        onBlur={blur}
                        placeholder={f.placeholder}
                        step={f.type === "number" ? "any" : undefined}
                        className={`w-full bg-zinc-800 border text-white rounded-lg px-4 py-2.5 text-sm
                                   focus:outline-none focus:ring-1 transition placeholder:text-slate-300
                                   ${fieldError
                                     ? "border-red-500 focus:border-red-500 focus:ring-red-500"
                                     : isExtracted
                                     ? "border-emerald-500/40 focus:border-emerald-500 focus:ring-emerald-500 bg-emerald-500/5"
                                     : isIncomeWarn
                                     ? "border-amber-500/50 focus:border-amber-500 focus:ring-amber-500"
                                     : "border-zinc-700 focus:border-emerald-500 focus:ring-emerald-500"
                                   }`}
                      />
                      {fieldError && <p className="text-red-400 text-xs mt-1">{fieldError}</p>}
                      {isIncomeWarn && !fieldError && (
                        <p className="text-amber-400 text-xs mt-1">
                          ⚠ Outside model's trained range (${INCOME_MIN.toLocaleString()}–${INCOME_MAX.toLocaleString()}). Results may be less reliable.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="submit" disabled={loading}
                className="w-full mt-6 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-100 disabled:text-slate-400 text-white font-semibold py-3 rounded-xl text-sm transition flex items-center justify-center gap-2"
              >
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
            {/* Confirmation modal */}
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
                    Submit credit assessment for <span className="text-white font-medium">{form.applicant_name}</span>? This will be permanently recorded.
                  </p>
                  <div className="bg-zinc-900 rounded-xl p-3 mb-5 space-y-1.5 text-xs">
                    <div className="flex justify-between"><span className="text-zinc-500">Loan Amount</span><span className="text-white">${Number(form.loan_amount).toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="text-zinc-500">Annual Income</span><span className="text-white">${Number(form.annual_income).toLocaleString()}</span></div>
                    <div className="flex justify-between"><span className="text-zinc-500">Term</span><span className="text-white">{form.term} months</span></div>
                    <div className="flex justify-between"><span className="text-zinc-500">DTI</span><span className="text-white">{form.dti}%</span></div>
                    {extractedSet.size > 0 && (
                      <div className="flex justify-between pt-1 border-t border-zinc-700">
                        <span className="text-zinc-500">Source</span>
                        <span className="text-emerald-400">{extractedSet.size} field{extractedSet.size > 1 ? "s" : ""} from payslip</span>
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
              <SubmissionConfirmation
                key={result.id}
                result={result}
                onNew={() => { setResult(null); setForm(DEFAULT); setTouched({}); setExtractedSet(new Set()); }}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                <h3 className="text-white font-semibold text-sm">Model Information</h3>
                <div className="space-y-3 text-sm text-zinc-400">
                  <div className="bg-zinc-900 rounded-xl p-3">
                    <p className="font-medium text-zinc-300 mb-1">Algorithm</p>
                    <p>LightGBM Gradient Boosting</p>
                  </div>
                  <div className="bg-zinc-900 rounded-xl p-3">
                    <p className="font-medium text-zinc-300 mb-1">Payslip Extraction</p>
                    <p>Client-side PDF parsing — file never leaves your browser</p>
                  </div>
                  <div className="bg-zinc-900 rounded-xl p-3">
                    <p className="font-medium text-zinc-300 mb-1">Trained Income Range</p>
                    <p className="text-amber-400/80">${INCOME_MIN.toLocaleString()} – ${INCOME_MAX.toLocaleString()}</p>
                  </div>
                  <div className="bg-zinc-900 rounded-xl p-3">
                    <p className="font-medium text-zinc-300 mb-1">Decision Types</p>
                    <div className="space-y-1.5 mt-1 text-xs">
                      <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"/><span>Auto Approved</span></div>
                      <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-amber-400 shrink-0"/><span>Manual Review Required</span></div>
                      <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-400 shrink-0"/><span>Auto Rejected</span></div>
                    </div>
                  </div>
                  <div className="bg-zinc-900 rounded-xl p-3">
                    <p className="font-medium text-zinc-300 mb-1">Audit</p>
                    <p>All decisions stored in DB + hashed on Blockchain</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}