import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useVoiceContext } from "../../context/VoiceContext";
import { useNavigate } from "react-router-dom";
import NavBar from "../../components/NavBar";
import { AIDecisionBadge, OutcomeBadge, getFinalOutcome } from "../../components/StatusBadge";
import {
  getIndividualHistory, getCorporateHistory,
  overrideDecision, submitDecision, confirmDecision,
} from "../../services/api";

// ── Confirm AI Decision Modal (officer agrees with AI) ────────────────────────
function ConfirmModal({ app, onClose, onDone }) {
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState("");
  const isApprove = app.initial_decision === "AUTO_APPROVE";

  const handleConfirm = async () => {
    setSaving(true);
    setError("");
    try {
      const type = app.type === "Individual" ? "individual" : "corporate";
      await confirmDecision(type, app.id);
      onDone({ name: app.name, decision: isApprove ? "APPROVED" : "REJECTED", mode: "confirm" });
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to confirm decision.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl shadow-slate-200">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${isApprove ? "bg-emerald-500/20" : "bg-red-500/20"}`}>
          <span className="text-2xl">{isApprove ? "✓" : "✗"}</span>
        </div>
        <h2 className="text-white font-bold text-lg mb-1">Confirm AI Decision</h2>
        <p className="text-zinc-400 text-sm mb-6">
          You are confirming the AI's decision to{" "}
          <span className={`font-semibold ${isApprove ? "text-emerald-400" : "text-red-400"}`}>
            {isApprove ? "Approve" : "Reject"}
          </span>{" "}
          the application for <span className="text-white font-medium">{app.name}</span>.
          This will be saved as an <span className={`font-semibold ${isApprove ? "text-emerald-400" : "text-red-400"}`}>
            {isApprove ? "Auto Approved" : "Auto Rejected"}
          </span> decision.
        </p>

        {error && <p className="text-red-400 text-xs mb-3">{error}</p>}

        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-zinc-700 text-zinc-400
                       hover:border-zinc-500 text-sm font-medium transition">
            Cancel
          </button>
          <button onClick={handleConfirm} disabled={saving}
            className={`flex-1 py-2.5 rounded-xl text-white text-sm font-semibold transition disabled:opacity-50
              ${isApprove ? "bg-emerald-600 hover:bg-emerald-500" : "bg-red-600 hover:bg-red-500"}`}>
            {saving ? "Saving…" : `Confirm ${isApprove ? "Approval" : "Rejection"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Override / Manual-Decision Modal ─────────────────────────────────────────
function DecisionModal({ app, onClose, onDone }) {
  const isManual = app.initial_decision === "MANUAL_REVIEW";
  const [decision, setDecision] = useState(
    isManual ? "APPROVED" : app.initial_decision === "AUTO_APPROVE" ? "REJECTED" : "APPROVED"
  );
  const [reason,  setReason]  = useState("");
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState("");

  const handleSubmit = async () => {
    if (!reason.trim() || reason.trim().length < 10) {
      setError("Please provide a reason (at least 10 characters).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const type = app.type === "Individual" ? "individual" : "corporate";
      if (isManual) {
        await submitDecision({ application_id: app.id, application_type: type, decision, reason });
      } else {
        await overrideDecision(type, app.id, { application_id: app.id, application_type: type, decision, reason });
      }
      onDone({ name: app.name, decision, mode: isManual ? "manual" : "override" });
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to save decision.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl shadow-slate-200">
        <h2 className="text-white font-bold text-lg mb-1">
          {isManual ? "Make Decision" : "Override AI Decision"}
        </h2>
        <p className="text-zinc-400 text-sm mb-5">
          {isManual ? (
            <>Manual review required for <span className="text-white">{app.name}</span></>
          ) : (
            <>AI decided <span className={`font-semibold ${app.initial_decision === "AUTO_APPROVE" ? "text-emerald-400" : "text-red-400"}`}>
              {app.initial_decision === "AUTO_APPROVE" ? "Auto Approved" : "Auto Rejected"}
            </span> for <span className="text-white">{app.name}</span>. Select a different decision to override.</>
          )}
        </p>

        <p className="text-zinc-400 text-xs mb-2">Your decision</p>
        <div className="flex gap-3 mb-4">
          {["APPROVED", "REJECTED"].map(d => (
            <button key={d} onClick={() => setDecision(d)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition
                ${decision === d
                  ? d === "APPROVED"
                    ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-400"
                    : "bg-red-500/20 border-red-500/50 text-red-400"
                  : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-500"
                }`}>
              {d === "APPROVED" ? "✓ Approve" : "✗ Reject"}
            </button>
          ))}
        </div>

        <p className="text-zinc-400 text-xs mb-2">Reason <span className="text-red-400">*</span></p>
        <textarea
          value={reason}
          onChange={e => setReason(e.target.value)}
          rows={3}
          placeholder={isManual ? "Explain your approval/rejection decision…" : "Explain why you are overriding the AI decision…"}
          className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-sm rounded-xl
                     px-4 py-3 focus:outline-none focus:border-emerald-500 resize-none
                     placeholder:text-slate-300 mb-4"
        />

        {error && <p className="text-red-400 text-xs mb-3">{error}</p>}

        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-zinc-700 text-zinc-400
                       hover:border-zinc-500 text-sm font-medium transition">
            Cancel
          </button>
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500
                       text-white text-sm font-semibold transition disabled:opacity-50">
            {saving ? "Saving…" : isManual ? "Submit Decision" : "Override Decision"}
          </button>
        </div>
      </div>
    </div>
  );
}

