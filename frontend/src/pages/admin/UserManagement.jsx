import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import NavBar from "../../components/NavBar";
import { getUsers, updateUserRole, deactivateUser, activateUser } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

const ROLE_CONFIG = {
  bank_employee: { label: "Bank Employee", color: "text-emerald-400",   bg: "bg-emerald-500/10",   border: "border-emerald-500/20"   },
  loan_officer:  { label: "Loan Officer",  color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20" },
  admin:         { label: "Admin",         color: "text-amber-400",  bg: "bg-amber-500/10",  border: "border-amber-500/20"  },
};

function RoleBadge({ role }) {
  const cfg = ROLE_CONFIG[role] || ROLE_CONFIG.bank_employee;
  return (
    <span className={`inline-flex items-center text-xs px-2.5 py-1 rounded-full font-medium
                      border ${cfg.bg} ${cfg.color} ${cfg.border}`}>
      {cfg.label}
    </span>
  );
}

function ConfirmModal({ isOpen, message, onConfirm, onCancel, danger = false }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl">
        <p className="text-white text-sm font-medium mb-6 leading-relaxed">{message}</p>
        <div className="flex gap-3">
          <button onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl border border-zinc-700 text-zinc-400
                       hover:text-white text-sm transition">
            Cancel
          </button>
          <button onClick={onConfirm}
            className={`flex-1 py-2.5 rounded-xl text-white text-sm font-semibold transition
              ${danger ? "bg-red-600 hover:bg-red-500" : "bg-amber-600 hover:bg-amber-500"}`}>
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

export default function UserManagement() {
  const navigate       = useNavigate();
  const { user: me }   = useAuth();
  const [users,        setUsers]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [search,       setSearch]       = useState("");
  const [error,        setError]        = useState("");
  const [actionLoading, setActionLoading] = useState(null);

  // Confirm modal state
  const [confirm, setConfirm] = useState({ open: false, message: "", onConfirm: null, danger: false });

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    try {
      const { data } = await getUsers();
      setUsers(data);
    } catch {
      setError("Failed to load users.");
    } finally {
      setLoading(false);
    }
  }

  const showConfirm = (message, onConfirm, danger = false) => {
    setConfirm({ open: true, message, onConfirm, danger });
  };

  const handleRoleChange = (user, newRole) => {
    const cfg = ROLE_CONFIG[newRole];
    showConfirm(
      `Change ${user.username}'s role from "${ROLE_CONFIG[user.role]?.label}" to "${cfg?.label}"?`,
      async () => {
        setConfirm({ open: false });
        setActionLoading(user.id);
        try {
          const { data } = await updateUserRole(user.id, newRole);
          setUsers(prev => prev.map(u => u.id === user.id ? data : u));
        } catch (err) {
          setError(err.response?.data?.detail || "Failed to update role.");
        } finally {
          setActionLoading(null);
        }
      }
    );
  };

  const handleDeactivate = (user) => {
    showConfirm(
      `Deactivate ${user.username}? They will not be able to log in until reactivated.`,
      async () => {
        setConfirm({ open: false });
        setActionLoading(user.id);
        try {
          const { data } = await deactivateUser(user.id);
          setUsers(prev => prev.map(u => u.id === user.id ? data : u));
        } catch (err) {
          setError(err.response?.data?.detail || "Failed to deactivate user.");
        } finally {
          setActionLoading(null);
        }
      },
      true
    );
  };

  const handleActivate = async (user) => {
    setActionLoading(user.id);
    try {
      const { data } = await activateUser(user.id);
      setUsers(prev => prev.map(u => u.id === user.id ? data : u));
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to activate user.");
    } finally {
      setActionLoading(null);
    }
  };

  const filtered = users.filter(u => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const stats = {
    total:     users.length,
    employees: users.filter(u => u.role === "bank_employee").length,
    officers:  users.filter(u => u.role === "loan_officer").length,
    admins:    users.filter(u => u.role === "admin").length,
    inactive:  users.filter(u => !u.is_active).length,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <NavBar title="User Management" accent="amber" />

      <main className="max-w-6xl mx-auto px-6 py-10">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <button onClick={() => navigate("/admin/dashboard")}
              className="flex items-center gap-1 text-zinc-500 hover:text-zinc-300 text-xs mb-3 transition">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Dashboard
            </button>
            <h1 className="text-3xl font-bold text-white mb-1">User Management</h1>
            <p className="text-zinc-400 text-sm">Manage roles and access for all bank staff accounts.</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
          {[
            { label: "Total Users",     value: stats.total,     color: "text-white"        },
            { label: "Bank Employees",  value: stats.employees, color: "text-emerald-400"     },
            { label: "Loan Officers",   value: stats.officers,  color: "text-emerald-400"   },
            { label: "Admins",          value: stats.admins,    color: "text-amber-400"    },
            { label: "Inactive",        value: stats.inactive,  color: "text-zinc-500"    },
          ].map(s => (
            <div key={s.label} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <p className="text-zinc-500 text-xs mb-1">{s.label}</p>
              <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm
                          rounded-xl p-3 mb-5">
            {error}
            <button onClick={() => setError("")} className="ml-3 text-red-300 hover:text-white">✕</button>
          </div>
        )}

        {/* Search */}
        <div className="relative max-w-sm mb-5">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
            fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by username or email…"
            className="w-full bg-white border border-slate-200 text-slate-900 rounded-xl
                       pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-amber-500
                       focus:ring-1 focus:ring-amber-500 transition placeholder:text-slate-300"
          />
        </div>

        {/* Users Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="px-6 py-16 text-center text-zinc-500 text-sm animate-pulse">
              Loading users…
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-16 text-center text-zinc-400 text-sm">No users found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800">
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Username</th>
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Email</th>
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Current Role</th>
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Joined</th>
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Status</th>
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Change Role</th>
                    <th className="text-left text-zinc-500 font-medium px-6 py-3 text-xs">Access</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((u) => {
                    const isMe      = u.username === me?.username;
                    const isLoading = actionLoading === u.id;

                    return (
                      <tr key={u.id}
                        className={`border-b border-zinc-800/50 transition
                          ${!u.is_active ? "opacity-50" : "hover:bg-zinc-800/20"}`}>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="text-white font-medium">{u.username}</span>
                            {isMe && (
                              <span className="text-xs bg-amber-500/20 text-amber-400
                                               border border-amber-500/30 px-1.5 py-0.5 rounded-full">
                                You
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-zinc-400">{u.email}</td>
                        <td className="px-6 py-4"><RoleBadge role={u.role} /></td>
                        <td className="px-6 py-4 text-zinc-400 text-xs">
                          {new Date(u.created_at).toLocaleDateString("en-US", {
                            day: "numeric", month: "short", year: "numeric",
                          })}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`text-xs font-medium ${u.is_active ? "text-emerald-400" : "text-red-400"}`}>
                            {u.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        {/* Role selector */}
                        <td className="px-6 py-4">
                          {isMe ? (
                            <span className="text-zinc-600 text-xs">Cannot change own role</span>
                          ) : (
                            <select
                              value={u.role}
                              disabled={isLoading || !u.is_active}
                              onChange={(e) => handleRoleChange(u, e.target.value)}
                              className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs
                                         rounded-lg px-2 py-1.5 focus:outline-none focus:border-amber-500
                                         transition disabled:opacity-40 cursor-pointer"
                            >
                              <option value="bank_employee">Bank Employee</option>
                              <option value="loan_officer">Loan Officer</option>
                              <option value="admin">Admin</option>
                            </select>
                          )}
                        </td>

                        {/* Activate / Deactivate */}
                        <td className="px-6 py-4">
                          {isMe ? (
                            <span className="text-zinc-600 text-xs">—</span>
                          ) : isLoading ? (
                            <svg className="animate-spin w-4 h-4 text-zinc-400" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                            </svg>
                          ) : u.is_active ? (
                            <button
                              onClick={() => handleDeactivate(u)}
                              className="text-xs text-red-400 hover:text-red-300 border border-red-500/30
                                         hover:border-red-500/60 px-3 py-1.5 rounded-lg transition"
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              onClick={() => handleActivate(u)}
                              className="text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-500/30
                                         hover:border-emerald-500/60 px-3 py-1.5 rounded-lg transition"
                            >
                              Reactivate
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="px-6 py-3 border-t border-zinc-800 text-zinc-600 text-xs">
                {filtered.length} of {users.length} users
              </div>
            </div>
          )}
        </div>

        {/* Role guide */}
        <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h3 className="text-white font-semibold text-sm mb-4">Role Permissions Guide</h3>
          <div className="grid sm:grid-cols-3 gap-4 text-xs text-zinc-400">
            {Object.entries(ROLE_CONFIG).map(([role, cfg]) => (
              <div key={role} className={`rounded-xl border p-3 ${cfg.bg} ${cfg.border}`}>
                <p className={`font-bold mb-2 ${cfg.color}`}>{cfg.label}</p>
                <ul className="space-y-1">
                  {role === "bank_employee" && <>
                    <li>✓ Submit Individual &amp; Corporate applications</li>
                    <li>✓ View own submissions (no score)</li>
                    <li>✗ Cannot view other applications</li>
                    <li>✗ Cannot make decisions</li>
                  </>}
                  {role === "loan_officer" && <>
                    <li>✓ View all applications + full scores</li>
                    <li>✓ Approve / Reject manual reviews</li>
                    <li>✓ Override any AI decision with reason</li>
                    <li>✓ Export PDF reports</li>
                  </>}
                  {role === "admin" && <>
                    <li>✓ Full read access to everything</li>
                    <li>✓ Manage users &amp; roles</li>
                    <li>✓ Export PDF reports</li>
                    <li>✗ Cannot make loan decisions</li>
                  </>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Confirm modal */}
      <ConfirmModal
        isOpen={confirm.open}
        message={confirm.message}
        onConfirm={confirm.onConfirm}
        onCancel={() => setConfirm({ open: false })}
        danger={confirm.danger}
      />
    </div>
  );
}