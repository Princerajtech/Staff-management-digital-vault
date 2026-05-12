import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth, hasPerm } from "@/context/AuthContext";
import { useBranding, logoUrl } from "@/context/BrandingContext";
import { ShieldCheck, LayoutDashboard, UserPlus, Users, UserCheck, UserX, Archive, Trash2, KeySquare, LogOut, BadgeCheck, FileSymlink, History, SlidersHorizontal, Settings as SettingsIcon, AlertTriangle } from "lucide-react";

const allItems = [
  { to: "/", end: true, label: "Dashboard", icon: LayoutDashboard, testid: "nav-dashboard", perm: null },
  { to: "/add-staff", label: "Add Staff", icon: UserPlus, testid: "nav-add-staff", perm: "can_add_staff" },
  { to: "/records", label: "Staff Records", icon: Users, testid: "nav-records", perm: "can_view_records" },
  { to: "/records/active", label: "Active Staff", icon: UserCheck, testid: "nav-active", perm: "can_view_records" },
  { to: "/records/inactive", label: "Inactive Staff", icon: UserX, testid: "nav-inactive", perm: "can_view_records" },
  { to: "/pending-docs", label: "Pending Docs", icon: AlertTriangle, testid: "nav-pending", perm: "can_view_records" },
  { to: "/issued-docs", label: "Issued Docs", icon: FileSymlink, testid: "nav-issued", perm: "can_issue_docs" },
  { to: "/backup", label: "Data Backup", icon: Archive, testid: "nav-backup", perm: "can_backup" },
  { to: "/recycle-bin", label: "Recycle Bin", icon: Trash2, testid: "nav-recycle", perm: "can_restore" },
  { to: "/users", label: "User Control", icon: KeySquare, testid: "nav-users", perm: "can_manage_users", adminOnly: true },
  { to: "/activity", label: "Activity History", icon: History, testid: "nav-activity", perm: "can_view_activity", adminOnly: true },
  { to: "/form-builder", label: "Form Builder", icon: SlidersHorizontal, testid: "nav-form-builder", perm: null, adminOnly: true },
  { to: "/settings", label: "Control Panel", icon: SettingsIcon, testid: "nav-settings", perm: null, adminOnly: true },
];

export default function AppShell() {
  const { user, logout } = useAuth();
  const { brand } = useBranding();
  const nav = useNavigate();
  const logo = logoUrl(brand.school_logo_file_id);
  const items = allItems.filter((it) => {
    if (it.adminOnly) return user?.role === "admin";
    if (!it.perm) return true;
    return hasPerm(user, it.perm);
  });

  return (
    <div className="min-h-screen bg-[#f5f7fa]">
      <aside className="fixed left-0 top-0 h-screen w-[260px] text-white flex flex-col z-30"
             style={{ background: "linear-gradient(180deg, #1a3c5a 0%, #0e2236 100%)" }}
             data-testid="sidebar">
        <div className="p-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 backdrop-blur flex items-center justify-center overflow-hidden">
              {logo ? <img src={logo} alt="logo" className="w-full h-full object-contain p-1" data-testid="sidebar-logo" />
                : <ShieldCheck className="w-6 h-6 text-amber-300" />}
            </div>
            <div className="min-w-0">
              <div className="text-[10px] tracking-[0.25em] uppercase text-amber-200/80 truncate">{brand.school_name || "Gardenia"}</div>
              <div className="font-display font-extrabold text-lg leading-tight truncate" data-testid="sidebar-school-name">{brand.school_tagline || "Digital Vault"}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <div className="px-3 mt-3 mb-2 text-[10px] tracking-[0.3em] uppercase text-white/40">Workspace</div>
          {items.map(({ to, end, label, icon: Icon, testid }) => (
            <NavLink key={to} to={to} end={end}
                     className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                     data-testid={testid}>
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-amber-400/20 border border-amber-300/40 flex items-center justify-center">
              <BadgeCheck className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{user?.name}</div>
              <div className="text-[11px] text-white/50 truncate uppercase tracking-wider">{user?.role}</div>
            </div>
          </div>
          <button onClick={async () => { await logout(); nav("/login"); }}
                  className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-sm transition"
                  data-testid="logout-btn">
            <LogOut className="w-4 h-4" /> Logout
          </button>
          <div className="mt-3 text-[9px] text-white/35 text-center tracking-[0.25em]">PR TECH SRIJAN</div>
        </div>
      </aside>

      <main className="ml-[260px] min-h-screen overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
