import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { fileUrl, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Search, Edit3, Trash2, Printer, FileText, UserCheck, UserX, Eye, FileSymlink, Hash, Clock } from "lucide-react";
import { toast } from "sonner";
import { useAuth, hasPerm } from "@/context/AuthContext";
import { durationLabel } from "@/lib/duration";

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

function DocPreviewModal({ open, onClose, staff }) {
  const [files, setFiles] = useState([]);
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!open || !staff) return;
    api.get(`/staff/${staff.id}/files`).then((r) => {
      setFiles(r.data || []);
      setActive(r.data?.[0] || null);
    });
  }, [open, staff]);

  if (!staff) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden" data-testid="doc-preview-modal">
        <DialogHeader>
          <DialogTitle className="font-display">{staff.full_name} — Documents</DialogTitle>
        </DialogHeader>
        {files.length === 0 ? (
          <div className="text-center text-slate-500 py-12">No documents uploaded yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 h-[70vh]">
            <div className="space-y-1 overflow-y-auto pr-2">
              {files.map((f) => (
                <button key={f.id} onClick={() => setActive(f)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${active?.id === f.id ? "bg-[#1a3c5a] text-white" : "bg-slate-50 hover:bg-slate-100"}`}
                        data-testid={`preview-tab-${f.doc_type}`}>
                  <div className="font-semibold truncate">{f.doc_type.replace("extra:", "")}</div>
                  <div className={`text-[10px] truncate ${active?.id === f.id ? "text-white/70" : "text-slate-500"}`}>{f.original_filename}</div>
                </button>
              ))}
            </div>
            <div className="bg-slate-50 rounded-lg overflow-hidden flex items-center justify-center">
              {active ? (
                active.content_type?.startsWith("image/") ? (
                  <img src={fileUrl(active.id)} alt="" className="max-h-full max-w-full object-contain" />
                ) : (
                  <iframe src={fileUrl(active.id)} title="doc" className="w-full h-full" />
                )
              ) : <div className="text-slate-400">Select a document</div>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function StaffRecords({ filter = "all" }) {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const [loading, setLoading] = useState(false);
  const [previewStaff, setPreviewStaff] = useState(null);
  const { user } = useAuth();

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filter !== "all") params.status = filter;
      if (branch !== "all") params.branch = branch;
      if (search) params.search = search;
      const { data } = await api.get("/staff", { params });
      setItems(data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filter, branch]);

  const onDelete = async (id) => {
    if (!hasPerm(user, "can_delete_staff")) { toast.error("Permission Not Granted: Contact Priyanshu Rajput"); return; }
    if (!window.confirm("Move this staff to Recycle Bin?")) return;
    try { await api.delete(`/staff/${id}`); toast.success("Moved to Recycle Bin"); load(); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const onToggleStatus = async (s) => {
    if (!hasPerm(user, "can_edit_staff")) { toast.error("Permission Not Granted: Contact Priyanshu Rajput"); return; }
    const newStatus = s.status === "active" ? "inactive" : "active";
    if (!window.confirm(`Mark ${s.full_name} as ${newStatus.toUpperCase()}?`)) return;
    try {
      await api.patch(`/staff/${s.id}`, { ...s, status: newStatus });
      toast.success(`Status changed to ${newStatus}`);
      load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const title = filter === "active" ? "Active Staff" : filter === "inactive" ? "Inactive Staff" : "All Staff Records";

  return (
    <div className="p-8 md:p-10 max-w-[1400px]" data-testid="staff-records-page">
      <div className="mb-8">
        <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Vault Directory</div>
        <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">{title}</h1>
      </div>

      <div className="vault-card p-4 mb-6 flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9 h-10" placeholder="Search by name…" value={search}
                 onChange={(e) => setSearch(e.target.value)}
                 onKeyDown={(e) => e.key === "Enter" && load()} data-testid="search-input" />
        </div>
        <Select value={branch} onValueChange={setBranch}>
          <SelectTrigger className="w-full md:w-48 h-10" data-testid="filter-branch"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Branches</SelectItem>
            <SelectItem value="Head">Head Branch</SelectItem>
            <SelectItem value="New">New Branch</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={load} className="bg-[#1a3c5a] hover:bg-[#112a40] h-10" data-testid="apply-filters">Apply</Button>
      </div>

      <div className="vault-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-left text-[11px] tracking-[0.18em] uppercase text-slate-600">
                <th className="p-4">Staff</th>
                <th className="p-4">Staff ID</th>
                <th className="p-4">Branch</th>
                <th className="p-4">Class</th>
                <th className="p-4">Status</th>
                <th className="p-4">Joining → Inactive</th>
                <th className="p-4">Docs</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan="8" className="p-8 text-center text-slate-400">Loading…</td></tr>}
              {!loading && items.length === 0 && (
                <tr><td colSpan="8" className="p-10 text-center text-slate-400">
                  No staff found. <Link to="/add-staff" className="text-[#1a3c5a] font-semibold underline">Add a new one</Link>.
                </td></tr>
              )}
              {items.map((s) => {
                const docCount = ["aadhaar","pan","passbook","marksheet"].filter((k) => s.documents?.[k]).length;
                const origDone = s.original_docs?.marksheet?.submitted ? 1 : 0;
                const isInactive = s.status === "inactive";
                const dur = isInactive ? durationLabel(s.joining_date, s.inactive_date)
                                       : durationLabel(s.joining_date, null);
                return (
                  <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50/50" data-testid={`staff-row-${s.id}`}>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center text-xs font-bold text-[#1a3c5a]">
                          {s.documents?.photo ? <img src={fileUrl(s.documents.photo)} alt="" className="w-full h-full object-cover" />
                            : (s.full_name || "?").slice(0,1).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-semibold text-[#0f172a]">{s.full_name}</div>
                          <div className="text-xs text-slate-500">{s.phone || s.email || "—"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <span className="vault-pill bg-[#1a3c5a] text-white"><Hash className="w-3 h-3" />{s.staff_code || "—"}</span>
                    </td>
                    <td className="p-4 text-slate-700">{s.branch}</td>
                    <td className="p-4 text-slate-700">{s.class_assigned || "—"}</td>
                    <td className="p-4">
                      <span className={`vault-pill ${s.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                        {s.status === "active" ? <UserCheck className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                        {cap(s.status)}
                      </span>
                    </td>
                    <td className="p-4 text-xs">
                      <div className="text-slate-700">{s.joining_date || "—"} → {isInactive ? (s.inactive_date?.slice(0,10) || "—") : <span className="text-emerald-600">present</span>}</div>
                      <div className="text-slate-500 mt-0.5 flex items-center gap-1"><Clock className="w-3 h-3" /> {dur}</div>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-1">
                        <span className="vault-pill bg-slate-100 text-slate-700"><FileText className="w-3 h-3" />Scan {docCount}/4</span>
                        <span className={`vault-pill ${origDone ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}><FileSymlink className="w-3 h-3" />Marksheet {origDone ? "✓" : "—"}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-1 flex-wrap">
                        <Button size="sm" variant="outline" onClick={() => setPreviewStaff(s)}
                                className="border-[#1a3c5a] text-[#1a3c5a] hover:bg-[#1a3c5a]/5"
                                data-testid={`preview-${s.id}`}>
                          <Eye className="w-4 h-4 mr-1" /> View Docs
                        </Button>
                        <Link to={`/add-staff/${s.id}`}>
                          <Button size="sm" variant="outline" data-testid={`edit-${s.id}`}>
                            <Edit3 className="w-4 h-4 mr-1" /> Edit
                          </Button>
                        </Link>
                        <Button size="sm" variant="outline"
                                onClick={() => onToggleStatus(s)}
                                className={s.status === "active" ? "border-rose-300 text-rose-600 hover:bg-rose-50" : "border-emerald-300 text-emerald-600 hover:bg-emerald-50"}
                                data-testid={`toggle-status-${s.id}`}>
                          {s.status === "active" ? <UserX className="w-4 h-4 mr-1" /> : <UserCheck className="w-4 h-4 mr-1" />}
                          {s.status === "active" ? "Inactive" : "Activate"}
                        </Button>
                        <Link to={`/receipt/${s.id}`} target="_blank" className="p-2 rounded-lg hover:bg-slate-100 text-slate-600" title="Print Receipt" data-testid={`print-${s.id}`}>
                          <Printer className="w-4 h-4" />
                        </Link>
                        <button onClick={() => onDelete(s.id)} className="p-2 rounded-lg hover:bg-rose-50 text-rose-600" title="Delete" data-testid={`delete-${s.id}`}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <DocPreviewModal open={!!previewStaff} onClose={() => setPreviewStaff(null)} staff={previewStaff} />
    </div>
  );
}
