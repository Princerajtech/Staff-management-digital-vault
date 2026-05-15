import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import api, { fileUrl, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ImagePlus, FileText, IdCard, BookOpen, Wallet, GraduationCap, CheckCircle2, Save, ArrowLeft, Printer, FilePlus2 } from "lucide-react";

const DOCS = [
  { key: "aadhaar", label: "Aadhaar Card", icon: IdCard, color: "#1a3c5a" },
  { key: "pan", label: "PAN Card", icon: FileText, color: "#0e7490" },
  { key: "passbook", label: "Bank Passbook", icon: Wallet, color: "#7c3aed" },
  { key: "marksheet", label: "Marksheet", icon: GraduationCap, color: "#b45309" },
];

const empty = {
  full_name: "", father_name: "", mother_name: "", dob: "", gender: "", phone: "", email: "", address: "",
  branch: "Head", joining_date: "", class_assigned: "", monthly_salary: 0,
  aadhaar_no: "", pan_no: "", bank_name: "", account_no: "", ifsc_code: "",
  status: "active",
  documents: { aadhaar: null, pan: null, passbook: null, marksheet: null, photo: null },
  original_docs: {
    marksheet: { submitted: false, serial_no: "", notes: "" },
  },
  extra_fields: {},
  extra_docs: {},
};

// CRITICAL FIX: Section and Field defined OUTSIDE component to prevent re-mount on every keystroke
function Section({ n, title, subtitle, children }) {
  return (
    <div className="vault-card p-7 md:p-8">
      <div className="flex items-start gap-4 mb-6">
        <div className="w-12 h-12 rounded-xl bg-[#1a3c5a] text-white flex items-center justify-center font-display font-black">{n}</div>
        <div>
          <div className="text-[10px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Section {n}</div>
          <div className="font-display text-2xl font-black text-[#0f172a]">{title}</div>
          <div className="text-sm text-slate-500">{subtitle}</div>
        </div>
      </div>
      {children}
    </div>
  );
}

function Field({ label, children, required }) {
  return (
    <div className="space-y-2">
      <Label className="text-[11px] uppercase tracking-[0.2em] text-slate-600 font-semibold">
        {label} {required && <span className="text-rose-500">*</span>}
      </Label>
      {children}
    </div>
  );
}

