import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth, getDashboardPath } from "../context/AuthContext";

/**
 * ProtectedRoute — guards a route by auth and optionally by role.
 *
 * Usage:
 *   // Auth only — any logged-in user
 *   <ProtectedRoute><SomePage /></ProtectedRoute>
 *
 *   // Role restricted
 *   <ProtectedRoute allowedRoles={["loan_officer", "admin"]}>
 *     <OfficerPage />
 *   </ProtectedRoute>
 */
export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  // Still rehydrating from localStorage
  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10"
              stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-zinc-400 text-sm animate-pulse">Loading…</span>
        </div>
      </div>
    );
  }

  // Not logged in → go to login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Logged in but wrong role → redirect to their own dashboard
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  return children;
}