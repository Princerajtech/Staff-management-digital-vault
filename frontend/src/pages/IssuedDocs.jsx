import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FileSymlink, ArrowDownLeft, Clock, Printer, FilePlus, Calendar } from "lucide-react";
import { toast } from "sonner";
import { useAuth, hasPerm } from "@/context/AuthContext";

const DOC_TYPES = ["aadhaar", "pan", "passbook", "marksheet", "other"];

function availableDocs(staff) {
  if (!staff) return [];
  // Only marksheet is tracked as original-submitted; expand here if more originals added later.
  const out = [];
  if (staff.original_docs?.marksheet?.submitted) out.push("marksheet");
  return out;
}

function durationFrom(iso) {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  const days = Math.floor(ms / (24*60*60*1000));
  if (days <= 0) {
    const hours = Math.floor(ms / (60*60*1000));
    return `${hours} hr`;
  }
  return `${days} day${days > 1 ? "s" : ""}`;
}

export default function IssuedDocs() {
  const { user } = useAuth();
  const [active, setActive] = useState([]);
  const [returned, setReturned] = useState([]);
  const [staffOpts, setStaffOpts] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ staff_id: "", doc_type: "", reason: "", expected_return: "", notes: "" });

  const load = async () => {
    try {
      const [a, r] = await Promise.all([
        api.get("/issued-docs", { params: { returned: false } }),
        api.get("/issued-docs", { params: { returned: true } }),
      ]);
      setActive(a.data); setReturned(r.data);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  useEffect(() => {
    load();
    api.get("/staff").then((r) => setStaffOpts(r.data || [])).catch(() => {});
  }, []);

  const selectedStaff = staffOpts.find((s) => s.id === form.staff_id);
  const allowedDocs = availableDocs(selectedStaff);

  const onIssue = async () => {
    if (!form.staff_id || !form.reason || !form.expected_return) {
      toast.error("Staff, reason and expected return required"); return;
    }
    if (allowedDocs.length === 0) {
      toast.error("This staff has not submitted any original documents — nothing to issue.");
      return;
    }
    if (!allowedDocs.includes(form.doc_type)) {
      toast.error("Select a document from the available list."); return;
    }
    try {
      const { data } = await api.post("/issued-docs", form);
      toast.success("Document issued — receipt ready");
      setOpen(false);
      resetForm();
      load();
      window.open(`/issue-receipt/${data.id}`, "_blank");
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const resetForm = () => setForm({ staff_id: "", doc_type: "", reason: "", expected_return: "", notes: "" });

  const onReturn = async (id) => {
    if (!hasPerm(user, "can_issue_docs")) { toast.error("Permission Not Granted: Contact Priyanshu Rajput"); return; }
    if (!window.confirm("Mark as returned?")) return;
    try {
      await api.post(`/issued-docs/${id}/return`);
      toast.success("Returned — receipt ready");
      load();
      window.open(`/issue-receipt/${id}`, "_blank");
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const Card = ({ rec, isActive }) => (
    <div className={`vault-card p-5 ${isActive ? "" : "opacity-90"}`} data-testid={`issued-${rec.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <FileSymlink className="w-4 h-4 text-[#1a3c5a]" />
            <div className="font-display font-bold text-lg">{rec.staff_name}</div>
            <span className="vault-pill bg-indigo-50 text-indigo-700">{rec.doc_type}</span>
          </div>
          <div className="text-sm text-slate-600 mt-1"><strong>Reason:</strong> {rec.reason}</div>
          {rec.notes && <div className="text-xs text-slate-500 mt-1">{rec.notes}</div>}
          <div className="grid grid-cols-2 gap-3 mt-3 text-xs">
            <div><span className="text-slate-500">Issued:</span> <span className="font-semibold">{(rec.issued_at || "").slice(0,10)}</span></div>
            <div><span className="text-slate-500">Expected:</span> <span className="font-semibold">{rec.expected_return}</span></div>
            {rec.returned ? (
              <div className="col-span-2"><span className="text-slate-500">Returned:</span> <span className="font-semibold text-emerald-700">{(rec.returned_at || "").slice(0,10)}</span></div>
            ) : (
              <div className="col-span-2 flex items-center gap-1 text-amber-700"><Clock className="w-3 h-3" /> {durationFrom(rec.issued_at)} since issued</div>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Link to={`/issue-receipt/${rec.id}`} target="_blank">
            <Button size="sm" variant="outline" className="w-full" data-testid={`issue-receipt-${rec.id}`}><Printer className="w-3 h-3 mr-1" /> Receipt</Button>
          </Link>
          {isActive && (
            <Button size="sm" onClick={() => onReturn(rec.id)} className="bg-emerald-600 hover:bg-emerald-700 text-white" data-testid={`mark-return-${rec.id}`}>
              <ArrowDownLeft className="w-3 h-3 mr-1" /> Mark Returned
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="p-8 md:p-10 max-w-[1300px]" data-testid="issued-docs-page">
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Document Custody</div>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Issued Documents</h1>
          <p className="text-slate-500 mt-2">Issue originals temporarily. Track who has what, for how long.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#1a3c5a] hover:bg-[#112a40] h-11 px-5" data-testid="issue-doc-btn">
              <FilePlus className="w-4 h-4 mr-2" /> Issue Document
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle className="font-display">Issue a Document</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label className="text-xs uppercase tracking-wider text-slate-600">Staff</Label>
                <Select value={form.staff_id} onValueChange={(v) => setForm({ ...form, staff_id: v, doc_type: "" })}>
                  <SelectTrigger data-testid="issue-staff"><SelectValue placeholder="Select staff" /></SelectTrigger>
                  <SelectContent>
                    {staffOpts.map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name} ({s.branch}){s.staff_code ? ` · ${s.staff_code}` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wider text-slate-600">Document (only originals submitted)</Label>
                {selectedStaff && allowedDocs.length === 0 ? (
                  <div data-testid="no-original-docs" className="mt-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 p-3 text-sm">
                    No original documents submitted by this staff — you cannot issue any document.
                  </div>
                ) : (
                  <Select value={form.doc_type} onValueChange={(v) => setForm({ ...form, doc_type: v })} disabled={!selectedStaff}>
                    <SelectTrigger data-testid="issue-doctype">
                      <SelectValue placeholder={selectedStaff ? "Select document" : "Pick a staff first"} />
                    </SelectTrigger>
                    <SelectContent>
                      {allowedDocs.map((d) => <SelectItem key={d} value={d}>{d.toUpperCase()}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wider text-slate-600">Reason</Label>
                <Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}
                          placeholder="e.g. Required at SBI for loan verification" data-testid="issue-reason" />
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wider text-slate-600">Expected Return Date</Label>
                <div className="relative">
                  <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input type="date" className="pl-9" value={form.expected_return}
                         onChange={(e) => setForm({ ...form, expected_return: e.target.value })} data-testid="issue-return" />
                </div>
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wider text-slate-600">Notes (optional)</Label>
                <Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} data-testid="issue-notes" />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onIssue} className="bg-[#1a3c5a] hover:bg-[#112a40]" data-testid="issue-submit">Issue & Generate Receipt</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active" data-testid="tab-active-issued">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="returned" data-testid="tab-returned-issued">Returned ({returned.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active" className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {active.length === 0 ? <div className="vault-card p-10 text-center text-slate-500 col-span-full">No active issuances.</div>
            : active.map((r) => <Card key={r.id} rec={r} isActive />)}
        </TabsContent>
        <TabsContent value="returned" className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {returned.length === 0 ? <div className="vault-card p-10 text-center text-slate-500 col-span-full">No returned items yet.</div>
            : returned.map((r) => <Card key={r.id} rec={r} />)}
        </TabsContent>
      </Tabs>
    </div>
  );
}
