import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function DashboardHome() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const cards = [
    {
      path: "/individual",
      icon: (
        <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
      label: "Individual Loan",
      type: "Personal",
      description: "Assess personal loan applicants using income, employment, and credit history data.",
      tags: ["LightGBM", "10 Features", "Scorecard"],
    },
    {
      path: "/corporate",
      icon: (
        <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
      label: "Corporate Loan",
      type: "Enterprise",
      description: "Evaluate corporate financial health using balance sheet ratios for enterprise scoring.",
      tags: ["LightGBM", "15 Features", "Altman-Z Style"],
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top accent stripe */}
      <div className="h-1 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" />

      {/* Nav */}
      <nav className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-emerald-600 rounded-lg flex items-center justify-center shadow shadow-emerald-200">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <span className="text-slate-900 font-bold text-sm" style={{letterSpacing:'-0.025em'}}>CreditAI</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-400 text-xs font-mono hidden sm:block">{user?.username}</span>
          <button
            onClick={signOut}
            className="text-xs text-slate-500 hover:text-slate-800 border border-slate-200
                       hover:border-slate-300 px-3 py-1.5 rounded-lg transition-all bg-white hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>
      </nav>

      {/* Main */}
      <main className="max-w-3xl mx-auto px-6 py-16">
        {/* Header */}
        <div className="mb-12 fade-up">
          <div className="inline-flex items-center gap-2 mb-5 px-3 py-1.5 rounded-full
                          bg-emerald-50 border border-emerald-100">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-emerald-700 text-xs font-mono font-medium tracking-widest uppercase">
              Credit Risk Portal
            </span>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-3" style={{letterSpacing:'-0.04em'}}>
            Select Assessment Type
          </h1>
          <p className="text-slate-500 text-sm leading-relaxed max-w-md">
            Welcome back,{" "}
            <span className="text-emerald-600 font-semibold">{user?.username}</span>.
            Choose the loan category to begin AI-powered credit risk evaluation.
          </p>
        </div>

        {/* Cards */}
        <div className="grid md:grid-cols-2 gap-5">
          {cards.map((card, i) => (
            <button
              key={card.path}
              onClick={() => navigate(card.path)}
              className={`group text-left bg-white border border-slate-200 rounded-2xl p-7
                         hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-50
                         transition-all duration-200 hover:-translate-y-0.5
                         fade-up fade-up-${i + 1}`}
            >
              {/* Icon */}
              <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl
                              flex items-center justify-center mb-5
                              group-hover:bg-emerald-100 group-hover:border-emerald-200 transition-all">
                {card.icon}
              </div>

              <div className="flex items-start justify-between mb-2">
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors"
                    style={{letterSpacing:'-0.02em'}}>
                  {card.label}
                </h3>
                <span className="text-xs text-slate-400 font-mono border border-slate-100 bg-slate-50 px-2 py-0.5 rounded-md ml-2 shrink-0">
                  {card.type}
                </span>
              </div>

              <p className="text-slate-400 text-xs leading-relaxed mb-5">{card.description}</p>

              <div className="flex flex-wrap gap-1.5 mb-5">
                {card.tags.map(tag => (
                  <span key={tag}
                        className="text-xs bg-slate-50 border border-slate-100 text-slate-500 px-2 py-0.5 rounded-md font-mono">
                    {tag}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-semibold
                              group-hover:gap-2.5 transition-all duration-200">
                Start Assessment
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-12 pt-6 border-t border-slate-100 flex items-center justify-between fade-up fade-up-3">
          <span className="text-slate-300 text-xs font-mono">CreditAI Risk Engine v2.0</span>
          <span className="text-slate-300 text-xs font-mono">Blockchain-backed · AI-powered</span>
        </div>
      </main>
    </div>
  );
}
