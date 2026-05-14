import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signup } from "../services/api";
import { useAuth, getDashboardPath } from "../context/AuthContext";

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: "", color: "" };
  let score = 0;
  if (password.length >= 8)           score++;
  if (password.length >= 12)          score++;
  if (/[A-Z]/.test(password))         score++;
  if (/[0-9]/.test(password))         score++;
  if (/[^A-Za-z0-9]/.test(password))  score++;
  if (score <= 1) return { score, label: "Weak",      color: "bg-red-500",    text: "text-red-400"    };
  if (score <= 2) return { score, label: "Fair",      color: "bg-amber-500",  text: "text-amber-400"  };
  if (score <= 3) return { score, label: "Good",      color: "bg-yellow-400", text: "text-yellow-400" };
  if (score <= 4) return { score, label: "Strong",    color: "bg-emerald-500",text: "text-emerald-400"};
  return           { score, label: "Very Strong",     color: "bg-emerald-400",text: "text-emerald-300"};
}

function PasswordStrengthBar({ password }) {
  const { score, label, color, text } = getPasswordStrength(password);
  if (!password) return null;
  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={`h-1 flex-1 rounded-full transition-all duration-300 ${i <= score ? color : "bg-zinc-700"}`} />
        ))}
      </div>
      <p className={`text-xs ${text}`}>{label}</p>
    </div>
  );
}

const ROLES = [
  {
    value: "bank_employee",
    label: "Bank Employee",
    description: "Submit loan applications for credit assessment",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    ),
    accent: { bg: "bg-emerald-500/10", ring: "ring-emerald-500", text: "text-emerald-400", dot: "bg-emerald-400" },
  },
  {
    value: "loan_officer",
    label: "Loan Officer",
    description: "Review applications and override AI decisions",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    accent: { bg: "bg-emerald-500/10", ring: "ring-emerald-500", text: "text-emerald-400", dot: "bg-emerald-400" },
  },
  {
    value: "admin",
    label: "Administrator",
    description: "Manage users and oversee all system activity",
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
    accent: { bg: "bg-rose-500/10", ring: "ring-rose-500", text: "text-rose-400", dot: "bg-rose-400" },
  },
];

export default function SignupPage() {
  const { signIn }  = useAuth();
  const navigate    = useNavigate();

  const [form, setForm]       = useState({ username: "", email: "", password: "", confirm: "" });
  const [selectedRole, setSelectedRole] = useState("bank_employee");
  const [error, setError]     = useState("");
  const [loading, setLoading] = useState(false);

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const activeRole = ROLES.find((r) => r.value === selectedRole);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) { setError("Passwords do not match."); return; }
    const { score } = getPasswordStrength(form.password);
    if (score < 2) { setError("Please choose a stronger password."); return; }

    setLoading(true);
    try {
      const { data } = await signup({ username: form.username, email: form.email, password: form.password, role: selectedRole });
      const role = signIn(data.access_token, data.username, data.role);
      navigate(getDashboardPath(role), { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "Signup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10 relative">
      <div className="w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-3">
            <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span className="text-2xl font-bold text-white tracking-tight">CreditAI</span>
          </div>
          <p className="text-zinc-400 text-sm">Internal Bank Credit Risk System</p>
        </div>

        {/* Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-xl shadow-slate-100 shadow-2xl">
          <h2 className="text-xl font-semibold text-white mb-1">Create Account</h2>
          <p className="text-zinc-500 text-sm mb-6">Select your role within the bank</p>

          {/* Role Cards */}
          <div className="grid grid-cols-3 gap-2 mb-6">
            {ROLES.map((role) => {
              const active = selectedRole === role.value;
              return (
                <button
                  key={role.value}
                  type="button"
                  onClick={() => { setSelectedRole(role.value); setError(""); }}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-center transition-all
                    ${active
                      ? `${role.accent.bg} ring-1 ${role.accent.ring} border-transparent`
                      : "bg-zinc-800/50 border-zinc-700 hover:border-zinc-600 hover:bg-zinc-800"
                    }`}
                >
                  <span className={`transition-colors ${active ? role.accent.text : "text-zinc-500"}`}>
                    {role.icon}
                  </span>
                  <span className={`text-xs font-semibold leading-tight transition-colors ${active ? role.accent.text : "text-zinc-400"}`}>
                    {role.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active role description */}
          <div className={`flex items-start gap-2.5 ${activeRole.accent.bg} rounded-lg px-3 py-2.5 mb-6`}>
            <span className={`w-1.5 h-1.5 rounded-full mt-1 flex-shrink-0 ${activeRole.accent.dot}`} />
            <p className={`text-xs leading-relaxed ${activeRole.accent.text}`}>
              <span className="font-semibold">{activeRole.label}:</span> {activeRole.description}
            </p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg p-3 mb-4">
              {error}
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">Username</label>
              <input name="username" type="text" value={form.username} onChange={handle} required
                placeholder="employee_id"
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-4 py-2.5 text-sm
                           focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition placeholder:text-slate-300" />
            </div>

            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">Work Email</label>
              <input name="email" type="email" value={form.email} onChange={handle} required
                placeholder="name@bank.com"
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-4 py-2.5 text-sm
                           focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition placeholder:text-slate-300" />
            </div>

            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">Password</label>
              <input name="password" type="password" value={form.password} onChange={handle} required
                placeholder="min. 6 characters"
                className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-lg px-4 py-2.5 text-sm
                           focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition placeholder:text-slate-300" />
              <PasswordStrengthBar password={form.password} />
            </div>

            <div>
              <label className="block text-sm text-zinc-400 mb-1.5">Confirm Password</label>
              <input name="confirm" type="password" value={form.confirm} onChange={handle} required
                placeholder="repeat password"
                className={`w-full bg-zinc-800 border text-white rounded-lg px-4 py-2.5 text-sm
                            focus:outline-none focus:ring-1 transition placeholder:text-slate-300
                            ${form.confirm && form.confirm !== form.password
                              ? "border-red-500 focus:border-red-500 focus:ring-red-500"
                              : "border-zinc-700 focus:border-emerald-500 focus:ring-emerald-500"}`} />
              {form.confirm && form.confirm !== form.password && (
                <p className="text-red-400 text-xs mt-1">Passwords do not match</p>
              )}
            </div>

            <button type="submit" disabled={loading}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-900 disabled:text-emerald-700
                         text-white font-semibold py-2.5 rounded-lg text-sm transition mt-2">
              {loading ? "Creating account…" : "Create Account"}
            </button>
          </form>

          <p className="text-center text-zinc-500 text-sm mt-5">
            Already registered?{" "}
            <Link to="/login" className="text-emerald-400 hover:text-emerald-300">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}