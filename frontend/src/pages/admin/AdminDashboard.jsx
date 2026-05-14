import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import NavBar from "../../components/NavBar";
import StatusBadge, { resolveStatus } from "../../components/StatusBadge";
import { getIndividualHistory, getCorporateHistory } from "../../services/api";
import { usePdfExport } from "../../hooks/usePdfExport";

function StatCard({ label, value, color = "text-white", border = "border-zinc-800", sub }) {
  return (
    <div className={`bg-white border ${border} rounded-2xl p-5 shadow-sm`}>
      <p className="text-zinc-500 text-xs mb-2 uppercase tracking-wider font-mono">{label}</p>
      <p className={`text-2xl font-bold data-num ${color}`}>{value}</p>
      {sub && <p className="text-zinc-600 text-xs mt-1 font-mono">{sub}</p>}
    </div>
  );
}

export default function AdminDashboard() {
  const navigate                     = useNavigate();
  const { exportPdf, exporting }     = usePdfExport();
  const [exportingId, setExportingId] = useState(null);
  const [applications, setApplications] = useState([]);
  const [total,        setTotal]        = useState(0);
  const [skip,         setSkip]         = useState(0);
  const [loading,      setLoading]      = useState(true);
  const [search,       setSearch]       = useState("");
  const [typeFilter,   setTypeFilter]   = useState("All");

  const loadApplications = useCallback(async (currentSkip) => {
    setLoading(true);
    try {
      const [ind, corp] = await Promise.all([
        getIndividualHistory(currentSkip, 20),
        getCorporateHistory(currentSkip, 20),
      ]);
      const individual = (ind.data?.data  || []).map(r => ({ ...r, type: "individual", displayType: "Individual", name: r.applicant_name }));
      const corporate  = (corp.data?.data || []).map(r => ({ ...r, type: "corporate",  displayType: "Corporate",  name: r.company_name  }));
      setApplications([...individual, ...corporate].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
      setTotal((ind.data?.total || 0) + (corp.data?.total || 0));
    } catch { /* silently fail */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadApplications(skip); }, [skip, loadApplications]);

  const stats = useMemo(() => ({
    total,
    individual:          applications.filter(a => a.type === "individual").length,
    corporate:           applications.filter(a => a.type === "corporate").length,
    manual:              applications.filter(a => a.initial_decision === "MANUAL_REVIEW" && !a.final_decision).length,
    approved:            applications.filter(a => a.final_decision === "APPROVED").length,
    rejected:            applications.filter(a => a.final_decision === "REJECTED").length,
    autoApproved:        applications.filter(a => a.initial_decision === "AUTO_APPROVE" && !a.manual_override).length,
    autoRejected:        applications.filter(a => a.initial_decision === "AUTO_REJECT"  && !a.manual_override).length,
    overridden:          applications.filter(a => { const w = a.initial_decision === "AUTO_APPROVE" || a.initial_decision === "AUTO_REJECT"; return a.manual_override && w; }).length,
    overriddenApproved:  applications.filter(a => { const w = a.initial_decision === "AUTO_APPROVE" || a.initial_decision === "AUTO_REJECT"; return a.manual_override && w && a.final_decision === "APPROVED"; }).length,
    overriddenRejected:  applications.filter(a => { const w = a.initial_decision === "AUTO_APPROVE" || a.initial_decision === "AUTO_REJECT"; return a.manual_override && w && a.final_decision === "REJECTED"; }).length,
  }), [applications, total]);

  const filtered = useMemo(() => {
    let list = applications;
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(a => a.name?.toLowerCase().includes(q) || String(a.id).includes(q) || a.created_by?.toLowerCase().includes(q));
    }
    if (typeFilter !== "All") list = list.filter(a => a.displayType === typeFilter);
    return list;
  }, [applications, search, typeFilter]);

  const handleExport = async (app) => {
    setExportingId(`${app.type}-${app.id}`);
    await exportPdf(app, app.type);
    setExportingId(null);
  };

  const exportCsv = () => {
    const headers = ["ID","Name","Type","Submitted By","Date","AI Score","PD%","Initial Decision","Final Decision","Overridden","Override By","Override Reason"];
    const rows = filtered.map(r => [
      r.id,
      `"${(r.name || "").replace(/"/g, "'")}"`,
      r.displayType,
      r.created_by || "",
      new Date(r.created_at).toLocaleDateString("en-US"),
      r.credit_score != null ? r.credit_score.toFixed(2) : "",
      r.probability_of_default != null ? `${(r.probability_of_default*100).toFixed(1)}%` : "",
      r.initial_decision || "",
      r.final_decision || "",
      r.manual_override ? "Yes" : "No",
      r.overridden_by || "",
      `"${(r.override_reason || "").replace(/"/g, "'")}"`
    ]);
    const csv = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url;
    a.download = `creditai_audit_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar />

      <main className="max-w-7xl mx-auto px-6 py-10">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <p className="text-amber-400 text-sm font-semibold tracking-widest uppercase mb-2">Admin Portal</p>
            <h1 className="text-3xl font-bold text-white mb-1">System Overview</h1>
            <p className="text-zinc-400 text-sm">Full audit log of all credit risk applications across the bank.</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={exportCsv}
              className="flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 border
                         border-zinc-700 text-zinc-300 text-sm font-medium px-4 py-2.5 rounded-xl transition">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Export CSV
            </button>
            <button onClick={() => navigate("/admin/users")}
              className="flex items-center gap-2 bg-amber-500/10 hover:bg-amber-500/20 border
                         border-amber-500/30 text-amber-400 text-sm font-medium px-4 py-2.5 rounded-xl transition">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              Manage Users
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-4">
          <StatCard label="Total Applications" value={stats.total} />
          <StatCard label="Individual Loans"   value={stats.individual}  color="text-emerald-400"    border="border-emerald-500/20" />
          <StatCard label="Corporate Loans"    value={stats.corporate}   color="text-emerald-400"  border="border-emerald-500/20" />
          <StatCard label="Pending Review"     value={stats.manual}      color="text-amber-400"   border="border-amber-500/20" />
          <StatCard label="Total Approved"     value={stats.approved}    color="text-emerald-400" border="border-emerald-500/20" sub="All sources" />
          <StatCard label="Total Rejected"     value={stats.rejected}    color="text-red-400"     border="border-red-500/20"     sub="All sources" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
          <StatCard label="Auto Approved"    value={stats.autoApproved} color="text-emerald-400" border="border-emerald-500/20" sub="Not overridden" />
          <StatCard label="Auto Rejected"    value={stats.autoRejected} color="text-red-400"     border="border-red-500/20"     sub="Not overridden" />
          <StatCard label="Officer Override" value={stats.overriddenApproved + stats.overriddenRejected} color="text-emerald-400" border="border-emerald-500/20" sub="AI decision changed" />
        </div>

        {/* Search + Filter */}
        <div className="flex flex-col sm:flex-row gap-4 mb-5">
          <div className="relative flex-1 max-w-sm">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, or submitted by…"
              className="w-full bg-white border border-slate-200 text-slate-900 rounded-xl
                         pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-amber-500
                         focus:ring-1 focus:ring-amber-500 transition placeholder:text-slate-300"
            />
          </div>
          <div className="flex gap-2">
            {["All", "Individual", "Corporate"].map(t => (
              <button key={t} onClick={() => setTypeFilter(t)}
                className={`px-4 py-2 rounded-xl text-xs font-medium border transition
                  ${typeFilter === t
                    ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                    : "bg-zinc-900 border-zinc-700 text-zinc-400 hover:border-zinc-500"
                  }`}>
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Audit Log Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
            <h2 className="text-white font-semibold">Complete Audit Log</h2>
            <span className="text-zinc-500 text-sm">{filtered.length} of {total} records</span>
          </div>

          {loading ? (
            <div className="px-6 py-16 text-center text-zinc-500 text-sm animate-pulse">
              Loading audit log…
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
                      No credit risk assessments have been submitted yet. Once employees start submitting applications from the portal, they will appear here.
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
                    <p className="text-zinc-300 font-medium text-sm mb-1">No records match</p>
                    <p className="text-zinc-500 text-sm">Try a different search term or type filter.</p>
                  </div>
                  {(search || typeFilter !== "All") && (
                    <button
                      onClick={() => { setSearch(""); setTypeFilter("All"); }}
                      className="mt-1 text-xs text-amber-400 hover:text-amber-300 border border-amber-500/30
                                 hover:border-amber-500/60 px-3 py-1.5 rounded-lg transition">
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
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">ID</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Name</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Type</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Submitted By</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Date</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Score</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">PD%</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Status</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Override By</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">Blockchain</th>
                    <th className="text-left text-zinc-500 font-medium px-4 py-3 text-xs">PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => {
                    const status = resolveStatus(row.initial_decision, row.final_decision, row.manual_override);
                    const scoreColor =
                      row.credit_score > 8  ? "text-emerald-400" :
                      row.credit_score >= 3 ? "text-amber-400"   : "text-red-400";
                    const rowKey    = `${row.type}-${row.id}`;
                    const isExporting = exportingId === rowKey;
                    return (
                      <tr key={rowKey} className="border-b border-zinc-800/40 hover:bg-zinc-800/20 transition">
                        <td className="px-4 py-3 text-zinc-500 font-mono text-xs">#{row.id}</td>
                        <td className="px-4 py-3 text-white font-medium text-xs max-w-[140px] truncate">{row.name}</td>
                        <td className="px-4 py-3">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium border
                            ${row.displayType === "Individual"
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            }`}>
                            {row.displayType}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-zinc-400 text-xs">{row.created_by || "—"}</td>
                        <td className="px-4 py-3 text-zinc-400 text-xs">
                          {new Date(row.created_at).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className={`px-4 py-3 font-bold font-mono text-xs ${scoreColor}`}>
                          {row.credit_score != null ? row.credit_score.toFixed(2) : "—"}
                        </td>
                        <td className="px-4 py-3 text-zinc-300 text-xs">
                          {row.probability_of_default != null ? `${(row.probability_of_default * 100).toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={status} small /></td>
                        <td className="px-4 py-3 text-zinc-400 text-xs">{row.overridden_by || "—"}</td>
                        <td className="px-4 py-3 text-xs">
                          {row.blockchain_hash
                            ? <span className="font-mono text-emerald-400 text-xs" title={row.blockchain_hash}>{row.blockchain_hash.slice(0, 10)}…</span>
                            : <span className="text-zinc-600">—</span>
                          }
                        </td>
                        <td className="px-4 py-3">
                          <button onClick={() => handleExport(row)} disabled={isExporting} title="Export PDF"
                            className="text-zinc-500 hover:text-amber-400 transition disabled:opacity-40">
                            {isExporting ? (
                              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                  d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                              </svg>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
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