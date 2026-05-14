import React, { createContext, useContext, useState, useEffect } from "react";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);

  // sessionStorage is automatically cleared when the browser tab is closed,
  // so every new browser session starts fresh and requires sign-in.
  // Within the same tab (hot reload, navigation) the session is preserved.
  useEffect(() => {
    const token    = sessionStorage.getItem("token");
    const username = sessionStorage.getItem("username");
    const role     = sessionStorage.getItem("role");
    if (token && username && role) {
      setUser({ token, username, role });
    }
    setLoading(false);
  }, []);

  /**
   * Called after a successful login or signup.
   * Stores token, username, and role in sessionStorage and state.
   * Returns the role so the caller can redirect to the correct dashboard.
   */
  const signIn = (token, username, role) => {
    sessionStorage.setItem("token",    token);
    sessionStorage.setItem("username", username);
    sessionStorage.setItem("role",     role);
    setUser({ token, username, role });
    return role;
  };

  const signOut = () => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("username");
    sessionStorage.removeItem("role");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, signIn, signOut, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

/**
 * Returns the dashboard path for a given role.
 * Used by LoginPage, SignupPage, and ProtectedRoute.
 */
export function getDashboardPath(role) {
  switch (role) {
    case "loan_officer": return "/officer/dashboard";
    case "admin":        return "/admin/dashboard";
    case "bank_employee":
    default:             return "/employee/dashboard";
  }
}