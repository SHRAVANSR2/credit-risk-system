import React, { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { login } from "../services/api";
import { useAuth, getDashboardPath } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export default function LoginPage() {
  const { signIn, user }      = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate               = useNavigate();
  const [searchParams]         = useSearchParams();
  const [form, setForm]        = useState({ username: "", password: "" });
  const [error, setError]      = useState("");
  const [loading, setLoading]  = useState(false);

  useEffect(() => {
    if (user) navigate(getDashboardPath(user.role), { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (searchParams.get("session") === "expired")
      setError("Your session has expired. Please sign in again.");
  }, [searchParams]);

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const { data } = await login(form);
      const role = signIn(data.access_token, data.username, data.role);
      navigate(getDashboardPath(role), { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed. Check your credentials.");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 relative overflow-hidden">
      {/* Subtle top bar accent */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400" />

      {/* Theme toggle */}
      <button
        onClick={toggleTheme}
        title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        className="fixed top-5 right-5 w-8 h-8 flex items-center justify-center rounded-lg
                   border border-slate-200 hover:border-emerald-300 bg-white
                   text-slate-400 hover:text-emerald-600 transition-all shadow-sm z-20"
      >
        {theme === "dark"
          ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
          : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>
        }
      </button>

      <div className="w-full max-w-sm fade-up">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-200">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-slate-900" style={{letterSpacing:'-0.04em'}}>CreditAI</span>
          </div>
          <p className="text-slate-400 text-xs font-mono tracking-widest uppercase">
            Internal Bank Credit Risk System
          </p>
        </div>

        {/* Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-xl shadow-slate-100">
          <h2 className="text-sm font-semibold text-slate-800 mb-6" style={{letterSpacing:'-0.01em'}}>
            Sign in to your account
          </h2>

          {error && (
            <div className={`text-xs rounded-lg p-3 mb-4 border font-mono ${
              searchParams.get("session") === "expired"
                ? "bg-amber-50 border-amber-200 text-amber-700"
                : "bg-red-50 border-red-200 text-red-600"
            }`}>{error}</div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-slate-400 uppercase tracking-wider mb-1.5">Username</label>
              <input
                name="username" type="text" value={form.username}
                onChange={handle} required
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-3.5 py-2.5 text-sm
                           focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20
                           transition placeholder:text-slate-300 font-mono"
                placeholder="employee_id"
              />
            </div>
            <div>
              <label className="block text-xs font-mono text-slate-400 uppercase tracking-wider mb-1.5">Password</label>
              <input
                name="password" type="password" value={form.password}
                onChange={handle} required
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-3.5 py-2.5 text-sm
                           focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20
                           transition placeholder:text-slate-300 font-mono"
                placeholder="••••••••"
              />
            </div>
            <button
              type="submit" disabled={loading}
              className="w-full bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700
                         disabled:bg-slate-100 disabled:text-slate-400
                         text-white font-semibold py-2.5 rounded-lg text-sm transition-all mt-1
                         shadow-sm shadow-emerald-200 hover:shadow-md hover:shadow-emerald-200"
            >
              {loading ? "Signing in…" : "Sign In"}
            </button>
          </form>

          <p className="text-center text-slate-400 text-xs mt-6 font-mono">
            No account?{" "}
            <Link to="/signup" className="text-emerald-600 hover:text-emerald-500 font-medium transition-colors">
              Request access
            </Link>
          </p>
        </div>

        <p className="text-center text-slate-300 text-xs mt-5 font-mono">
          Secured · Blockchain-backed · AI-powered
        </p>
      </div>
    </div>
  );
}
