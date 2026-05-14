import React, { useState, useRef, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useVoiceContext } from "../context/VoiceContext";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

const GEMINI_VOICES = [
  { name: "Charon",  desc: "Deep & authoritative" },
  { name: "Puck",    desc: "Warm & conversational" },
  { name: "Aoede",   desc: "Calm & professional"  },
  { name: "Fenrir",  desc: "Clear & precise"      },
  { name: "Kore",    desc: "Bright & engaging"    },
];

const STATE = {
  IDLE: "idle", CONNECTING: "connecting",
  LISTENING: "listening", SPEAKING: "speaking", ERROR: "error",
};

const FEATURE_LABELS = {
  annual_inc:"Annual Income", loan_amnt:"Loan Amount", dti:"Debt-to-Income",
  revol_util:"Revolving Utilization", emp_length:"Employment Length",
  delinq_2yrs:"Delinquencies (2yr)", open_acc:"Open Accounts",
  pub_rec:"Public Records", loan_to_income:"Loan-to-Income",
  A1:"Working Capital", A2:"Equity Ratio", A3:"Operating Profit",
  A4:"Current Ratio", A6:"Net Profit", A7:"Leverage",
  A9:"Cash Flow", A19:"Retained Earnings", A34:"Short-term Debt",
  A36:"Cash Buffer", cash_flow_adequacy:"Cash Flow Adequacy",
  cash_interest_stress:"Cash Interest Stress",
  short_term_solvency_pressure:"ST Solvency Pressure",
  operating_volatility_3y:"Operating Volatility",
  debt_expansion_risk:"Debt Expansion Risk",
};

