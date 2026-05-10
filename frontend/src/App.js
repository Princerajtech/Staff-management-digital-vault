import "@/index.css";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import LoginPage from "@/pages/LoginPage";
import AppShell from "@/layout/AppShell";
import DashboardHome from "@/pages/DashboardHome";
import AddStaff from "@/pages/AddStaff";
import StaffRecords from "@/pages/StaffRecords";
import RecycleBin from "@/pages/RecycleBin";
import DataBackup from "@/pages/DataBackup";
import UserControl from "@/pages/UserControl";
import StaffReceipt from "@/pages/StaffReceipt";

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50">
        <div className="text-[#1a3c5a] text-sm tracking-widest">LOADING…</div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster richColors position="top-right" />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <Protected>
                <AppShell />
              </Protected>
            }
          >
            <Route index element={<DashboardHome />} />
            <Route path="add-staff" element={<AddStaff />} />
            <Route path="add-staff/:id" element={<AddStaff />} />
            <Route path="records" element={<StaffRecords filter="all" />} />
            <Route path="records/active" element={<StaffRecords filter="active" />} />
            <Route path="records/inactive" element={<StaffRecords filter="inactive" />} />
            <Route path="recycle-bin" element={<RecycleBin />} />
            <Route path="backup" element={<DataBackup />} />
            <Route path="users" element={<UserControl />} />
          </Route>
          <Route path="/receipt/:id" element={<Protected><StaffReceipt /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