const FILTERS = ["All", "Manual Review", "Auto Approved", "Auto Rejected", "Overridden"];

function StatCard({ label, value, color = "text-white", border = "border-zinc-800" }) {
  return (
    <div className={`bg-white border ${border} rounded-2xl p-5 shadow-sm`}>
      <p className="text-zinc-500 text-xs mb-2 uppercase tracking-wider font-mono">{label}</p>
      <p className={`text-2xl font-bold data-num ${color}`}>{value}</p>
    </div>
  );
}

function SortIcon({ active, dir }) {
  return (
    <span className="inline-flex flex-col gap-px ml-1.5 opacity-50 group-hover:opacity-100 transition-opacity">
      <svg className={`w-2.5 h-2.5 transition-colors ${active && dir === "asc" ? "text-emerald-400" : "text-zinc-600"}`} viewBox="0 0 10 6" fill="currentColor">
        <path d="M5 0L10 6H0L5 0Z"/>
      </svg>
      <svg className={`w-2.5 h-2.5 transition-colors ${active && dir === "desc" ? "text-emerald-400" : "text-zinc-600"}`} viewBox="0 0 10 6" fill="currentColor">
        <path d="M5 6L0 0H10L5 6Z"/>
      </svg>
    </span>
  );
}

export default function OfficerDashboard() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState([]);
  const [total,        setTotal]        = useState(0);
  const [skip,         setSkip]         = useState(0);
  const [loading,      setLoading]      = useState(true);
  const [filter,       setFilter]       = useState("All");
  const [search,       setSearch]       = useState("");
  const [modalApp,     setModalApp]     = useState(null);
  const [confirmApp,   setConfirmApp]   = useState(null);
  const [sortKey,      setSortKey]      = useState("created_at");
  const [sortDir,      setSortDir]      = useState("desc");

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir(key === "created_at" ? "desc" : "asc");
    }
  };

  const loadApplications = useCallback(async (currentSkip) => {
    setLoading(true);
    try {
      const [ind, corp] = await Promise.all([
        getIndividualHistory(currentSkip, 20),
        getCorporateHistory(currentSkip, 20),
      ]);
      const individual = (ind.data?.data  || []).map(r => ({ ...r, type: "Individual", name: r.applicant_name }));
      const corporate  = (corp.data?.data || []).map(r => ({ ...r, type: "Corporate",  name: r.company_name  }));
      setApplications([...individual, ...corporate].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      ));
      setTotal(Math.max(ind.data?.total || 0, corp.data?.total || 0));
    } catch { /* silently fail */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadApplications(skip); }, [skip, loadApplications]);

  const handleModalDone = async (result) => {
    setModalApp(null);
    setConfirmApp(null);
    await loadApplications(skip);
    if (result) {
      const label = result.decision === "APPROVED" ? "approved" : "rejected";
      const modeLabel = result.mode === "confirm" ? "confirmed" : result.mode === "override" ? "overridden" : "recorded";
      speakFeedback(`Decision ${modeLabel} — ${result.name}'s application has been ${label}.`);
    }
  };

  const stats = useMemo(() => ({
    total,
    pending: applications.filter(a => {
      const o = getFinalOutcome(a.initial_decision, a.final_decision, a.manual_override);
      return o === "AWAITING_REVIEW" || o === "AWAITING_CONFIRMATION";
    }).length,
    autoApproved: applications.filter(a => a.initial_decision === "AUTO_APPROVE" && a.final_decision === "APPROVED" && !a.manual_override).length,
    autoRejected: applications.filter(a => a.initial_decision === "AUTO_REJECT"  && a.final_decision === "REJECTED" && !a.manual_override).length,
    approved: applications.filter(a => (a.initial_decision === "MANUAL_REVIEW" || a.manual_override) && a.final_decision === "APPROVED").length,
    rejected: applications.filter(a => (a.initial_decision === "MANUAL_REVIEW" || a.manual_override) && a.final_decision === "REJECTED").length,
    overridden: applications.filter(a => a.manual_override).length,
  }), [applications, total]);

  const { setAppContext, speakFeedback } = useVoiceContext();
  // Push live dashboard stats into the Voice Assistant context
  useEffect(() => {
    setAppContext({
      _page: "officer_dashboard",
      total_applications: stats.total,
      auto_approved: stats.autoApproved,
      auto_rejected: stats.autoRejected,
      pending_review: stats.pending,
      manually_approved: stats.approved,
      manually_rejected: stats.rejected,
      overridden: stats.overridden,
      applications: applications.map(a => ({
        id: a.id,
        applicant: a.applicant_name || a.company_name,
        type: a.loan_type,
        ai_decision: a.initial_decision,
        final_status: a.final_decision,
        submitted: a.created_at,
      })),
    });
    return () => setAppContext(null);
  }, [stats, applications]);

  const filtered = useMemo(() => {
    let list = applications;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(a => a.name?.toLowerCase().includes(q) || String(a.id).includes(q));
    }
    switch (filter) {
      case "Manual Review": return list.filter(a => a.initial_decision === "MANUAL_REVIEW");
      case "Auto Approved": return list.filter(a => a.initial_decision === "AUTO_APPROVE" && !a.manual_override);
      case "Auto Rejected": return list.filter(a => a.initial_decision === "AUTO_REJECT"  && !a.manual_override);
      case "Overridden":    return list.filter(a => a.manual_override);
      default:
        return [...list].sort((a, b) => {
          const aPend = a.initial_decision === "MANUAL_REVIEW" && !a.final_decision;
          const bPend = b.initial_decision === "MANUAL_REVIEW" && !b.final_decision;
          if (aPend && !bPend) return -1;
          if (!aPend && bPend) return 1;
          return 0;
        });
    }
  }, [applications, filter, search]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "name":                   return dir * (a.name || "").localeCompare(b.name || "");
        case "credit_score":           return dir * ((a.credit_score ?? -1) - (b.credit_score ?? -1));
        case "probability_of_default": return dir * ((a.probability_of_default ?? -1) - (b.probability_of_default ?? -1));
        case "initial_decision": {
          const order = { AUTO_APPROVE: 0, MANUAL_REVIEW: 1, AUTO_REJECT: 2 };
          return dir * ((order[a.initial_decision] ?? 3) - (order[b.initial_decision] ?? 3));
        }
        case "final_status": {
          const rank = (app) => {
            if (!app.final_decision) return app.initial_decision === "MANUAL_REVIEW" ? 0 : 1;
            if (app.final_decision === "APPROVED") return 2;
            return 3;
          };
          return dir * (rank(a) - rank(b));
        }
        case "created_at":
        default: return dir * (new Date(a.created_at) - new Date(b.created_at));
      }
    });
  }, [filtered, sortKey, sortDir]);

  const goToDetail = (app) => {
    navigate(`/officer/application/${app.type === "Individual" ? "individual" : "corporate"}/${app.id}`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />

      <main className="max-w-7xl mx-auto px-6 py-10">

        {/* Header */}
        <div className="mb-8">
          <p className="text-emerald-400 text-sm font-semibold tracking-widest uppercase mb-2">Loan Officer Portal</p>
          <h1 className="text-3xl font-bold text-white mb-2">All Applications</h1>
          <p className="text-zinc-400 text-sm">Review and make decisions on all credit risk assessments across the bank.</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <StatCard label="Total Applications" value={stats.total} />
          <StatCard label="Pending Review"     value={stats.pending}    color="text-amber-400"   border="border-amber-500/20" />
          <StatCard label="Approved"           value={stats.approved}   color="text-emerald-400" border="border-emerald-500/20" />
          <StatCard label="Rejected"           value={stats.rejected}   color="text-red-400"     border="border-red-500/20" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
          <StatCard label="Auto Approved" value={stats.autoApproved} color="text-emerald-400" border="border-emerald-500/20" />
          <StatCard label="Auto Rejected" value={stats.autoRejected} color="text-red-400"     border="border-red-500/20" />
          <StatCard label="Overridden"    value={stats.overridden}   color="text-emerald-400"  border="border-emerald-500/20" />
        </div>

        {/* Pending banner */}
        {stats.pending > 0 && (
          <div className="mb-6 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-amber-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                </div>
                <div>
                  <p className="text-amber-400 font-semibold text-sm">
                    {stats.pending} application{stats.pending > 1 ? "s" : ""} need{stats.pending === 1 ? "s" : ""} your decision
                  </p>
                  <p className="text-zinc-400 text-xs mt-0.5">These are in the manual review range — your approval or rejection is required.</p>
                </div>
              </div>
              <button onClick={() => setFilter("Manual Review")}
                className="flex-shrink-0 px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold rounded-xl transition">
                View All →
              </button>
            </div>
          </div>
        )}

        {/* Filters + Search */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1 max-w-sm">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or ID…"
              className="w-full bg-white border border-slate-200 text-slate-900 rounded-xl
                         pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500
                         focus:ring-1 focus:ring-emerald-500 transition placeholder:text-slate-300"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {FILTERS.map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-xl text-xs font-medium border transition
                  ${filter === f
                    ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                    : "bg-zinc-900 border-zinc-700 text-zinc-400 hover:border-zinc-500"
                  }`}>
                {f}
                {f === "Manual Review" && stats.pending > 0 && (
                  <span className="ml-1.5 bg-amber-500 text-black text-xs font-bold rounded-full px-1.5 py-0.5">
                    {stats.pending}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="px-6 py-16 text-center text-zinc-500 text-sm animate-pulse">
              Loading applications…
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-16 text-center">
              {applications.length === 0 ? (
                // Truly empty — no applications in the system
                <div className="flex flex-col items-center gap-4">
                  <div className="w-16 h-16 bg-zinc-800 rounded-2xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0119 9.414V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-white font-semibold text-base mb-1">No applications yet</p>
                    <p className="text-zinc-400 text-sm max-w-xs mx-auto leading-relaxed">
                      Employees can submit individual and corporate loan assessments from the portal. They will appear here once submitted.
                    </p>
                  </div>
                </div>
              ) : (
                // Applications exist but none match search/filter
                <div className="flex flex-col items-center gap-3">
                  <div className="w-12 h-12 bg-zinc-800 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-zinc-300 font-medium text-sm mb-1">No applications match</p>
                    <p className="text-zinc-500 text-sm">Try a different search term or filter.</p>
                  </div>
                  {(search || filter !== "All") && (
                    <button
                      onClick={() => { setSearch(""); setFilter("All"); }}
                      className="mt-1 text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-500/30
                                 hover:border-emerald-500/60 px-3 py-1.5 rounded-lg transition">
                      Clear filters
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800">
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 select-none">ID</th>
                    {[
                      { key: "name",                   label: "Applicant / Company" },
                      { key: null,                     label: "Type"                },
                      { key: null,                     label: "Submitted By"        },
                      { key: "created_at",             label: "Date"               },
                      { key: "credit_score",           label: "AI Score"           },
                      { key: "probability_of_default", label: "PD %"               },
                      { key: "initial_decision",       label: "AI Decision"        },
                      { key: "final_status",           label: "Final Status"       },
                    ].map(({ key, label }) =>
                      key ? (
                        <th key={label} onClick={() => handleSort(key)}
                          className="group text-left text-zinc-500 font-medium px-6 py-3 cursor-pointer
                                     hover:text-zinc-300 select-none transition-colors whitespace-nowrap">
                          <span className="inline-flex items-center">
                            <span className={sortKey === key ? "text-emerald-300" : ""}>{label}</span>
                            <SortIcon active={sortKey === key} dir={sortDir} />
                          </span>
                        </th>
                      ) : (
                        <th key={label} className="text-left text-zinc-500 font-medium px-6 py-3 select-none whitespace-nowrap">
                          {label}
                        </th>
                      )
                    )}
                    <th className="text-left text-zinc-500 font-medium px-6 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((row) => {
                    const scoreColor =
                      row.credit_score > 8  ? "text-emerald-400" :
                      row.credit_score >= 3 ? "text-amber-400"   : "text-red-400";
                    const isManualPending = row.initial_decision === "MANUAL_REVIEW" && !row.final_decision;
                    const isAutoNotActed  = !row.manual_override && !row.final_decision
                                        && (row.initial_decision === "AUTO_APPROVE" || row.initial_decision === "AUTO_REJECT");
                    return (
                      <tr key={`${row.type}-${row.id}`}
                        className="border-b border-zinc-800/50 hover:bg-slate-50 cursor-pointer transition"
                        onClick={() => goToDetail(row)}>
                        <td className="px-6 py-4 text-zinc-500 font-mono">#{row.id}</td>
                        <td className="px-6 py-4 text-white font-medium">{row.name}</td>
                        <td className="px-6 py-4">
                          <span className={`text-xs px-2.5 py-1 rounded-full font-medium
                            ${row.type === "Individual"
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            }`}>
                            {row.type}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-zinc-400">{row.created_by || "—"}</td>
                        <td className="px-6 py-4 text-zinc-400">
                          {new Date(row.created_at).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className={`px-6 py-4 font-bold font-mono ${scoreColor}`}>
                          {row.credit_score != null ? row.credit_score.toFixed(2) : "—"}
                        </td>
                        <td className="px-6 py-4 text-zinc-300">
                          {row.probability_of_default != null ? `${(row.probability_of_default * 100).toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-6 py-4">
                          <AIDecisionBadge initial={row.initial_decision} small />
                        </td>
                        <td className="px-6 py-4">
                          <OutcomeBadge initial={row.initial_decision} finalDecision={row.final_decision} manualOverride={row.manual_override} small />
                        </td>
                        <td className="px-6 py-4" onClick={e => e.stopPropagation()}>
                          {isManualPending ? (
                            <button onClick={(e) => { e.stopPropagation(); setModalApp(row); }}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition
                                bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20">
                              Decide →
                            </button>
                          ) : isAutoNotActed ? (
                            <div className="flex gap-2" onClick={e => e.stopPropagation()}>
                              <button onClick={(e) => { e.stopPropagation(); setConfirmApp(row); }}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition
                                  bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20">
                                Confirm
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); setModalApp(row); }}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition
                                  bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20">
                                Override
                              </button>
                            </div>
                          ) : (
                            <span onClick={(e) => { e.stopPropagation(); goToDetail(row); }}
                              className="text-zinc-500 hover:text-emerald-400 transition text-xs font-medium cursor-pointer">
                              View →
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="px-6 py-3 border-t border-zinc-800 text-zinc-600 text-xs">
                Showing {sorted.length} of {total} applications
              </div>
              {Math.ceil(total / 20) > 1 && (
                <div className="flex items-center justify-between px-6 py-3 border-t border-zinc-800">
                  <p className="text-zinc-500 text-xs">Page {Math.floor(skip/20)+1} of {Math.ceil(total/20)}</p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setSkip(s => Math.max(0, s - 20))} disabled={skip === 0}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-400 text-xs disabled:opacity-40 hover:border-zinc-500 transition">← Prev</button>
                    <button onClick={() => setSkip(s => s + 20)} disabled={skip + 20 >= total}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-400 text-xs disabled:opacity-40 hover:border-zinc-500 transition">Next →</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {modalApp && (
        <DecisionModal app={modalApp} onClose={() => setModalApp(null)} onDone={handleModalDone} />
      )}
      {confirmApp && (
        <ConfirmModal app={confirmApp} onClose={() => setConfirmApp(null)} onDone={handleModalDone} />
      )}
    </div>
  );
}