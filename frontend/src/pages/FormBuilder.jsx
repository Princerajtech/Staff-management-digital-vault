import { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Save, FileText, ListPlus, Lock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

const TYPES = ["text", "number", "date", "textarea", "dropdown"];

const DEFAULT_FIELDS = [
  { id: "full_name", label: "Full Name", type: "text", section: "identity", required: true },
  { id: "father_name", label: "Father's Name", type: "text", section: "identity" },
  { id: "mother_name", label: "Mother's Name", type: "text", section: "identity" },
  { id: "dob", label: "Date of Birth", type: "date", section: "identity" },
  { id: "gender", label: "Gender", type: "dropdown", section: "identity" },
  { id: "phone", label: "Phone", type: "text", section: "identity" },
  { id: "email", label: "Email", type: "text", section: "identity" },
  { id: "address", label: "Address", type: "textarea", section: "identity" },
  { id: "branch", label: "Branch", type: "dropdown", section: "financials", required: true },
  { id: "joining_date", label: "Joining Date", type: "date", section: "financials" },
  { id: "class_assigned", label: "Class Assigned", type: "text", section: "financials" },
  { id: "monthly_salary", label: "Monthly Salary", type: "number", section: "financials" },
  { id: "aadhaar_no", label: "Aadhaar No", type: "text", section: "financials" },
  { id: "pan_no", label: "PAN No", type: "text", section: "financials" },
  { id: "bank_name", label: "Bank Name", type: "text", section: "financials" },
  { id: "account_no", label: "Account No", type: "text", section: "financials" },
  { id: "ifsc_code", label: "IFSC Code", type: "text", section: "financials" },
];

const DEFAULT_DOCS = [
  { id: "aadhaar", label: "Aadhaar Card" },
  { id: "pan", label: "PAN Card" },
  { id: "passbook", label: "Bank Passbook" },
  { id: "marksheet", label: "Marksheet" },
  { id: "photo", label: "Profile Photo" },
];

export default function FormBuilder() {
  const { user } = useAuth();
  const [fields, setFields] = useState([]);
  const [docs, setDocs] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/form-config").then((r) => {
      setFields(r.data.fields || []);
      setDocs(r.data.docs || []);
    }).catch(() => {});
  }, []);

  if (user?.role !== "admin") {
    return <div className="p-10"><div className="vault-card p-12 text-center max-w-md mx-auto">
      <div className="font-display text-xl font-bold">Permission Not Granted</div>
      <div className="text-sm text-slate-500 mt-2">Contact <strong>Priyanshu Rajput</strong> for admin access.</div>
    </div></div>;
  }

  const addField = () => setFields([...fields, { id: `f_${Date.now()}`, label: "New Field", type: "text", section: "identity", required: false, options: [] }]);
  const updField = (i, k, v) => setFields(fields.map((f, idx) => idx === i ? { ...f, [k]: v } : f));
  const delField = (i) => setFields(fields.filter((_, idx) => idx !== i));

  const addDoc = () => setDocs([...docs, { id: `d_${Date.now()}`, label: "New Document", required: false }]);
  const updDoc = (i, k, v) => setDocs(docs.map((d, idx) => idx === i ? { ...d, [k]: v } : d));
  const delDoc = (i) => setDocs(docs.filter((_, idx) => idx !== i));

  const save = async () => {
    setSaving(true);
    try {
      // sanitize options for dropdowns
      const cleanFields = fields.map((f) => ({
        ...f,
        options: f.type === "dropdown"
          ? (Array.isArray(f.options) ? f.options : (f.options || "").split(",").map((s) => s.trim()).filter(Boolean))
          : [],
      }));
      await api.put("/form-config", { fields: cleanFields, docs });
      toast.success("Form configuration saved");
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
    finally { setSaving(false); }
  };

  return (
    <div className="p-8 md:p-10 max-w-[1200px]" data-testid="form-builder-page">
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Schema Studio</div>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Form Builder</h1>
          <p className="text-slate-500 mt-2">Add custom fields & document slots that appear in every Add Staff form.</p>
        </div>
        <Button onClick={save} disabled={saving} className="bg-[#1a3c5a] hover:bg-[#112a40] h-11 px-5" data-testid="save-form-config">
          <Save className="w-4 h-4 mr-2" /> {saving ? "Saving…" : "Save Configuration"}
        </Button>
      </div>

      <div className="vault-card p-7 mb-6">
        <div className="flex items-center gap-2 mb-2">
          <Lock className="w-4 h-4 text-slate-500" />
          <div className="font-display text-lg font-bold">Default Fields (built-in)</div>
        </div>
        <div className="text-xs text-slate-500 mb-4">These fields are part of every Add Staff form and cannot be removed.</div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {DEFAULT_FIELDS.map((f) => (
            <div key={f.id} className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs" data-testid={`default-field-${f.id}`}>
              <div>
                <div className="font-semibold text-slate-700">{f.label}</div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">{f.section} · {f.type}{f.required ? " · required" : ""}</div>
              </div>
              <Lock className="w-3 h-3 text-slate-400" />
            </div>
          ))}
        </div>
        <div className="text-[11px] uppercase tracking-wider text-slate-500 mt-5 mb-2 font-semibold">Default Documents</div>
        <div className="flex flex-wrap gap-2">
          {DEFAULT_DOCS.map((d) => (
            <span key={d.id} className="vault-pill bg-slate-100 text-slate-700" data-testid={`default-doc-${d.id}`}>
              <FileText className="w-3 h-3" /> {d.label}
            </span>
          ))}
        </div>
      </div>

      <div className="vault-card p-7 mb-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <div className="font-display text-xl font-bold flex items-center gap-2"><ListPlus className="w-5 h-5 text-[#1a3c5a]" /> Custom Fields</div>
            <div className="text-sm text-slate-500">Add extra inputs to Identity or Financials sections.</div>
          </div>
          <Button variant="outline" onClick={addField} data-testid="add-field-btn"><Plus className="w-4 h-4 mr-1" /> Add Field</Button>
        </div>

        <div className="space-y-3">
          {fields.length === 0 && <div className="text-center text-slate-400 py-6 text-sm">No custom fields yet.</div>}
          {fields.map((f, i) => (
            <div key={f.id} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-3 rounded-lg border border-slate-200 bg-slate-50/40" data-testid={`field-row-${i}`}>
              <div className="md:col-span-3">
                <Label className="text-[10px] uppercase tracking-wider text-slate-500">Label</Label>
                <Input value={f.label} onChange={(e) => updField(i, "label", e.target.value)} data-testid={`field-label-${i}`} />
              </div>
              <div className="md:col-span-2">
                <Label className="text-[10px] uppercase tracking-wider text-slate-500">Type</Label>
                <Select value={f.type} onValueChange={(v) => updField(i, "type", v)}>
                  <SelectTrigger data-testid={`field-type-${i}`}><SelectValue /></SelectTrigger>
                  <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2">
                <Label className="text-[10px] uppercase tracking-wider text-slate-500">Section</Label>
                <Select value={f.section} onValueChange={(v) => updField(i, "section", v)}>
                  <SelectTrigger data-testid={`field-section-${i}`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="identity">Identity</SelectItem>
                    <SelectItem value="financials">Financials</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-3">
                <Label className="text-[10px] uppercase tracking-wider text-slate-500">{f.type === "dropdown" ? "Options (comma-separated)" : "—"}</Label>
                <Input
                  disabled={f.type !== "dropdown"}
                  value={Array.isArray(f.options) ? f.options.join(", ") : (f.options || "")}
                  onChange={(e) => updField(i, "options", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
                  placeholder={f.type === "dropdown" ? "e.g. Yes, No, Maybe" : ""}
                  data-testid={`field-options-${i}`}
                />
              </div>
              <div className="md:col-span-1 flex items-center gap-2">
                <Switch checked={f.required} onCheckedChange={(v) => updField(i, "required", v)} data-testid={`field-required-${i}`} />
                <span className="text-xs text-slate-600">Req</span>
              </div>
              <div className="md:col-span-1">
                <Button size="sm" variant="outline" onClick={() => delField(i)} className="border-rose-300 text-rose-600 hover:bg-rose-50" data-testid={`field-delete-${i}`}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="vault-card p-7">
        <div className="flex items-center justify-between mb-5">
          <div>
            <div className="font-display text-xl font-bold flex items-center gap-2"><FileText className="w-5 h-5 text-[#1a3c5a]" /> Custom Document Slots</div>
            <div className="text-sm text-slate-500">Add extra upload cards to the Scan Vault section.</div>
          </div>
          <Button variant="outline" onClick={addDoc} data-testid="add-doc-btn"><Plus className="w-4 h-4 mr-1" /> Add Document</Button>
        </div>

        <div className="space-y-3">
          {docs.length === 0 && <div className="text-center text-slate-400 py-6 text-sm">No custom document slots yet.</div>}
          {docs.map((d, i) => (
            <div key={d.id} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end p-3 rounded-lg border border-slate-200 bg-slate-50/40" data-testid={`doc-row-${i}`}>
              <div className="md:col-span-9">
                <Label className="text-[10px] uppercase tracking-wider text-slate-500">Label</Label>
                <Input value={d.label} onChange={(e) => updDoc(i, "label", e.target.value)} data-testid={`doc-label-${i}`} />
              </div>
              <div className="md:col-span-2 flex items-center gap-2">
                <Switch checked={d.required} onCheckedChange={(v) => updDoc(i, "required", v)} data-testid={`doc-required-${i}`} />
                <span className="text-xs text-slate-600">Required</span>
              </div>
              <div className="md:col-span-1">
                <Button size="sm" variant="outline" onClick={() => delDoc(i)} className="border-rose-300 text-rose-600 hover:bg-rose-50" data-testid={`doc-delete-${i}`}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