export default function AddStaff() {
  const { id } = useParams();
  const nav = useNavigate();
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [staffId, setStaffId] = useState(id || null);
  const [docUploading, setDocUploading] = useState({});
  const [config, setConfig] = useState({ fields: [], docs: [] });
  const photoRef = useRef(null);

  useEffect(() => {
    api.get("/form-config").then((r) => setConfig({ fields: r.data.fields || [], docs: r.data.docs || [] })).catch(() => {});
  }, []);

  useEffect(() => {
    if (id) {
      api.get(`/staff/${id}`).then((r) => {
        setForm({ ...empty, ...r.data,
          original_docs: { ...empty.original_docs, ...(r.data.original_docs || {}) },
          extra_fields: r.data.extra_fields || {}, extra_docs: r.data.extra_docs || {},
        });
        setStaffId(id);
      }).catch(() => toast.error("Could not load staff"));
    }
  }, [id]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setOrig = (docKey, field, value) =>
    setForm((f) => ({ ...f, original_docs: { ...f.original_docs, [docKey]: { ...f.original_docs[docKey], [field]: value } } }));
  const setExtra = (key, value) => setForm((f) => ({ ...f, extra_fields: { ...f.extra_fields, [key]: value } }));

  const saveCore = async () => {
    if (!form.full_name) { toast.error("Full name is required"); return null; }
    setSaving(true);
    try {
      const payload = { ...form, monthly_salary: parseFloat(form.monthly_salary) || 0 };
      if (staffId) {
        const { data } = await api.patch(`/staff/${staffId}`, payload);
        toast.success("Staff updated");
        return data;
      } else {
        const { data } = await api.post("/staff", payload);
        setStaffId(data.id);
        toast.success("Staff created — you can now upload documents");
        return data;
      }
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const r = await saveCore();
    if (r) {
      const wantReceipt = window.confirm(
        `Staff ${r.full_name} ${staffId ? "updated" : "created"} successfully${r.staff_code ? ` (${r.staff_code})` : ""}.\n\nGenerate Print Receipt now?`
      );
      if (wantReceipt) window.open(`/receipt/${r.id}`, "_blank");
      nav("/records");
    }
  };

  const ensureStaff = async () => staffId || (await saveCore())?.id || null;

  const uploadDoc = async (docType, file) => {
    const sid = await ensureStaff();
    if (!sid || !file) return;
    setDocUploading((u) => ({ ...u, [docType]: true }));
    try {
      const fd = new FormData();
      fd.append("doc_type", docType);
      fd.append("file", file);
      const { data } = await api.post(`/staff/${sid}/upload`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      setForm((f) => ({ ...f, documents: { ...f.documents, [docType]: data.id } }));
      toast.success(`${docType.toUpperCase()} uploaded`);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Upload failed");
    } finally {
      setDocUploading((u) => ({ ...u, [docType]: false }));
    }
  };

  const uploadExtra = async (slotId, file) => {
    const sid = await ensureStaff();
    if (!sid || !file) return;
    setDocUploading((u) => ({ ...u, [`extra:${slotId}`]: true }));
    try {
      const fd = new FormData();
      fd.append("slot_id", slotId);
      fd.append("file", file);
      const { data } = await api.post(`/staff/${sid}/upload-extra`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      setForm((f) => ({ ...f, extra_docs: { ...f.extra_docs, [slotId]: data.id } }));
      toast.success("Document uploaded");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Upload failed");
    } finally {
      setDocUploading((u) => ({ ...u, [`extra:${slotId}`]: false }));
    }
  };

  const renderCustom = (sectionName) => {
    const sectFields = (config.fields || []).filter((f) => f.section === sectionName);
    if (sectFields.length === 0) return null;
    return sectFields.map((f) => (
      <Field key={f.id} label={f.label} required={f.required}>
        {f.type === "textarea" ? (
          <Textarea value={form.extra_fields[f.id] || ""} onChange={(e) => setExtra(f.id, e.target.value)} data-testid={`extra-${f.id}`} />
        ) : f.type === "dropdown" ? (
          <Select value={form.extra_fields[f.id] || ""} onValueChange={(v) => setExtra(f.id, v)}>
            <SelectTrigger data-testid={`extra-${f.id}`}><SelectValue placeholder="Select" /></SelectTrigger>
            <SelectContent>
              {(f.options || []).map((opt) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Input type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"}
                 value={form.extra_fields[f.id] || ""} onChange={(e) => setExtra(f.id, e.target.value)}
                 data-testid={`extra-${f.id}`} />
        )}
      </Field>
    ));
  };

  return (
    <form onSubmit={onSubmit} className="p-8 md:p-10 max-w-[1300px] space-y-8" data-testid="add-staff-page">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <button type="button" onClick={() => nav(-1)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1a3c5a]">
            <ArrowLeft className="w-3 h-3" /> Back
          </button>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">{staffId ? "Edit Staff" : "Add Staff"}</h1>
          <p className="text-slate-500 mt-2">Seal a staff member into the Digital Vault.</p>
        </div>
        <div className="flex gap-2">
          {staffId && (
            <Link to={`/receipt/${staffId}`} target="_blank">
              <Button type="button" variant="outline" className="h-11 px-5 border-[#1a3c5a] text-[#1a3c5a]" data-testid="print-receipt-btn">
                <Printer className="w-4 h-4 mr-2" /> Print Receipt
              </Button>
            </Link>
          )}
          <Button type="submit" disabled={saving} className="bg-[#1a3c5a] hover:bg-[#112a40] text-white h-11 px-6" data-testid="save-staff-btn">
            <Save className="w-4 h-4 mr-2" /> {saving ? "Saving…" : staffId ? "Update Staff" : "Save Staff"}
          </Button>
        </div>
      </div>

      <Section n="01" title="Identity" subtitle="Personal information & profile photo">
        <div className="flex flex-col md:flex-row gap-7">
          <div className="md:w-56 shrink-0 flex flex-col items-center">
            <div className="w-44 h-44 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center relative cursor-pointer"
                 onClick={() => photoRef.current?.click()} data-testid="photo-uploader">
              {form.documents.photo ? (
                <img src={fileUrl(form.documents.photo)} alt="staff" className="w-full h-full object-cover" />
              ) : (
                <div className="text-center text-slate-400">
                  <ImagePlus className="w-8 h-8 mx-auto mb-2" />
                  <div className="text-xs">Click to upload photo</div>
                </div>
              )}
              {docUploading.photo && <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-xs">Uploading…</div>}
            </div>
            <input ref={photoRef} type="file" accept="image/*" className="hidden"
                   onChange={(e) => uploadDoc("photo", e.target.files?.[0])} />
            <div className="text-[11px] uppercase tracking-[0.2em] text-slate-500 mt-3">Profile Photo</div>
          </div>

          <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-2"><Field label="Full Name" required>
              <Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} required data-testid="input-fullname" />
            </Field></div>
            <Field label="Gender">
              <Select value={form.gender || ""} onValueChange={(v) => set("gender", v)}>
                <SelectTrigger data-testid="select-gender"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Father's Name"><Input value={form.father_name} onChange={(e) => set("father_name", e.target.value)} data-testid="input-father" /></Field>
            <Field label="Mother's Name"><Input value={form.mother_name} onChange={(e) => set("mother_name", e.target.value)} data-testid="input-mother" /></Field>
            <Field label="Date of Birth"><Input type="date" value={form.dob || ""} onChange={(e) => set("dob", e.target.value)} data-testid="input-dob" /></Field>
            <Field label="Phone"><Input value={form.phone} onChange={(e) => set("phone", e.target.value)} data-testid="input-phone" /></Field>
            <Field label="Email"><Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} data-testid="input-email" /></Field>
            <Field label="Status">
              <Select value={form.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger data-testid="select-status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <div className="md:col-span-3"><Field label="Address"><Textarea rows={3} value={form.address} onChange={(e) => set("address", e.target.value)} data-testid="input-address" /></Field></div>
            {renderCustom("identity")}
          </div>
        </div>
      </Section>

      <Section n="02" title="Financials & Service" subtitle="Branch, salary and bank information">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Field label="Branch" required>
            <Select value={form.branch} onValueChange={(v) => set("branch", v)}>
              <SelectTrigger data-testid="select-branch"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Head">Head Branch</SelectItem>
                <SelectItem value="New">New Branch</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Joining Date"><Input type="date" value={form.joining_date || ""} onChange={(e) => set("joining_date", e.target.value)} data-testid="input-joining" /></Field>
          <Field label="Class Assigned"><Input value={form.class_assigned} onChange={(e) => set("class_assigned", e.target.value)} placeholder="e.g. VIII-A" data-testid="input-class" /></Field>
          <Field label="Monthly Salary (₹)"><Input type="number" value={form.monthly_salary} onChange={(e) => set("monthly_salary", e.target.value)} data-testid="input-salary" /></Field>
          <Field label="Aadhaar No"><Input value={form.aadhaar_no} onChange={(e) => set("aadhaar_no", e.target.value)} data-testid="input-aadhaar-no" /></Field>
          <Field label="PAN No"><Input value={form.pan_no} onChange={(e) => set("pan_no", e.target.value)} data-testid="input-pan-no" /></Field>
          <Field label="Bank Name"><Input value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)} data-testid="input-bank" /></Field>
          <Field label="Account No"><Input value={form.account_no} onChange={(e) => set("account_no", e.target.value)} data-testid="input-account" /></Field>
          <Field label="IFSC Code"><Input value={form.ifsc_code} onChange={(e) => set("ifsc_code", e.target.value)} data-testid="input-ifsc" /></Field>
          {renderCustom("financials")}
        </div>
      </Section>

      <Section n="03" title="Original Document Submitted" subtitle="Mark if Marksheet original is with the school + serial / roll number + upload scanned copy">
        <div className="grid grid-cols-1 max-w-3xl">
          {[{ key: "marksheet", label: "Marksheet", icon: GraduationCap }].map(({ key, label, icon: Icon }) => {
            const item = form.original_docs[key] || { submitted: false, serial_no: "", notes: "" };
            const hasUploaded = !!form.documents[key];
            const uploading = !!docUploading[key];
            return (
              <div key={key} className={`rounded-xl p-5 border-2 transition-all ${item.submitted ? "border-emerald-400 bg-emerald-50/40" : "border-slate-200 bg-slate-50/40"}`} data-testid={`original-${key}`}>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Icon className="w-5 h-5 text-[#1a3c5a]" />
                    <div className="font-display font-bold">{label}</div>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <span className="text-slate-600">Original Submitted</span>
                    <Switch checked={item.submitted} onCheckedChange={(v) => setOrig(key, "submitted", v)} data-testid={`original-toggle-${key}`} />
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                  <Field label="Serial / Roll No">
                    <Input value={item.serial_no || ""} onChange={(e) => setOrig(key, "serial_no", e.target.value)}
                           disabled={!item.submitted} data-testid={`original-serial-${key}`} />
                  </Field>
                  <Field label="Notes">
                    <Input value={item.notes || ""} onChange={(e) => setOrig(key, "notes", e.target.value)}
                           disabled={!item.submitted} data-testid={`original-notes-${key}`} />
                  </Field>
                </div>
                <div>
                  <Label className="text-[11px] uppercase tracking-[0.2em] text-slate-600 font-semibold">Scanned Copy (PDF / Image)</Label>
                  <label className={`mt-2 flex items-center justify-center gap-2 cursor-pointer rounded-lg p-4 border-2 border-dashed transition ${hasUploaded ? "border-emerald-400 bg-emerald-50 text-emerald-700" : "border-slate-300 bg-white text-slate-500 hover:border-[#1a3c5a]/50"}`}
                         data-testid={`original-upload-${key}`}>
                    <input type="file" accept="application/pdf,image/*" className="hidden"
                           onChange={(e) => uploadDoc(key, e.target.files?.[0])} />
                    {uploading ? <span>Uploading…</span>
                      : hasUploaded ? <><CheckCircle2 className="w-4 h-4" /> <span>Scanned Marksheet Uploaded — click to replace</span></>
                      : <><FileText className="w-4 h-4" /> <span>Upload scanned marksheet (PDF / JPG / PNG)</span></>}
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section n="04" title="Scan Vault" subtitle="Upload official documents (PDF, JPG, PNG — max 15MB)">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {DOCS.map(({ key, label, icon: Icon, color }) => {
            const ready = !!form.documents[key];
            const uploading = !!docUploading[key];
            return (
              <label key={key}
                     className={`relative cursor-pointer rounded-xl p-5 transition-all flex flex-col items-center text-center ${
                       ready ? "border-2 border-[#22c55e] bg-emerald-50 shadow-[0_0_15px_rgba(34,197,94,0.15)] text-emerald-700"
                             : "border-2 border-dashed border-slate-300 bg-slate-50 hover:border-[#1a3c5a]/50 hover:bg-white"
                     }`} data-testid={`scan-${key}`}>
                <input type="file" accept="application/pdf,image/*" className="hidden"
                       onChange={(e) => uploadDoc(key, e.target.files?.[0])} />
                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
                     style={{ background: ready ? "rgba(34,197,94,0.15)" : `${color}15`, color: ready ? "#15803d" : color }}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="font-display font-bold">{label}</div>
                {uploading ? <div className="vault-pill bg-amber-100 text-amber-700 mt-3">Uploading…</div>
                  : ready ? <div className="vault-pill bg-emerald-100 text-emerald-700 mt-3"><CheckCircle2 className="w-3 h-3" /> Ready</div>
                  : <div className="text-xs text-slate-500 mt-3">PDF / Image</div>}
              </label>
            );
          })}
          {/* Custom doc slots */}
          {(config.docs || []).map((d) => {
            const ready = !!form.extra_docs[d.id];
            const uploading = !!docUploading[`extra:${d.id}`];
            return (
              <label key={d.id} className={`relative cursor-pointer rounded-xl p-5 transition-all flex flex-col items-center text-center ${
                       ready ? "border-2 border-[#22c55e] bg-emerald-50 text-emerald-700"
                             : "border-2 border-dashed border-slate-300 bg-slate-50 hover:border-[#1a3c5a]/50 hover:bg-white"
                     }`} data-testid={`scan-extra-${d.id}`}>
                <input type="file" accept="application/pdf,image/*" className="hidden"
                       onChange={(e) => uploadExtra(d.id, e.target.files?.[0])} />
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-3"><FilePlus2 className="w-6 h-6" /></div>
                <div className="font-display font-bold">{d.label}</div>
                {uploading ? <div className="vault-pill bg-amber-100 text-amber-700 mt-3">Uploading…</div>
                  : ready ? <div className="vault-pill bg-emerald-100 text-emerald-700 mt-3"><CheckCircle2 className="w-3 h-3" /> Ready</div>
                  : <div className="text-xs text-slate-500 mt-3">PDF / Image</div>}
              </label>
            );
          })}
        </div>
        {!staffId && <div className="mt-5 text-xs text-slate-500 italic">Tip: Documents will save automatically once basic details are entered.</div>}
      </Section>
    </form>
  );
}
