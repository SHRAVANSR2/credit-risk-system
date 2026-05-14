import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import ProtectedRoute from "./components/ProtectedRoute";
import VoiceAssistant from "./components/VoiceAssistant";
import { VoiceProvider } from "./context/VoiceContext";

// Auth pages
import LoginPage  from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";

// Bank Employee pages
import EmployeeDashboard from "./pages/employee/EmployeeDashboard";
import IndividualPage    from "./pages/employee/IndividualPage";
import CorporatePage     from "./pages/employee/CorporatePage";

// Loan Officer pages
import OfficerDashboard  from "./pages/officer/OfficerDashboard";
import ApplicationDetail from "./pages/officer/ApplicationDetail";

// Admin pages
import AdminDashboard from "./pages/admin/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <VoiceProvider>
        <BrowserRouter>
          {/* Voice Assistant — persistent across all authenticated pages */}
          <VoiceAssistant />

          <Routes>
            {/* Public */}
            <Route path="/login"  element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            {/* Bank Employee */}
            <Route path="/employee/dashboard" element={
              <ProtectedRoute allowedRoles={["bank_employee"]}>
                <EmployeeDashboard />
              </ProtectedRoute>
            } />
            <Route path="/employee/individual" element={
              <ProtectedRoute allowedRoles={["bank_employee"]}>
                <IndividualPage />
              </ProtectedRoute>
            } />
            <Route path="/employee/corporate" element={
              <ProtectedRoute allowedRoles={["bank_employee"]}>
                <CorporatePage />
              </ProtectedRoute>
            } />

            {/* Loan Officer */}
            <Route path="/officer/dashboard" element={
              <ProtectedRoute allowedRoles={["loan_officer"]}>
                <OfficerDashboard />
              </ProtectedRoute>
            } />
            <Route path="/officer/application/:type/:id" element={
              <ProtectedRoute allowedRoles={["loan_officer"]}>
                <ApplicationDetail />
              </ProtectedRoute>
            } />

            {/* Admin */}
            <Route path="/admin/dashboard" element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            } />
            <Route path="/admin/users" element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <UserManagement />
              </ProtectedRoute>
            } />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </BrowserRouter>
        </VoiceProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}