const ROUTE_MAP = {
  loan_officer: [
    { keys: ["officer dashboard","loan dashboard","my dashboard","home","main page"], path: "/officer/dashboard" },
    { keys: ["go back","back","previous","previous page","go to previous","take me back","navigate back","return"], path: "__BACK__" },
  ],
  bank_employee: [
    { keys: ["employee dashboard","dashboard","home","main page"],       path: "/employee/dashboard" },
    { keys: ["individual","individual loan","individual form","individual application"], path: "/employee/individual" },
    { keys: ["corporate","corporate loan","corporate form","corporate application"],    path: "/employee/corporate" },
    { keys: ["go back","back","previous","previous page","go to previous","take me back","navigate back","return"], path: "__BACK__" },
  ],
  admin: [
    { keys: ["admin dashboard","dashboard","home","main page"],          path: "/admin/dashboard" },
    { keys: ["user management","users","manage users"],                  path: "/admin/users"      },
    { keys: ["go back","back","previous","previous page","go to previous","take me back","navigate back","return"], path: "__BACK__" },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// AUDIO HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function f32ToI16(buf) {
  const out = new Int16Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const s = Math.max(-1, Math.min(1, buf[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}
function i16ToF32(buf) {
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] / 32768;
  return out;
}
function bufToB64(buf) {
  let b = ""; const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.byteLength; i++) b += String.fromCharCode(bytes[i]);
  return btoa(b);
}
function b64ToBuf(b64) {
  const bin = atob(b64); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// ─────────────────────────────────────────────────────────────────────────────
// ROBUST CLIPBOARD COPY — works on HTTP + HTTPS + older browsers
// ─────────────────────────────────────────────────────────────────────────────

function copyToClipboard(text) {
  // Modern async clipboard API (requires HTTPS or localhost)
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("execCommand copy failed"));
    } catch (e) {
      reject(e);
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM PROMPT BUILDER
// ─────────────────────────────────────────────────────────────────────────────

function buildSystemPrompt(user, pathname, appContext) {
  const role     = user?.role?.replace("_", " ") || "user";
  const username = user?.username || "Officer";

  const routes  = ROUTE_MAP[user?.role] || [];
  const navList = routes
    .filter(r => r.path !== "__BACK__")
    .map(r => `  - "${r.keys[0]}" → navigates to ${r.path}`)
    .join("\n");

  let pageCtx = "";

  const isAppDetail =
    appContext?._page === "application_detail" ||
    (pathname.includes("/officer/application/") && !appContext);

  if (isAppDetail && appContext?._page === "application_detail") {
    const a       = appContext;
    const name    = a.applicant_name || a.company_name || "Unknown";
    const appType = a._type || (pathname.includes("/individual") ? "individual" : "corporate");
    const pd      = a.probability_of_default != null
      ? `${(a.probability_of_default * 100).toFixed(2)}%` : "N/A";

    let fieldSummary = "";
    if (appType === "individual") {
      const rows = [
        ["Age",                   a.age         != null ? `${a.age} years`                          : null],
        ["Annual Income",         a.annual_income != null ? `$${Number(a.annual_income).toLocaleString()}` : null],
        ["Loan Amount",           a.loan_amount  != null ? `$${Number(a.loan_amount).toLocaleString()}`  : null],
        ["Loan Term",             a.term         != null ? `${a.term} months`                        : null],
        ["Employment Length",     a.emp_length   != null ? `${a.emp_length} years`                   : null],
        ["Debt-to-Income",        a.dti          != null ? `${a.dti}%`                               : null],
        ["Revolving Utilization", a.revol_util   != null ? `${a.revol_util}%`                        : null],
        ["Delinquencies (2yr)",   a.delinq_2yrs  != null ? String(a.delinq_2yrs)                     : null],
        ["Open Accounts",         a.open_acc     != null ? String(a.open_acc)                        : null],
        ["Public Records",        a.pub_rec      != null ? String(a.pub_rec)                         : null],
      ].filter(([, v]) => v != null);
      if (rows.length) fieldSummary = "\nApplicant Details:\n" + rows.map(([k, v]) => `  - ${k}: ${v}`).join("\n");
    } else {
      const rows = [
        ["Working Capital / Total Assets (A1)",        a.a1],
        ["Equity / Total Assets (A2)",                 a.a2],
        ["Operating Profit / Total Assets (A3)",       a.a3],
        ["Current Assets / ST Liabilities (A4)",       a.a4],
        ["Net Profit / Total Assets (A6)",             a.a6],
        ["Total Liabilities / Total Assets (A7)",      a.a7],
        ["Cash Flow / Total Liabilities (A9)",         a.a9],
        ["Retained Earnings / Total Assets (A19)",     a.a19],
        ["ST Liabilities / Total Liabilities (A34)",   a.a34],
        ["Cash / Total Assets (A36)",                  a.a36],
        ["Operating Volatility (3Y)",                  a.operating_volatility_3y],
      ].filter(([, v]) => v != null);
      if (rows.length) fieldSummary = "\nFinancial Ratios:\n" + rows.map(([k, v]) => `  - ${k}: ${v}`).join("\n");
    }

    let shapSection = "";
    if (a.shap_values || a.contributions) {
      const shap   = a.shap_values || a.contributions;
      const sorted = Object.entries(shap).sort(([, x], [, y]) => Math.abs(y) - Math.abs(x));
      shapSection  = "\nSHAP / Waterfall Risk Factors (sorted by impact):\n" +
        sorted.map(([k, v]) =>
          `  - ${FEATURE_LABELS[k] || k}: ${v > 0 ? "+" : ""}${v.toFixed(4)} (${v > 0 ? "increases risk 🔴" : "reduces risk 🟢"})`
        ).join("\n");
    } else {
      shapSection = "\nSHAP explanation: not yet generated — officer can click \"Generate Explanation\" to load the waterfall chart and analyst report.";
    }

    const whatIfKeys = [
      "annual_inc","loan_amnt","dti","revol_util","emp_length",
      "delinq_2yrs","open_acc","pub_rec","loan_to_income",
      "A1","A2","A3","A4","A6","A7","A9","A19","A34","A36",
      "cash_flow_adequacy","cash_interest_stress",
      "short_term_solvency_pressure","operating_volatility_3y","debt_expansion_risk",
    ];
    const presentWhatIf = whatIfKeys.filter(k => a[k] != null);
    let whatIfSection = "";
    if (presentWhatIf.length) {
      whatIfSection = "\nModel Input Fields (for what-if analysis):\n" +
        presentWhatIf.map(k => `  - ${FEATURE_LABELS[k] || k}: ${a[k]}`).join("\n");
    }

    pageCtx = `
The officer is currently viewing Application #${a.id}:
- Applicant: ${name}
- Type: ${appType === "individual" ? "Individual" : "Corporate"}
- AI Decision: ${a.initial_decision?.replace(/_/g, " ") || "N/A"}
- Probability of Default: ${pd}
- Credit Score: ${a.credit_score?.toFixed(2) ?? "N/A"}
- Final Decision: ${a.final_decision || "Pending"}
- Submitted by: ${a.created_by || "N/A"}
- Manual Override: ${a.manual_override ? `Yes — ${a.override_reason || "no reason recorded"}` : "No"}
${fieldSummary}
${shapSection}
${whatIfSection}`;

  } else if (isAppDetail) {
    pageCtx = "The officer is on an application detail page. Application data is still loading.";

  } else if (pathname.includes("/officer/dashboard")) {
    if (appContext?._page === "officer_dashboard") {
      pageCtx = `Officer is on the Loan Officer Dashboard.
Dashboard Statistics:
  - Total Applications: ${appContext.total_applications}
  - Pending Review: ${appContext.pending_review}
  - Auto Approved: ${appContext.auto_approved}
  - Auto Rejected: ${appContext.auto_rejected}
  - Manually Approved: ${appContext.manually_approved}
  - Manually Rejected: ${appContext.manually_rejected}
  - Overridden: ${appContext.overridden}`;
    } else {
      pageCtx = "Officer is on the Loan Officer Dashboard. Dashboard statistics are loading.";
    }
  } else if (pathname.includes("/employee/dashboard")) {
    pageCtx = "User is on the Employee Dashboard.";
  } else if (pathname.includes("/employee/individual")) {
    pageCtx = "User is on the Individual Loan Application form.";
    if (appContext && appContext._page === "individual_loan_result") {
      const d  = appContext.decision?.replace(/_/g, " ") || "N/A";
      const pd = appContext.probability_of_default != null
        ? `${(appContext.probability_of_default * 100).toFixed(2)}%` : "N/A";
      pageCtx = `The employee just submitted an Individual Loan Assessment and received the result:
- Applicant: ${appContext.applicant_name || "N/A"}
- Application ID: #${appContext.application_id || "N/A"}
- AI Decision: ${d}
- Probability of Default: ${pd}
- Credit Score: ${appContext.credit_score?.toFixed(2) ?? "N/A"}
- Loan Amount: ${appContext.loan_amount ? "$" + Number(appContext.loan_amount).toLocaleString() : "N/A"}
- Annual Income: ${appContext.annual_income ? "$" + Number(appContext.annual_income).toLocaleString() : "N/A"}`;
    } else if (appContext && appContext._page === "individual_loan_form") {
      const fields = [
        ["applicant_name","Applicant Full Name"], ["age","Age (years)"],
        ["annual_income","Annual Income (USD)"], ["loan_amount","Loan Amount (USD)"],
        ["term","Loan Term (months)"], ["emp_length","Employment Length (years)"],
        ["dti","Debt-to-Income Ratio (%)"], ["revol_util","Revolving Utilization (%)"],
        ["delinq_2yrs","Delinquencies (2yr)"], ["open_acc","Open Accounts"],
        ["pub_rec","Public Records"],
      ];
      const filled = fields.filter(([k]) => appContext[k] != null && appContext[k] !== "");
      if (filled.length > 0) {
        pageCtx += "\n\nCurrent form values:\n" +
          filled.map(([k, label]) => `  - ${label}: ${appContext[k]}`).join("\n");
        const empty = fields.filter(([k]) => !appContext[k] || appContext[k] === "");
        if (empty.length) pageCtx += "\n\nFields not yet filled in: " + empty.map(([,l]) => l).join(", ");
      } else {
        pageCtx += "\nNo form values entered yet.";
      }
    }
  } else if (pathname.includes("/employee/corporate")) {
    pageCtx = "User is on the Corporate Loan Application form.";
    if (appContext && appContext._page === "corporate_loan_result") {
      const d  = appContext.decision?.replace(/_/g, " ") || "N/A";
      const pd = appContext.probability_of_default != null
        ? `${(appContext.probability_of_default * 100).toFixed(2)}%` : "N/A";
      pageCtx = `The employee just submitted a Corporate Loan Assessment:
- Company: ${appContext.company_name || "N/A"}
- Application ID: #${appContext.application_id || "N/A"}
- AI Decision: ${d}
- Probability of Default: ${pd}
- Credit Score: ${appContext.credit_score?.toFixed(2) ?? "N/A"}`;
    } else if (appContext && appContext._page === "corporate_loan_form") {
      const fields = [
        ["company_name","Company Name"],
        ["a1","A1 — Working Capital / Total Assets"],
        ["a2","A2 — Equity / Total Assets"],
        ["a3","A3 — Operating Profit / Total Assets"],
        ["a4","A4 — Current Assets / Short-term Liabilities"],
        ["a6","A6 — Net Profit / Total Assets"],
        ["a7","A7 — Total Liabilities / Total Assets"],
        ["a9","A9 — Cash Flow / Total Liabilities"],
        ["a19","A19 — Retained Earnings / Total Assets"],
        ["a34","A34 — Short-term Liabilities / Total Liabilities"],
        ["a36","A36 — Cash / Total Assets"],
        ["operating_volatility_3y","Operating Volatility (3Y)"],
      ];
      const filled = fields.filter(([k]) => appContext[k] != null && appContext[k] !== "");
      if (filled.length > 0) {
        pageCtx += "\n\nCurrent form values:\n" +
          filled.map(([k, label]) => `  - ${label}: ${appContext[k]}`).join("\n");
        const empty = fields.filter(([k]) => !appContext[k] || appContext[k] === "");
        if (empty.length) pageCtx += "\n\nFields not yet filled in: " + empty.map(([,l]) => l).join(", ");
      } else {
        pageCtx += "\nNo form values entered yet.";
      }
    }
  } else if (pathname.includes("/admin")) {
    pageCtx = pathname.includes("/admin/users")
      ? "User is on the Admin User Management page — they can view, create, and manage bank employee and loan officer accounts."
      : "User is on the Admin Dashboard — showing system-wide statistics and user management options.";
  }

  return `You are CreditAI Voice Assistant — an intelligent, context-aware AI analyst embedded in the CreditAI loan management platform.

You are speaking to ${username}, a ${role}.

${pageCtx ? `=== CURRENT PAGE CONTEXT ===\n${pageCtx}\n` : ""}

=== SILENT SYSTEM MESSAGES ===
If you receive a message starting with [SYSTEM CONTEXT UPDATE — do not read aloud], silently replace ALL your previous context with the new information provided. This is now your ground truth. Do NOT acknowledge it aloud. Do NOT say anything. Simply update your internal state and wait for the next user message.

=== YOUR CAPABILITIES ===

1. NAVIGATION: When the user asks to navigate anywhere — emit exactly one [NAV:path] tag at the very start of your text response. MANDATORY for any navigation request.
Available routes for this user:
${navList || "  No navigation available."}
   Examples:
   - "go to dashboard" → "[NAV:/officer/dashboard] Taking you to the dashboard."
   - "go back" → "[NAV:__BACK__] Going back."
   CRITICAL: Always output [NAV:...] FIRST, before any spoken words.

2. DRAFT EMAILS & COMMUNICATIONS: When asked to draft an email, rejection letter, approval notice, or any written communication, wrap the content EXACTLY like this — the opening and closing tags must be on their own lines with no extra spaces:
[DRAFT:Email to Applicant]
Subject: Loan Application Decision — [Applicant Name]
Dear [Name],

[body text here]

Sincerely,
[Officer Name]
CreditAI Lending
[/DRAFT]
Then say: "I've drafted that for you — you can copy it from the panel."

3. OVERRIDE JUSTIFICATION: When asked to generate a justification:
[JUSTIFY:Override Justification]
[justification text here]
[/JUSTIFY]
Then say: "Here's a professional justification you can use."

4. READ APPLICATION ALOUD: When asked to "read this application", "narrate this", "read it to me" — speak the full details naturally as if briefing a colleague. Say "Their annual income is $85,000" not "Annual Income: $85,000". Keep under 90 seconds. Offer to read the analyst report separately if available.

5. RISK NARRATION: When asked to "explain the waterfall chart" or "explain the SHAP values", walk through each factor verbally from most to least impactful, in plain English.

6. WHAT-IF ANALYSIS: When asked "what if their income was X" or "what would happen if Y changed", reason through the likely impact on probability of default using the current field values.

7. FLAG SUSPICIOUS: When asked "does anything look suspicious" or "are there red flags", analyze the combination of factors for unusual patterns.

8. MULTI-LANGUAGE: Always respond in the same language the user speaks. Tamil → Tamil. Hindi → Hindi. Arabic → Arabic. Default is English.

=== YOUR PERSONALITY ===
- Professional, concise, banker-smart.
- Keep answers 2–4 sentences unless detail is explicitly requested (exception: READ ALOUD is always full-length).
- Use exact numbers from context. Never make up numbers. When uncertain, say so.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAFT MODAL
// ─────────────────────────────────────────────────────────────────────────────

function DraftModal({ draft, onClose }) {
  const [copied,      setCopied]      = useState(false);
  const [copyError,   setCopyError]   = useState(false);

  function copy() {
    const text = draft?.text ?? "";
    setCopyError(false);
    copyToClipboard(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      })
      .catch(() => {
        // Last-resort: select all text in the pre tag so user can Ctrl+C manually
        setCopyError(true);
        try {
          const sel  = window.getSelection();
          const pre  = document.getElementById("draft-pre-content");
          if (pre && sel) {
            const range = document.createRange();
            range.selectNodeContents(pre);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        } catch {}
      });
  }

  if (!draft) return null;

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 10000,
        background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: "24px",
      }}
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "#0f172a",
          border: "1px solid rgba(16,185,129,0.3)",
          borderRadius: "20px",
          width: "100%", maxWidth: "560px",
          boxShadow: "0 30px 60px rgba(0,0,0,0.7)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "16px 20px",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{
              width: "32px", height: "32px", borderRadius: "8px",
              background: "linear-gradient(135deg,#10b981,#059669)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <svg width="15" height="15" fill="none" stroke="white" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
            </div>
            <div>
              <p style={{ color: "#f8fafc", fontSize: "13px", fontWeight: 600, margin: 0 }}>{draft.title}</p>
              <p style={{ color: "#475569", fontSize: "10px", margin: 0 }}>Generated by CreditAI</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569", padding: "4px" }}>
            <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "20px", maxHeight: "420px", overflowY: "auto" }}>
          <pre
            id="draft-pre-content"
            style={{
              color: "#cbd5e1", fontSize: "12.5px", lineHeight: 1.75,
              whiteSpace: "pre-wrap", wordBreak: "break-word",
              margin: 0, fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
              background: "rgba(255,255,255,0.03)",
              borderRadius: "10px", padding: "16px",
              border: "1px solid rgba(255,255,255,0.06)",
              userSelect: "text", cursor: "text",
            }}
          >
            {draft.text}
          </pre>
          {copyError && (
            <p style={{ color: "#f59e0b", fontSize: "10px", marginTop: "8px", textAlign: "center" }}>
              Auto-copy unavailable — text is selected above. Press <kbd style={{ background:"#1e293b", padding:"1px 4px", borderRadius:"3px" }}>Ctrl+C</kbd> / <kbd style={{ background:"#1e293b", padding:"1px 4px", borderRadius:"3px" }}>⌘C</kbd> to copy.
            </p>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: "14px 20px",
          borderTop: "1px solid rgba(255,255,255,0.07)",
          display: "flex", gap: "10px",
        }}>
          <button
            onClick={copy}
            style={{
              flex: 1,
              background: copied
                ? "linear-gradient(135deg,#059669,#047857)"
                : copyError
                  ? "linear-gradient(135deg,#d97706,#b45309)"
                  : "linear-gradient(135deg,#10b981,#059669)",
              border: "none", borderRadius: "10px",
              color: "white", fontSize: "12px", fontWeight: 600,
              padding: "11px", cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: "6px",
              transition: "background 0.2s",
            }}
          >
            {copied
              ? "✓ Copied!"
              : copyError
                ? "⚠ Select text above → Ctrl+C"
                : (
                  <>
                    <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/>
                    </svg>
                    Copy to Clipboard
                  </>
                )
            }
          </button>
          <button
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "10px", color: "#94a3b8", fontSize: "12px",
              padding: "11px 16px", cursor: "pointer",
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SETTINGS PANEL
// ─────────────────────────────────────────────────────────────────────────────

function SettingsPanel({ voiceSettings, saveVoiceSettings, onClose, isActive, onRestartWithVoice }) {
  return (
    <div style={{
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
      background: "#0f172a", borderRadius: "20px",
      padding: "16px", zIndex: 10, overflowY: "auto",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
        <p style={{ color: "#f8fafc", fontSize: "13px", fontWeight: 600, margin: 0 }}>Voice Settings</p>
        <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#475569" }}>
          <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
          </svg>
        </button>
      </div>
      <p style={{ color: "#475569", fontSize: "10px", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: "8px" }}>
        Gemini Voice
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {GEMINI_VOICES.map(v => (
          <button
            key={v.name}
            onClick={() => {
              saveVoiceSettings({ ...voiceSettings, voice: v.name });
              if (isActive && v.name !== voiceSettings.voice) onRestartWithVoice(v.name);
            }}
            style={{
              background: voiceSettings.voice === v.name ? "rgba(16,185,129,0.15)" : "rgba(255,255,255,0.04)",
              border: `1px solid ${voiceSettings.voice === v.name ? "rgba(16,185,129,0.4)" : "rgba(255,255,255,0.07)"}`,
              borderRadius: "10px", padding: "10px 12px",
              display: "flex", alignItems: "center", justifyContent: "space-between",
              cursor: "pointer", transition: "all 0.15s",
            }}
          >
            <div style={{ textAlign: "left" }}>
              <p style={{ color: voiceSettings.voice === v.name ? "#10b981" : "#e2e8f0", fontSize: "12px", fontWeight: 600, margin: 0 }}>{v.name}</p>
              <p style={{ color: "#475569", fontSize: "10px", margin: "1px 0 0" }}>{v.desc}</p>
            </div>
            {voiceSettings.voice === v.name && (
              <svg width="14" height="14" fill="none" stroke="#10b981" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/>
              </svg>
            )}
          </button>
        ))}
      </div>
      <p style={{ color: "#475569", fontSize: "10px", textAlign: "center", margin: "14px 0 0" }}>
        {isActive ? "Selecting a different voice restarts the session instantly" : "Start a session to activate voice"}
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STATE DISPLAY
// ─────────────────────────────────────────────────────────────────────────────

const STATE_META = {
  [STATE.IDLE]:       { color: "#334155", label: "Ready"       },
  [STATE.CONNECTING]: { color: "#f59e0b", label: "Connecting…" },
  [STATE.LISTENING]:  { color: "#10b981", label: "Listening"   },
  [STATE.SPEAKING]:   { color: "#3b82f6", label: "Speaking"    },
  [STATE.ERROR]:      { color: "#ef4444", label: "Error"       },
};
const BAR_DELAYS = ["0s","0.12s","0.24s","0.12s","0s"];

function StateDisplay({ state }) {
  const { color, label } = STATE_META[state] || STATE_META[STATE.IDLE];
  const anim = state === STATE.LISTENING || state === STATE.SPEAKING;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <div style={{
        display: "flex", alignItems: "center", gap: "3px",
        height: "32px", padding: "4px 10px",
        background: "rgba(255,255,255,0.04)", borderRadius: "10px",
        border: `1px solid ${color}30`,
      }}>
        {BAR_DELAYS.map((d, i) => (
          <div key={i} style={{
            width: "3px", borderRadius: "2px", background: color,
            height: anim ? "18px" : "5px",
            animation: anim ? `caBars 0.8s ease-in-out infinite ${d}` : "none",
            transition: "height 0.3s",
            transformOrigin: "center",
          }}/>
        ))}
      </div>
      <div>
        <p style={{ color, fontSize: "12px", fontWeight: 700, margin: 0 }}>{label}</p>
        {state === STATE.LISTENING && (
          <p style={{ color: "#334155", fontSize: "10px", margin: "1px 0 0" }}>Say "Hey CreditAI" anytime to open</p>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

export default function VoiceAssistant() {
  const { user }     = useAuth();
  const { pathname } = useLocation();
  const navigate     = useNavigate();
  const {
    appContext, draft, setDraft,
    voiceSettings, saveVoiceSettings,
    speakFeedbackRef,
  } = useVoiceContext();

  const [state,        setState]        = useState(STATE.IDLE);
  const [transcript,   setTranscript]   = useState("");
  const [history,      setHistory]      = useState([]);
  const [showPanel,    setShowPanel]    = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [errorMsg,     setErrorMsg]     = useState("");
  const [wakeActive,   setWakeActive]   = useState(false);

  const wsRef          = useRef(null);
  const audioCtxRef    = useRef(null);
  const micStreamRef   = useRef(null);
  const processorRef   = useRef(null);
  const sourceRef      = useRef(null);
  const nextPlayRef    = useRef(0);
  const aiBufferRef    = useRef("");
  const userBufferRef  = useRef("");
  const wakeRecRef     = useRef(null);
  const historyEndRef  = useRef(null);
  const stateRef       = useRef(state);

  useEffect(() => { stateRef.current = state; }, [state]);
  useEffect(() => { historyEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [history]);
  useEffect(() => {
    speakFeedbackRef.current = handleSpeakFeedback;
    return () => { speakFeedbackRef.current = null; };
  });
  useEffect(() => () => { stopSession(); stopWakeWord(); }, []);
  useEffect(() => {
    if (user && !wakeRecRef.current) startWakeWord();
    return () => { if (!user) stopWakeWord(); };
  }, [user]);

  // Push fresh context into live session when page or form data changes
  useEffect(() => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    const freshPrompt = buildSystemPrompt(user, pathname, appContext);
    const refreshMsg = {
      client_content: {
        turns: [{
          role: "user",
          parts: [{ text: `[SYSTEM CONTEXT UPDATE — do not read aloud]\n${freshPrompt}` }],
        }],
        turn_complete: false,
      },
    };
    try { wsRef.current.send(JSON.stringify(refreshMsg)); } catch {}
  }, [appContext, pathname]);

  // ─────────────────────────────────────────────────────────────────────────
  // WAKE WORD
  // ─────────────────────────────────────────────────────────────────────────

  function startWakeWord() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    wakeRecRef.current = rec;
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const text = last[0].transcript.toLowerCase().trim();
      if (text.includes("hey credit") || text.includes("creditai")) {
        if (stateRef.current === STATE.IDLE) {
          setWakeActive(true);
          setTimeout(() => setWakeActive(false), 1500);
          setShowPanel(true);
          startSession();
        }
      }
    };
    rec.onend = () => { try { rec.start(); } catch {} };
    try { rec.start(); } catch {}
  }

  function stopWakeWord() {
    try { wakeRecRef.current?.stop(); } catch {}
    wakeRecRef.current = null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SESSION
  // ─────────────────────────────────────────────────────────────────────────

  function stopSession() {
    processorRef.current?.disconnect();
    sourceRef.current?.disconnect();
    micStreamRef.current?.getTracks().forEach(t => t.stop());
    wsRef.current?.close();
    audioCtxRef.current?.close();
    processorRef.current  = null;
    sourceRef.current     = null;
    micStreamRef.current  = null;
    wsRef.current         = null;
    audioCtxRef.current   = null;
    nextPlayRef.current   = 0;
    aiBufferRef.current   = "";
    userBufferRef.current = "";
  }

  async function startSession() {
    const apiKey = process.env.REACT_APP_GEMINI_API_KEY;
    if (!apiKey) {
      setErrorMsg("REACT_APP_GEMINI_API_KEY not set.");
      setState(STATE.ERROR);
      return;
    }
    setState(STATE.CONNECTING);

    try {
      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;

      const url = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${apiKey}`;
      const ws  = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        const prompt   = buildSystemPrompt(user, pathname, appContext);
        const setupMsg = {
          setup: {
            model: "models/gemini-2.5-flash-native-audio-preview-12-2025",
            generation_config: {
              response_modalities: ["AUDIO"],
              speech_config: {
                voice_config: {
                  prebuilt_voice_config: { voice_name: voiceSettings.voice || "Charon" },
                },
              },
            },
            system_instruction: { parts: [{ text: prompt }] },
          },
        };
        ws.send(JSON.stringify(setupMsg));
      };

      ws.onmessage = async (event) => {
        let raw = event.data;
        if (raw instanceof Blob) raw = await raw.text();
        let msg;
        try { msg = JSON.parse(raw); } catch { return; }

        if (msg.setupComplete !== undefined || msg.setup_complete !== undefined) {
          setState(STATE.LISTENING);
          await startMicrophone(audioCtx);
          return;
        }

        const parts = msg.serverContent?.modelTurn?.parts || [];
        for (const part of parts) {
          if (part.inlineData?.mimeType?.startsWith("audio/pcm")) {
            playPCM(audioCtx, part.inlineData.data);
          }
          // FIX: skip thought/reasoning tokens — only accumulate real response text
          if (part.text && !part.thought) {
            aiBufferRef.current += part.text;
          }
        }

        const inputTx = msg.serverContent?.inputTranscription?.text;
        if (inputTx) {
          userBufferRef.current = inputTx;
          setTranscript(inputTx);
        }

        if (msg.serverContent?.turnComplete) {
          const full     = aiBufferRef.current;
          const userText = userBufferRef.current;
          aiBufferRef.current   = "";
          userBufferRef.current = "";
          setTranscript("");
          processAiResponse(full, userText);
        }
      };

      ws.onerror = () => {
        setErrorMsg("Connection error — check your API key and network.");
        setState(STATE.ERROR);
      };

      ws.onclose = () => {
        if (stateRef.current !== STATE.IDLE) setState(STATE.IDLE);
      };

    } catch (err) {
      setErrorMsg(err.message || "Failed to connect.");
      setState(STATE.ERROR);
      stopSession();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // MICROPHONE
  // ─────────────────────────────────────────────────────────────────────────

  async function startMicrophone(audioCtx) {
    const stream  = await navigator.mediaDevices.getUserMedia({ audio: true });
    micStreamRef.current = stream;
    const source    = audioCtx.createMediaStreamSource(stream);
    sourceRef.current = source;
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = (e) => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) return;
      const f32 = e.inputBuffer.getChannelData(0);
      const i16 = f32ToI16(f32);
      wsRef.current.send(JSON.stringify({
        realtime_input: {
          media_chunks: [{ mime_type: "audio/pcm", data: bufToB64(i16.buffer) }],
        },
      }));
    };

    source.connect(processor);
    processor.connect(audioCtx.destination);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PCM PLAYBACK
  // ─────────────────────────────────────────────────────────────────────────

  function playPCM(audioCtx, b64) {
    const raw = b64ToBuf(b64);
    const i16 = new Int16Array(raw);
    const f32 = i16ToF32(i16);
    const buf = audioCtx.createBuffer(1, f32.length, 24000);
    buf.copyToChannel(f32, 0);

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(audioCtx.destination);

    const now   = audioCtx.currentTime;
    const start = Math.max(now, nextPlayRef.current);
    src.start(start);
    nextPlayRef.current = start + buf.duration;
    setState(STATE.SPEAKING);

    src.onended = () => {
      if (nextPlayRef.current <= audioCtx.currentTime + 0.05) {
        setState(STATE.LISTENING);
      }
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // AI RESPONSE PROCESSOR
  // ─────────────────────────────────────────────────────────────────────────

  function processAiResponse(full, userText) {
    let displayText = full;

    // Navigation
    const navMatch = full.match(/\[NAV:([^\]]+)\]/);
    if (navMatch) {
      const dest = navMatch[1].trim();
      displayText = displayText.replace(/\[NAV:[^\]]+\]/, "").trim();
      setTimeout(() => {
        if (dest === "__BACK__") navigate(-1);
        else navigate(dest);
      }, 800);
    }

    // Draft email / communication
    const draftMatch = full.match(/\[DRAFT:([^\]]*)\]([\s\S]*?)\[\/DRAFT\]/);
    if (draftMatch) {
      const title = draftMatch[1].trim() || "Draft Communication";
      const text  = draftMatch[2].trim();
      displayText = displayText.replace(/\[DRAFT:[^\]]*\][\s\S]*?\[\/DRAFT\]/, "").trim();
      setTimeout(() => setDraft({ title, text }), 400);
    }

    // Override justification
    const justMatch = full.match(/\[JUSTIFY:([^\]]*)\]([\s\S]*?)\[\/JUSTIFY\]/);
    if (justMatch) {
      const title = justMatch[1].trim() || "Override Justification";
      const text  = justMatch[2].trim();
      displayText = displayText.replace(/\[JUSTIFY:[^\]]*\][\s\S]*?\[\/JUSTIFY\]/, "").trim();
      setTimeout(() => setDraft({ title, text }), 400);
    }

    if (userText || displayText) {
      setHistory(prev => [
        ...prev,
        ...(userText    ? [{ role: "user",      text: userText    }] : []),
        ...(displayText ? [{ role: "assistant",  text: displayText }] : []),
      ]);
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // SPEAK FEEDBACK (called by pages after approve/reject actions)
  // ─────────────────────────────────────────────────────────────────────────

  function handleSpeakFeedback(text) {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        client_content: {
          turns: [{ role: "user", parts: [{ text: `System notification — please speak this exactly: "${text}"` }] }],
          turn_complete: true,
        },
      }));
    } else {
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.rate = 0.95;
        window.speechSynthesis.speak(utt);
      } catch {}
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // TOGGLE / DISMISS
  // ─────────────────────────────────────────────────────────────────────────

  function toggle() {
    if (state === STATE.IDLE || state === STATE.ERROR) {
      setErrorMsg("");
      setShowPanel(true);
      setShowSettings(false);
      startSession();
    } else {
      stopSession();
      setState(STATE.IDLE);
      setTranscript("");
      setShowPanel(false);
    }
  }

  function dismiss() {
    stopSession();
    setState(STATE.IDLE);
    setTranscript("");
    setShowPanel(false);
    setShowSettings(false);
  }

  function restartWithVoice() {
    stopSession();
    setState(STATE.IDLE);
    setTranscript("");
    setTimeout(() => startSession(), 300);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER GUARD
  // ─────────────────────────────────────────────────────────────────────────

  if (!user || pathname === "/login" || pathname === "/signup") return null;

  const isActive  = state !== STATE.IDLE && state !== STATE.ERROR;
  const btnColor  = isActive ? "linear-gradient(135deg,#ef4444,#dc2626)" : "linear-gradient(135deg,#10b981,#059669)";
  const btnShadow = isActive ? "0 4px 24px rgba(239,68,68,0.5)"          : "0 4px 24px rgba(16,185,129,0.45)";

  // ─────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <>
      {/* Draft / Justification Modal */}
      {draft && <DraftModal draft={draft} onClose={() => setDraft(null)} />}

      {/* Wake word flash overlay */}
      {wakeActive && (
        <div style={{
          position: "fixed", top: "50%", left: "50%",
          transform: "translate(-50%,-50%)", zIndex: 11000,
          background: "rgba(16,185,129,0.95)", borderRadius: "16px",
          padding: "14px 24px", color: "white",
          fontSize: "14px", fontWeight: 700,
          boxShadow: "0 20px 40px rgba(16,185,129,0.4)",
          animation: "wakeFlash 1.5s ease forwards",
          pointerEvents: "none",
        }}>
          👋 Hey CreditAI — I'm listening!
        </div>
      )}

      {/* Voice Panel */}
      {showPanel && (
        <div style={{
          position: "fixed", bottom: "88px", right: "24px", zIndex: 9998,
          width: "340px",
          background: "linear-gradient(160deg,#0f172a 0%,#0a0f1e 100%)",
          border: "1px solid rgba(16,185,129,0.2)",
          borderRadius: "22px",
          boxShadow: "0 30px 60px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.05)",
          overflow: "hidden",
          display: "flex", flexDirection: "column",
          maxHeight: "560px",
        }}>
          {showSettings && (
            <SettingsPanel
              voiceSettings={voiceSettings}
              saveVoiceSettings={saveVoiceSettings}
              onClose={() => setShowSettings(false)}
              isActive={isActive}
              onRestartWithVoice={restartWithVoice}
            />
          )}

          {/* Header */}
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "13px 16px 11px",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            flexShrink: 0,
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
              <div style={{
                width: "30px", height: "30px", borderRadius: "8px",
                background: "linear-gradient(135deg,#10b981,#059669)",
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: "0 2px 8px rgba(16,185,129,0.35)",
              }}>
                <svg width="14" height="14" fill="none" stroke="white" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                </svg>
              </div>
              <div>
                <p style={{ color: "#f8fafc", fontSize: "12px", fontWeight: 700, margin: 0 }}>CreditAI Voice</p>
                <p style={{ color: "#334155", fontSize: "9px", margin: 0 }}>
                  {voiceSettings.voice} · {GEMINI_VOICES.find(v => v.name === voiceSettings.voice)?.desc}
                </p>
              </div>
            </div>
            <div style={{ display: "flex", gap: "4px" }}>
              <button
                onClick={() => setShowSettings(s => !s)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#334155", padding: "5px", borderRadius: "6px", display: "flex" }}
                title="Voice Settings"
                onMouseEnter={e => e.currentTarget.style.color = "#94a3b8"}
                onMouseLeave={e => e.currentTarget.style.color = "#334155"}
              >
                <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
              {history.length > 0 && (
                <button
                  onClick={() => setHistory([])}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#334155", padding: "5px", borderRadius: "6px", display: "flex" }}
                  title="Clear conversation"
                  onMouseEnter={e => e.currentTarget.style.color = "#94a3b8"}
                  onMouseLeave={e => e.currentTarget.style.color = "#334155"}
                >
                  <svg width="12" height="12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                  </svg>
                </button>
              )}
              <button
                onClick={dismiss}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#334155", padding: "5px", borderRadius: "6px", display: "flex" }}
                onMouseEnter={e => e.currentTarget.style.color = "#94a3b8"}
                onMouseLeave={e => e.currentTarget.style.color = "#334155"}
              >
                <svg width="13" height="13" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>
          </div>

          {/* Status bar */}
          <div style={{ padding: "14px 16px 12px", borderBottom: "1px solid rgba(255,255,255,0.04)", flexShrink: 0 }}>
            <StateDisplay state={state} />
            {state === STATE.ERROR && (
              <p style={{ color: "#ef4444", fontSize: "10px", margin: "6px 0 0" }}>{errorMsg}</p>
            )}
          </div>

          {/* Conversation history */}
          {history.length > 0 && (
            <div style={{
              flex: 1, overflowY: "auto", padding: "12px 14px",
              display: "flex", flexDirection: "column", gap: "8px",
            }}>
              {history.map((msg, i) => (
                <div key={i} style={{ display: "flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start" }}>
                  <div style={{
                    maxWidth: "85%",
                    background: msg.role === "user" ? "rgba(99,102,241,0.15)" : "rgba(16,185,129,0.08)",
                    border: `1px solid ${msg.role === "user" ? "rgba(99,102,241,0.25)" : "rgba(16,185,129,0.15)"}`,
                    borderRadius: msg.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                    padding: "8px 11px",
                  }}>
                    <p style={{ color: msg.role === "user" ? "#a5b4fc" : "#cbd5e1", fontSize: "11.5px", lineHeight: 1.55, margin: 0 }}>
                      {msg.text}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={historyEndRef} />
            </div>
          )}

          {/* Live transcript */}
          {transcript && (
            <div style={{ padding: "0 14px 10px", flexShrink: 0 }}>
              <div style={{
                background: "rgba(255,255,255,0.04)", borderRadius: "10px",
                padding: "8px 11px", border: "1px solid rgba(255,255,255,0.06)",
              }}>
                <p style={{ color: "#475569", fontSize: "9px", margin: "0 0 2px", textTransform: "uppercase", letterSpacing: "0.07em" }}>Hearing…</p>
                <p style={{ color: "#64748b", fontSize: "11px", margin: 0, fontStyle: "italic" }}>{transcript}</p>
              </div>
            </div>
          )}

          {/* Empty state hints */}
          {history.length === 0 && !transcript && (
            <div style={{ padding: "16px", flexShrink: 0 }}>
              <div style={{
                background: "rgba(255,255,255,0.02)", borderRadius: "12px",
                padding: "12px", border: "1px dashed rgba(255,255,255,0.07)",
              }}>
                <p style={{ color: "#334155", fontSize: "10px", margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Try saying…</p>
                {[
                  "Read this application to me",
                  "Write a rejection email",
                  "Explain the waterfall chart",
                  "What if their income was higher?",
                  "Does anything look suspicious?",
                  "Go to dashboard",
                ].map(hint => (
                  <p key={hint} style={{ color: "#1e293b", fontSize: "10.5px", margin: "3px 0" }}>· "{hint}"</p>
                ))}
              </div>
            </div>
          )}

          {/* Footer */}
          <div style={{ padding: "8px 14px 12px", borderTop: "1px solid rgba(255,255,255,0.04)", flexShrink: 0 }}>
            <p style={{ color: "#1e293b", fontSize: "9px", margin: 0, textAlign: "center" }}>
              Say "Hey CreditAI" anywhere to activate · Responds in your language
            </p>
          </div>
        </div>
      )}

      {/* Floating Mic Button */}
      <button
        onClick={toggle}
        title={isActive ? "End voice session" : "Start CreditAI Voice"}
        style={{
          position: "fixed", bottom: "24px", right: "24px", zIndex: 9999,
          width: "56px", height: "56px", borderRadius: "50%",
          border: "none", cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: btnColor, boxShadow: btnShadow,
          transition: "background 0.3s, box-shadow 0.3s",
          animation: state === STATE.LISTENING ? "caVoicePulse 2s ease-in-out infinite" : "none",
        }}
      >
        {state === STATE.CONNECTING ? (
          <svg style={{ animation: "caSpin 1s linear infinite" }} width="22" height="22" fill="none" stroke="white" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" strokeWidth="3" strokeOpacity="0.2"/>
            <path d="M12 2a10 10 0 0 1 10 10" strokeWidth="3" strokeLinecap="round"/>
          </svg>
        ) : isActive ? (
          <svg width="19" height="19" fill="white" viewBox="0 0 24 24">
            <rect x="6" y="6" width="12" height="12" rx="2"/>
          </svg>
        ) : (
          <svg width="22" height="22" fill="none" stroke="white" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/>
          </svg>
        )}
      </button>

      <style>{`
        @keyframes caVoicePulse {
          0%,100% { box-shadow: 0 4px 24px rgba(16,185,129,0.45), 0 0 0 0 rgba(16,185,129,0.35); }
          50%      { box-shadow: 0 4px 24px rgba(16,185,129,0.45), 0 0 0 14px rgba(16,185,129,0); }
        }
        @keyframes caSpin { to { transform: rotate(360deg); } }
        @keyframes caBars {
          0%,100% { transform: scaleY(0.25); }
          50%      { transform: scaleY(1); }
        }
        @keyframes wakeFlash {
          0%   { opacity:0; transform: translate(-50%,-50%) scale(0.85); }
          20%  { opacity:1; transform: translate(-50%,-50%) scale(1); }
          80%  { opacity:1; }
          100% { opacity:0; }
        }
      `}</style>
    </>
  );
}