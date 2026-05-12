import "@/index.css";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { BrandingProvider } from "@/context/BrandingContext";
import LoginPage from "@/pages/LoginPage";
import AppShell from "@/layout/AppShell";
import DashboardHome from "@/pages/DashboardHome";
import AddStaff from "@/pages/AddStaff";
import StaffRecords from "@/pages/StaffRecords";
import RecycleBin from "@/pages/RecycleBin";
import DataBackup from "@/pages/DataBackup";
import UserControl from "@/pages/UserControl";
import StaffReceipt from "@/pages/StaffReceipt";
import IssuedDocs from "@/pages/IssuedDocs";
import IssueReceipt from "@/pages/IssueReceipt";
import ActivityHistory from "@/pages/ActivityHistory";
import FormBuilder from "@/pages/FormBuilder";
import AdminSettings from "@/pages/AdminSettings";
import PendingDocs from "@/pages/PendingDocs";

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="h-screen flex items-center justify-center bg-slate-50"><div className="text-[#1a3c5a] text-sm tracking-widest">LOADING…</div></div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PrTechBadge() {
  return (
    <div className="pr-tech-badge" data-testid="pr-tech-badge" aria-hidden="true">
      <span className="dot" />
      <span>MADE WITH PR TECH SRIJAN</span>
    </div>
  );
}

function App() {
  return (
    <BrandingProvider>
      <AuthProvider>
        <BrowserRouter>
          <Toaster richColors position="top-right" />
          <PrTechBadge />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Protected><AppShell /></Protected>}>
              <Route index element={<DashboardHome />} />
              <Route path="add-staff" element={<AddStaff />} />
              <Route path="add-staff/:id" element={<AddStaff />} />
              <Route path="records" element={<StaffRecords filter="all" />} />
              <Route path="records/active" element={<StaffRecords filter="active" />} />
              <Route path="records/inactive" element={<StaffRecords filter="inactive" />} />
              <Route path="pending-docs" element={<PendingDocs />} />
              <Route path="recycle-bin" element={<RecycleBin />} />
              <Route path="backup" element={<DataBackup />} />
              <Route path="users" element={<UserControl />} />
              <Route path="issued-docs" element={<IssuedDocs />} />
              <Route path="activity" element={<ActivityHistory />} />
              <Route path="form-builder" element={<FormBuilder />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>
            <Route path="/receipt/:id" element={<Protected><StaffReceipt /></Protected>} />
            <Route path="/issue-receipt/:id" element={<Protected><IssueReceipt /></Protected>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </BrandingProvider>
  );
}

export default App;
