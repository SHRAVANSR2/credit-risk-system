import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useVoiceContext } from "../../context/VoiceContext";
import { useNavigate } from "react-router-dom";
import NavBar from "../../components/NavBar";
import { AIDecisionBadge, OutcomeBadge, getFinalOutcome } from "../../components/StatusBadge";
import { getIndividualHistory, getCorporateHistory } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

function StatCard({ label, value, color = "text-white", accent }) {
  return (
    <div className="bg-zinc-900 rounded-2xl p-5 border border-zinc-800 relative overflow-hidden">
      {accent && <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${accent}`} />}
      <p className="text-zinc-400 text-xs font-medium mb-2">{label}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

export default function EmployeeDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState([]);
  const [total,       setTotal]       = useState(0);
  const [skip,        setSkip]        = useState(0);
  const [loading,     setLoading]     = useState(true);

  const loadSubmissions = useCallback(async (currentSkip) => {
    setLoading(true);
    try {
      const [ind, corp] = await Promise.all([getIndividualHistory(currentSkip, 20), getCorporateHistory(currentSkip, 20)]);
      const individual = (ind.data?.data  || []).map(r => ({ ...r, type: "Individual", name: r.applicant_name }));
      const corporate  = (corp.data?.data || []).map(r => ({ ...r, type: "Corporate",  name: r.company_name  }));
      setSubmissions([...individual, ...corporate].sort((a,b) => new Date(b.created_at)-new Date(a.created_at)));
      setTotal(Math.max(ind.data?.total || 0, corp.data?.total || 0));
    } catch {}
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadSubmissions(skip); }, [skip, loadSubmissions]);

  const stats = useMemo(() => ({
    total,
    // Auto Approved = AI said AUTO_APPROVE AND officer confirmed (final_decision set, no manual override)
    aiApproved: submissions.filter(s => s.initial_decision === "AUTO_APPROVE" && s.final_decision === "APPROVED" && !s.manual_override).length,
    // Auto Rejected = AI said AUTO_REJECT AND officer confirmed (final_decision set, no manual override)
    aiRejected: submissions.filter(s => s.initial_decision === "AUTO_REJECT"  && s.final_decision === "REJECTED" && !s.manual_override).length,
    // Pending = awaiting officer action (manual review OR auto decisions not yet confirmed/overridden)
    pending:    submissions.filter(s => {
                  const o = getFinalOutcome(s.initial_decision, s.final_decision, s.manual_override);
                  return o === "AWAITING_REVIEW" || o === "AWAITING_CONFIRMATION";
                }).length,
    // Approved = manual review approved OR overridden to approved by officer
    approved:   submissions.filter(s => (s.initial_decision === "MANUAL_REVIEW" || s.manual_override) && s.final_decision === "APPROVED").length,
    // Rejected = manual review rejected OR overridden to rejected by officer
    rejected:   submissions.filter(s => (s.initial_decision === "MANUAL_REVIEW" || s.manual_override) && s.final_decision === "REJECTED").length,
  }), [submissions]);

  const { setAppContext } = useVoiceContext();
  // Push live dashboard stats into the Voice Assistant context
  useEffect(() => {
    setAppContext({
      _page: "employee_dashboard",
      total_applications: stats.total,
      auto_approved: stats.aiApproved,
      auto_rejected: stats.aiRejected,
      pending_review: stats.pending,
      manually_approved: stats.approved,
      manually_rejected: stats.rejected,
      submissions: submissions.map(s => ({
        id: s.id,
        applicant: s.applicant_name || s.company_name,
        type: s.loan_type,
        ai_decision: s.initial_decision,
        final_status: s.final_decision,
        submitted: s.created_at,
      })),
    });
    return () => setAppContext(null);
  }, [stats, submissions]);

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />

      <main className="max-w-6xl mx-auto px-6 py-10">

        {/* Welcome header */}
        <div className="mb-10">
          <p className="text-emerald-400 text-sm font-semibold uppercase tracking-widest mb-2">Bank Employee Portal</p>
          <h1 className="text-3xl font-bold text-white mb-1">
            Welcome back, <span className="grad-text">{user?.username}</span> 👋
          </h1>
          <p className="text-zinc-400">Start a new credit assessment or review your recent submissions.</p>
        </div>

        {/* Assessment CTA cards */}
        <div className="grid md:grid-cols-2 gap-5 mb-10">
          {[
            {
              path: "/employee/individual",
              title: "Individual Loan",
              desc: "Assess credit risk for personal loan applicants using income, employment, and credit history.",
              tags: ["LightGBM", "11 Features", "Scorecard"],
              gradient: "from-emerald-500 to-emerald-500",
              iconBg: "bg-emerald-50 border-emerald-100",
              iconColor: "text-emerald-600",
              hoverBorder: "hover:border-emerald-300",
              hoverShadow: "hover:shadow-emerald-100",
              ctaColor: "text-emerald-600",
              icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>,
            },
            {
              path: "/employee/corporate",
              title: "Corporate Loan",
              desc: "Evaluate corporate financial health using balance sheet ratios for enterprise loan risk scoring.",
              tags: ["LightGBM", "12 Features", "Altman-Z Style"],
              gradient: "from-emerald-500 to-emerald-500",
              iconBg: "bg-emerald-50 border-emerald-100",
              iconColor: "text-emerald-600",
              hoverBorder: "hover:border-emerald-300",
              hoverShadow: "hover:shadow-emerald-100",
              ctaColor: "text-emerald-600",
              icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>,
            }
          ].map(card => (
            <button key={card.path} onClick={() => navigate(card.path)}
              className={`group text-left bg-white rounded-2xl p-7 border border-slate-200 ${card.hoverBorder} hover:shadow-lg hover:shadow-slate-100 transition-all duration-300 hover:-translate-y-1 relative overflow-hidden`}>
              <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${card.gradient} opacity-0 group-hover:opacity-100 transition-opacity`} />
              <div className={`w-14 h-14 ${card.iconBg} border rounded-2xl flex items-center justify-center mb-5 ${card.iconColor}`}>
                {card.icon}
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{card.title}</h3>
              <p className="text-zinc-400 text-sm leading-relaxed mb-5">{card.desc}</p>
              <div className="flex flex-wrap gap-2 mb-5">
                {card.tags.map(t => (
                  <span key={t} className="text-xs bg-zinc-800 text-zinc-400 px-2.5 py-1 rounded-full">{t}</span>
                ))}
              </div>
              <div className={`flex items-center gap-1.5 text-sm font-semibold ${card.ctaColor} group-hover:gap-2.5 transition-all`}>
                Start Assessment
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
              </div>
            </button>
          ))}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 md:grid-cols-6 gap-4 mb-8">
          <StatCard label="Total"         value={stats.total}      accent="from-zinc-400 to-zinc-500" />
          <StatCard label="Auto Approved" value={stats.aiApproved} color="text-emerald-400" accent="from-emerald-400 to-emerald-400" />
          <StatCard label="Auto Rejected" value={stats.aiRejected} color="text-red-400"     accent="from-red-400 to-rose-400" />
          <StatCard label="Pending"       value={stats.pending}    color="text-amber-400"   accent="from-amber-400 to-orange-400" />
          <StatCard label="Approved"      value={stats.approved}   color="text-emerald-400" accent="from-emerald-500 to-emerald-500" />
          <StatCard label="Rejected"      value={stats.rejected}   color="text-red-400"     accent="from-red-500 to-orange-500" />
        </div>

        {/* Submissions table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-zinc-800 flex items-center justify-between">
            <div>
              <h2 className="text-white font-bold text-lg">My Submissions</h2>
              <p className="text-zinc-500 text-sm">{total} total applications</p>
            </div>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center">
              <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-zinc-500 text-sm">Loading submissions…</p>
            </div>
          ) : submissions.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="w-14 h-14 bg-zinc-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <svg className="w-7 h-7 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              </div>
              <p className="text-zinc-400 font-semibold mb-1">No submissions yet</p>
              <p className="text-zinc-500 text-sm">Start a new assessment above to get going.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800">
                    {["ID", "Applicant / Company", "Type", "Submitted", "AI Decision", "Final Status"].map(h => (
                      <th key={h} className="text-left text-zinc-500 font-medium text-xs px-6 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {submissions.map(row => (
                    <tr key={`${row.type}-${row.id}`} className="row-hover transition">
                      <td className="px-6 py-4 text-zinc-500 font-mono text-xs">{row.id}</td>
                      <td className="px-6 py-4 text-white font-semibold">{row.name}</td>
                      <td className="px-6 py-4">
                        <span className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${
                          row.type === "Individual"
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        }`}>{row.type}</span>
                      </td>
                      <td className="px-6 py-4 text-zinc-400 text-xs">
                        {new Date(row.created_at).toLocaleDateString("en-US", { day:"numeric", month:"short", year:"numeric" })}
                      </td>
                      <td className="px-6 py-4"><AIDecisionBadge initial={row.initial_decision} small /></td>
                      <td className="px-6 py-4"><OutcomeBadge initial={row.initial_decision} finalDecision={row.final_decision} manualOverride={row.manual_override} small /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {Math.ceil(total / 20) > 1 && (
                <div className="flex items-center justify-between px-6 py-3 border-t border-zinc-800">
                  <p className="text-zinc-500 text-xs">Showing {skip + 1}–{Math.min(skip + 20, total)} of {total}</p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setSkip(s => Math.max(0, s - 20))} disabled={skip === 0}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-400 text-xs disabled:opacity-40 hover:border-zinc-500 transition">← Prev</button>
                    <span className="text-zinc-400 text-xs">Page {Math.floor(skip/20)+1} of {Math.ceil(total/20)}</span>
                    <button onClick={() => setSkip(s => s + 20)} disabled={skip + 20 >= total}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-400 text-xs disabled:opacity-40 hover:border-zinc-500 transition">Next →</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}