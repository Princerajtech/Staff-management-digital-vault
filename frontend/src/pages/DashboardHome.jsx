import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { Users, FileCheck2, AlertTriangle, UserCheck, UserX, Archive, ArrowRight, FileSymlink } from "lucide-react";

const StatCard = ({ icon: Icon, label, value, accent, testid }) => (
  <div className="vault-card stat-card p-6" data-testid={testid}>
    <div className="flex items-start justify-between">
      <div>
        <div className="text-[11px] tracking-[0.25em] uppercase text-slate-500 font-semibold">{label}</div>
        <div className="font-display text-5xl font-black text-[#0f172a] mt-3">{value ?? "—"}</div>
      </div>
      <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: accent.bg, color: accent.fg }}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  </div>
);

export default function DashboardHome() {
  const [stats, setStats] = useState(null);
  useEffect(() => { api.get("/stats").then((r) => setStats(r.data)).catch(() => {}); }, []);

  return (
    <div className="p-8 md:p-10 max-w-[1400px]" data-testid="dashboard-home">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
        <div>
          <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Control Room</div>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Dashboard Overview</h1>
          <p className="text-slate-500 mt-2 max-w-xl">Real-time pulse of your school's staff vault.</p>
        </div>
        <Link to="/add-staff" className="inline-flex items-center gap-2 px-5 h-11 rounded-lg bg-[#1a3c5a] hover:bg-[#112a40] text-white text-sm font-semibold transition" data-testid="quick-add-staff">
          <Users className="w-4 h-4" /> Add New Staff
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatCard icon={Users} label="Total Staff" value={stats?.total_staff} accent={{ bg: "#eff6ff", fg: "#1a3c5a" }} testid="stat-total" />
        <StatCard icon={FileCheck2} label="Total Documents" value={stats?.total_documents} accent={{ bg: "#ecfeff", fg: "#0e7490" }} testid="stat-documents" />
        <Link to="/pending-docs" className="block" data-testid="stat-pending-link">
          <StatCard icon={AlertTriangle} label="Pending Submissions" value={stats?.pending} accent={{ bg: "#fef3c7", fg: "#b45309" }} testid="stat-pending" />
        </Link>
        <Link to="/issued-docs" className="block">
          <StatCard icon={FileSymlink} label="Issued Documents" value={stats?.issued} accent={{ bg: "#fce7f3", fg: "#be185d" }} testid="stat-issued" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link to="/records/active" className="vault-card p-6 group" data-testid="card-active">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><UserCheck className="w-5 h-5" /></div>
            <div className="text-sm font-semibold text-slate-700">Active Staff</div>
          </div>
          <div className="font-display text-3xl font-black mt-4">{stats?.active ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">Currently working</div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs text-[#1a3c5a] group-hover:gap-2 transition-all">View list <ArrowRight className="w-3 h-3" /></div>
        </Link>
        <Link to="/records/inactive" className="vault-card p-6 group" data-testid="card-inactive">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center"><UserX className="w-5 h-5" /></div>
            <div className="text-sm font-semibold text-slate-700">Inactive Staff</div>
          </div>
          <div className="font-display text-3xl font-black mt-4">{stats?.inactive ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">Have left the school</div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs text-[#1a3c5a] group-hover:gap-2 transition-all">View list <ArrowRight className="w-3 h-3" /></div>
        </Link>
        <Link to="/backup" className="vault-card p-6 group" data-testid="card-backup">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center"><Archive className="w-5 h-5" /></div>
            <div className="text-sm font-semibold text-slate-700">Data Backup</div>
          </div>
          <div className="font-display text-3xl font-black mt-4">ZIP</div>
          <div className="text-xs text-slate-500 mt-1">Branch-wise archives + per-staff PDF</div>
          <div className="mt-4 inline-flex items-center gap-1 text-xs text-[#1a3c5a] group-hover:gap-2 transition-all">Open backup <ArrowRight className="w-3 h-3" /></div>
        </Link>
      </div>

      <div className="mt-10 vault-card p-6">
        <div className="text-[11px] tracking-[0.25em] uppercase text-slate-500 font-semibold">System</div>
        <div className="mt-1 font-display text-xl font-bold">Vault Health</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
          <div className="flex items-center gap-3"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"/><span className="text-sm">Storage Online</span></div>
          <div className="flex items-center gap-3"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"/><span className="text-sm">Auth OK</span></div>
          <div className="flex items-center gap-3"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"/><span className="text-sm">DB Connected</span></div>
          <div className="flex items-center gap-3"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"/><span className="text-sm">{stats?.pending ?? 0} pending originals</span></div>
        </div>
      </div>
    </div>
  );
}
