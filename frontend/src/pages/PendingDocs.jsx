import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { fileUrl, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertTriangle, Search, Edit3, CheckCircle2, FileSymlink, Hash, Eye } from "lucide-react";
import { toast } from "sonner";

export default function PendingDocs() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ serial_no: "", notes: "" });

  const load = async () => {
    setLoading(true);
    try {
      const params = {};
      if (branch !== "all") params.branch = branch;
      const { data } = await api.get("/staff", { params });
      // pending = marksheet not submitted
      const pending = data.filter((s) => !s.original_docs?.marksheet?.submitted);
      const q = search.trim().toLowerCase();
      setItems(q ? pending.filter((s) => (s.full_name || "").toLowerCase().includes(q)) : pending);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [branch]);

  const openMark = (s) => {
    setEditing(s);
    setForm({ serial_no: s.original_docs?.marksheet?.serial_no || "", notes: s.original_docs?.marksheet?.notes || "" });
  };

  const submitMark = async () => {
    if (!editing) return;
    try {
      const payload = {
        ...editing,
        original_docs: { marksheet: { submitted: true, serial_no: form.serial_no, notes: form.notes } },
      };
      await api.patch(`/staff/${editing.id}`, payload);
      toast.success(`Marked as submitted for ${editing.full_name}`);
      setEditing(null);
      load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  return (
    <div className="p-8 md:p-10 max-w-[1300px]" data-testid="pending-docs-page">
      <div className="mb-8">
        <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Action Queue</div>
        <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Pending Documents</h1>
        <p className="text-slate-500 mt-2">Staff jinka original <strong>Marksheet</strong> abhi tak submit nahi hua hai.</p>
      </div>

      <div className="vault-card p-4 mb-6 flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9 h-10" placeholder="Search by name…" value={search}
                 onChange={(e) => setSearch(e.target.value)}
                 onKeyDown={(e) => e.key === "Enter" && load()} data-testid="pending-search" />
        </div>
        <Select value={branch} onValueChange={setBranch}>
          <SelectTrigger className="w-full md:w-48 h-10" data-testid="pending-branch"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Branches</SelectItem>
            <SelectItem value="Head">Head Branch</SelectItem>
            <SelectItem value="New">New Branch</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={load} className="bg-[#1a3c5a] hover:bg-[#112a40] h-10">Apply</Button>
      </div>

      {loading ? (
        <div className="vault-card p-10 text-center text-slate-400">Loading…</div>
      ) : items.length === 0 ? (
        <div className="vault-card p-12 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
          <div className="font-display text-xl font-bold text-emerald-700">All clear!</div>
          <div className="text-sm text-slate-500 mt-1">Sabhi staff ke marksheet originals submit ho chuke hain.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((s) => (
            <div key={s.id} className="vault-card p-5" data-testid={`pending-card-${s.id}`}>
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center text-sm font-bold text-[#1a3c5a]">
                  {s.documents?.photo ? <img src={fileUrl(s.documents.photo)} alt="" className="w-full h-full object-cover" />
                    : (s.full_name || "?").slice(0,1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-display font-bold text-lg truncate">{s.full_name}</div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"><Hash className="w-3 h-3" />{s.staff_code || s.id.slice(0,8)}</div>
                  <div className="text-xs text-slate-500 mt-1">{s.branch} · {s.class_assigned || "—"} · {s.phone || "—"}</div>
                </div>
              </div>
              <div className="mt-3 p-2 rounded bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-700">
                <AlertTriangle className="w-3.5 h-3.5" /> Marksheet original pending
              </div>
              <div className="flex gap-2 mt-3">
                <Button size="sm" onClick={() => openMark(s)} className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1" data-testid={`mark-submitted-${s.id}`}>
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Mark Submitted
                </Button>
                <Link to={`/add-staff/${s.id}`}>
                  <Button size="sm" variant="outline" data-testid={`edit-pending-${s.id}`}><Edit3 className="w-3.5 h-3.5" /></Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-display">Mark Marksheet as Submitted</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="text-sm">Staff: <strong>{editing.full_name}</strong> · <span className="text-slate-500">{editing.staff_code}</span></div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Serial / Roll No</div>
                <Input value={form.serial_no} onChange={(e) => setForm({ ...form, serial_no: e.target.value })} data-testid="mark-serial" />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">Notes (optional)</div>
                <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} data-testid="mark-notes" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={submitMark} className="bg-emerald-600 hover:bg-emerald-700" data-testid="confirm-mark">
              <CheckCircle2 className="w-4 h-4 mr-2" /> Confirm Submitted
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
