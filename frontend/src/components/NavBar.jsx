import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, getDashboardPath } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

const ROLE_LABELS = {
  bank_employee: { label: "Bank Employee", color: "text-emerald-400", bg: "bg-emerald-50 border-emerald-100", dot: "bg-emerald-500" },
  loan_officer:  { label: "Loan Officer",  color: "text-emerald-400", bg: "bg-emerald-50 border-emerald-100", dot: "bg-emerald-500" },
  admin:         { label: "Admin",         color: "text-amber-700",   bg: "bg-amber-50 border-amber-100",     dot: "bg-amber-400"  },
};

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  return (
    <button
      onClick={toggleTheme}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="w-8 h-8 flex items-center justify-center rounded-lg
                 border border-slate-200 hover:border-emerald-300 bg-white
                 text-slate-400 hover:text-emerald-600 transition-all duration-200"
    >
      {isDark
        ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
        : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
      }
    </button>
  );
}

export default function NavBar({ title, accent = "emerald" }) {
  const { user, signOut } = useAuth();
  const navigate          = useNavigate();
  const roleInfo = ROLE_LABELS[user?.role] || ROLE_LABELS.bank_employee;
  const homePath = getDashboardPath(user?.role);
  const handleSignOut = () => { signOut(); navigate("/login", { replace: true }); };

  return (
    <nav className="border-b border-slate-200 bg-white px-6 py-3.5
                    flex items-center justify-between sticky top-0 z-10 shadow-sm">
      {/* Left */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate(homePath)} className="flex items-center gap-2 group">
          <div className="w-7 h-7 bg-emerald-600 rounded-lg flex items-center justify-center
                          group-hover:bg-emerald-500 transition-colors shadow shadow-emerald-200">
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <span className="text-slate-900 font-bold text-sm group-hover:text-emerald-600 transition-colors"
                style={{letterSpacing:'-0.025em'}}>
            CreditAI
          </span>
        </button>

        {title && (
          <>
            <span className="text-slate-300 text-sm">/</span>
            <span className="text-xs font-semibold text-emerald-600">{title}</span>
          </>
        )}
      </div>

      {/* Right */}
      <div className="flex items-center gap-2">
        <div className={`hidden sm:flex items-center gap-1.5 border rounded-full px-2.5 py-1 ${roleInfo.bg}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${roleInfo.dot}`} />
          <span className={`text-xs font-medium ${roleInfo.color}`} style={{fontFamily:"'IBM Plex Mono',monospace"}}>
            {roleInfo.label}
          </span>
        </div>

        <span className="text-slate-300 text-xs hidden md:block font-mono">{user?.username}</span>

        <ThemeToggle />

        <button
          onClick={handleSignOut}
          className="text-xs text-slate-500 hover:text-slate-800 border border-slate-200
                     hover:border-slate-300 px-3 py-1.5 rounded-lg transition-all bg-white hover:bg-slate-50"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
