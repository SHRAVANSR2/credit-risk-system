/**
 * usePdfExport — generates a CreditAI decision report PDF client-side.
 * Uses jsPDF loaded from CDN via dynamic script injection.
 *
 * Usage:
 *   const { exportPdf, exporting } = usePdfExport();
 *   exportPdf(application, type); // type = "individual" | "corporate"
 */
import { useState } from "react";

function loadJsPDF() {
  return new Promise((resolve, reject) => {
    if (window.jspdf) return resolve(window.jspdf.jsPDF);
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
    script.onload  = () => resolve(window.jspdf.jsPDF);
    script.onerror = () => reject(new Error("Failed to load jsPDF"));
    document.head.appendChild(script);
  });
}

function fmt(val, prefix = "", suffix = "", decimals = 2) {
  if (val == null) return "—";
  const n = typeof val === "number" ? val.toFixed(decimals) : val;
  return `${prefix}${n}${suffix}`;
}

export function usePdfExport() {
  const [exporting, setExporting] = useState(false);

  const exportPdf = async (app, type) => {
    setExporting(true);
    try {
      const JsPDF = await loadJsPDF();
      const doc   = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

      const W       = 210;
      const margin  = 18;
      const col     = W - margin * 2;
      let   y       = 0;

      // ── Colour palette ──────────────────────────────────────────────────────
      const C = {
        navy:    [15,  23,  42],
        slate:   [30,  41,  59],
        muted:   [100, 116, 139],
        white:   [255, 255, 255],
        emerald: [16, 185, 129],
        emerald: [16,  185, 129],
        amber:   [245, 158, 11],
        red:     [239, 68,  68],
        violet:  [139, 92,  246],
      };

      const decisionColor = (d) => {
        if (!d) return C.muted;
        if (d.includes("APPROV")) return C.emerald;
        if (d.includes("REJECT")) return C.red;
        return C.amber;
      };

      // ── Header band ─────────────────────────────────────────────────────────
      doc.setFillColor(...C.navy);
      doc.rect(0, 0, W, 38, "F");

      doc.setFillColor(...C.emerald);
      doc.roundedRect(margin, 10, 10, 10, 2, 2, "F");

      doc.setTextColor(...C.white);
      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text("CreditAI", margin + 13, 17);

      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...C.muted);
      doc.text("Official Credit Risk Decision Report", margin + 13, 22);

      doc.setFontSize(7.5);
      doc.setTextColor(...C.muted);
      const now = new Date().toLocaleDateString("en-US", {
        day: "numeric", month: "long", year: "numeric",
      });
      doc.text(`Generated: ${now}`, W - margin, 17, { align: "right" });
      doc.text(`Application #${app.id}`, W - margin, 22, { align: "right" });

      y = 46;

      // ── Helper functions ─────────────────────────────────────────────────────
      const section = (title, color = C.emerald) => {
        doc.setFillColor(...color.map(c => Math.round(c * 0.15 + 30)));
        doc.roundedRect(margin, y, col, 7, 1, 1, "F");
        doc.setTextColor(...color);
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.text(title.toUpperCase(), margin + 3, y + 4.8);
        y += 11;
      };

      const row = (label, value, highlight = false) => {
        if (y > 270) { doc.addPage(); y = 20; }
        doc.setFillColor(highlight ? 40 : 35, highlight ? 52 : 45, highlight ? 75 : 65);
        doc.roundedRect(margin, y, col, 6.5, 0.8, 0.8, "F");
        doc.setTextColor(...C.muted);
        doc.setFontSize(7.5);
        doc.setFont("helvetica", "normal");
        doc.text(label, margin + 3, y + 4.3);
        doc.setTextColor(...C.white);
        doc.setFont("helvetica", highlight ? "bold" : "normal");
        doc.text(String(value ?? "—"), W - margin - 3, y + 4.3, { align: "right" });
        y += 8;
      };

      const twoCol = (pairs) => {
        const halfW = (col - 3) / 2;
        let i = 0;
        while (i < pairs.length) {
          if (y > 270) { doc.addPage(); y = 20; }
          const [l1, v1] = pairs[i];
          const [l2, v2] = pairs[i + 1] || ["", ""];
          // Left cell
          doc.setFillColor(35, 45, 65);
          doc.roundedRect(margin, y, halfW, 6.5, 0.8, 0.8, "F");
          doc.setTextColor(...C.muted);
          doc.setFontSize(7);
          doc.setFont("helvetica", "normal");
          doc.text(l1, margin + 2, y + 2.5);
          doc.setTextColor(...C.white);
          doc.setFontSize(7.5);
          doc.text(String(v1 ?? "—"), margin + 2, y + 5.2);
          // Right cell
          if (l2) {
            doc.setFillColor(35, 45, 65);
            doc.roundedRect(margin + halfW + 3, y, halfW, 6.5, 0.8, 0.8, "F");
            doc.setTextColor(...C.muted);
            doc.setFontSize(7);
            doc.text(l2, margin + halfW + 5, y + 2.5);
            doc.setTextColor(...C.white);
            doc.setFontSize(7.5);
            doc.text(String(v2 ?? "—"), margin + halfW + 5, y + 5.2);
          }
          y += 8.5;
          i += 2;
        }
      };

      const spacer = (h = 4) => { y += h; };

      // ── 1. Applicant / Company ───────────────────────────────────────────────
      const name = app.applicant_name || app.company_name;
      section("Applicant Information");
      twoCol([
        ["Name",         name],
        ["Application ID", `#${app.id}`],
        ["Type",         type === "individual" ? "Individual Loan" : "Corporate Loan"],
        ["Submitted By", app.created_by || "—"],
        ["Submitted On", new Date(app.created_at).toLocaleDateString("en-US", {
          day: "numeric", month: "long", year: "numeric"
        })],
        ["", ""],
      ]);
      spacer();

      // ── 2. AI Assessment ─────────────────────────────────────────────────────
      section("AI Assessment", C.emerald);
      row("Credit Score",           `${fmt(app.credit_score, "", " / 10", 4)}`);
      row("Probability of Default", fmt(app.probability_of_default * 100, "", "%", 2));
      row("AI Decision",            app.initial_decision?.replace(/_/g, " ") || "—");
      spacer();

      // ── 3. Submitted Data ────────────────────────────────────────────────────
      section("Submitted Data", C.emerald);
      if (type === "individual") {
        twoCol([
          ["Age",                   fmt(app.age, "", " years", 0)],
          ["Annual Income",         fmt(app.annual_income, "$", "", 0)],
          ["Loan Amount",           fmt(app.loan_amount,   "$", "", 0)],
          ["Loan Term",             fmt(app.term, "", " months", 0)],
          ["Employment Length",     fmt(app.emp_length, "", " years", 1)],
          ["Debt-to-Income",        fmt(app.dti, "", "%", 1)],
          ["Revolving Utilization", fmt(app.revol_util, "", "%", 1)],
          ["Delinquencies (2yr)",   fmt(app.delinq_2yrs, "", "", 0)],
          ["Open Accounts",         fmt(app.open_acc, "", "", 0)],
          ["Public Records",        fmt(app.pub_rec, "", "", 0)],
        ]);
      } else {
        twoCol([
          ["A1 — Working Capital / Total Assets",   fmt(app.a1,  "", "", 4)],
          ["A2 — Equity / Total Assets",            fmt(app.a2,  "", "", 4)],
          ["A3 — Operating Profit / Total Assets",  fmt(app.a3,  "", "", 4)],
          ["A4 — Current Assets / ST Liabilities",  fmt(app.a4,  "", "", 4)],
          ["A6 — Net Profit / Total Assets",        fmt(app.a6,  "", "", 4)],
          ["A7 — Total Liabilities / Total Assets", fmt(app.a7,  "", "", 4)],
          ["A9 — Cash Flow / Total Liabilities",    fmt(app.a9,  "", "", 4)],
          ["A19 — Retained Earnings / Total Assets",fmt(app.a19, "", "", 4)],
          ["A34 — ST Liabilities / Total Liab.",    fmt(app.a34, "", "", 4)],
          ["A36 — Cash / Total Assets",             fmt(app.a36, "", "", 4)],
          ["Operating Volatility (3Y)",             fmt(app.operating_volatility_3y, "", "", 4)],
          ["", ""],
        ]);
      }
      spacer();

      // ── 4. Final Decision ────────────────────────────────────────────────────
      section("Final Decision", decisionColor(app.final_decision || app.initial_decision));
      const finalDec = app.final_decision || app.initial_decision || "PENDING";
      row("Final Decision", finalDec.replace(/_/g, " "), true);

      if (app.manual_override) {
        row("Decided By",  app.overridden_by || "—");
        row("Decided On",  app.overridden_at
          ? new Date(app.overridden_at).toLocaleDateString("en-US", {
              day: "numeric", month: "long", year: "numeric"
            })
          : "—");
        // Reason — may be long, wrap it
        if (app.override_reason) {
          if (y > 260) { doc.addPage(); y = 20; }
          doc.setFillColor(35, 45, 65);
          doc.roundedRect(margin, y, col, 5, 0.8, 0.8, "F");
          doc.setTextColor(...C.muted);
          doc.setFontSize(7.5);
          doc.setFont("helvetica", "normal");
          doc.text("Decision Reason", margin + 3, y + 3.5);
          y += 7;
          const lines = doc.splitTextToSize(app.override_reason, col - 6);
          doc.setFillColor(28, 38, 58);
          doc.roundedRect(margin, y, col, lines.length * 4.5 + 3, 0.8, 0.8, "F");
          doc.setTextColor(...C.white);
          doc.setFontSize(7.5);
          doc.text(lines, margin + 3, y + 4);
          y += lines.length * 4.5 + 6;
        }
      } else {
        row("Decision Type", "AI Automated Decision");
      }
      spacer();

      // ── 5. Blockchain Audit ──────────────────────────────────────────────────
      if (app.blockchain_hash) {
        section("Blockchain Audit Trail", C.emerald);
        if (y > 260) { doc.addPage(); y = 20; }
        doc.setFillColor(28, 38, 58);
        doc.roundedRect(margin, y, col, 10, 0.8, 0.8, "F");
        doc.setTextColor(...C.muted);
        doc.setFontSize(6.5);
        doc.setFont("helvetica", "normal");
        doc.text("Blockchain Hash", margin + 3, y + 3.5);
        doc.setTextColor(...C.emerald);
        doc.setFont("helvetica", "bold");
        const hashLines = doc.splitTextToSize(app.blockchain_hash, col - 6);
        doc.text(hashLines, margin + 3, y + 7);
        y += 13;
        spacer();
      }

      // ── Footer ───────────────────────────────────────────────────────────────
      const pageCount = doc.internal.getNumberOfPages();
      for (let p = 1; p <= pageCount; p++) {
        doc.setPage(p);
        doc.setFillColor(...C.navy);
        doc.rect(0, 287, W, 10, "F");
        doc.setTextColor(...C.muted);
        doc.setFontSize(6.5);
        doc.setFont("helvetica", "normal");
        doc.text("CreditAI — Confidential Credit Risk Report. For internal bank use only.", margin, 293);
        doc.text(`Page ${p} of ${pageCount}`, W - margin, 293, { align: "right" });
      }

      // ── Save ─────────────────────────────────────────────────────────────────
      const filename = `CreditAI_${type}_${name.replace(/\s+/g, "_")}_#${app.id}.pdf`;
      doc.save(filename);
    } catch (err) {
      alert("PDF export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  return { exportPdf, exporting };
}