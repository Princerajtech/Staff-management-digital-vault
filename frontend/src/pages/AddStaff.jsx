import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { fileUrl, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ImagePlus, FileText, IdCard, BookOpen, Wallet, GraduationCap, CheckCircle2, Save, ArrowLeft } from "lucide-react";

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
};

export default function AddStaff() {
  const { id } = useParams();
  const nav = useNavigate();
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [staffId, setStaffId] = useState(id || null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [docUploading, setDocUploading] = useState({});
  const photoRef = useRef(null);

  useEffect(() => {
    if (id) {
      api.get(`/staff/${id}`).then((r) => {
        setForm({ ...empty, ...r.data });
        setStaffId(id);
      }).catch(() => toast.error("Could not load staff"));
    }
  }, [id]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const saveCore = async () => {
    setSaving(true);
    try {
      if (!form.full_name) {
        toast.error("Full name is required");
        setSaving(false);
        return null;
      }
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
    if (r) nav("/records");
  };

  const ensureStaff = async () => {
    if (staffId) return staffId;
    const r = await saveCore();
    return r?.id || null;
  };

  const uploadDoc = async (docType, file) => {
    const sid = await ensureStaff();
    if (!sid || !file) return;
    setDocUploading((u) => ({ ...u, [docType]: true }));
    try {
      const fd = new FormData();
      fd.append("doc_type", docType);
      fd.append("file", file);
      const { data } = await api.post(`/staff/${sid}/upload`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setForm((f) => ({ ...f, documents: { ...f.documents, [docType]: data.id } }));
      toast.success(`${docType.toUpperCase()} uploaded`);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Upload failed");
    } finally {
      setDocUploading((u) => ({ ...u, [docType]: false }));
    }
  };

  const Section = ({ n, title, subtitle, children }) => (
    <div className="vault-card p-7 md:p-8">
      <div className="flex items-start gap-4 mb-6">
        <div className="w-12 h-12 rounded-xl bg-[#1a3c5a] text-white flex items-center justify-center font-display font-black">
          {n}
        </div>
        <div>
          <div className="text-[10px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Section {n}</div>
          <div className="font-display text-2xl font-black text-[#0f172a]">{title}</div>
          <div className="text-sm text-slate-500">{subtitle}</div>
        </div>
      </div>
      {children}
    </div>
  );

  const Field = ({ label, children, span = 1 }) => (
    <div className={`space-y-2 md:col-span-${span}`}>
      <Label className="text-[11px] uppercase tracking-[0.2em] text-slate-600 font-semibold">{label}</Label>
      {children}
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="p-8 md:p-10 max-w-[1300px] space-y-8" data-testid="add-staff-page">
      <div className="flex items-center justify-between">
        <div>
          <button type="button" onClick={() => nav(-1)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1a3c5a]">
            <ArrowLeft className="w-3 h-3" /> Back
          </button>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">{staffId ? "Edit Staff" : "Add Staff"}</h1>
          <p className="text-slate-500 mt-2">Seal a new staff member into the Digital Vault.</p>
        </div>
        <Button type="submit" disabled={saving} className="bg-[#1a3c5a] hover:bg-[#112a40] text-white h-11 px-6" data-testid="save-staff-btn">
          <Save className="w-4 h-4 mr-2" /> {saving ? "Saving…" : staffId ? "Update Staff" : "Save Staff"}
        </Button>
      </div>

      {/* SECTION 1 - IDENTITY */}
      <Section n="01" title="Identity" subtitle="Personal information & profile photo">
        <div className="flex flex-col md:flex-row gap-7">
          <div className="md:w-56 shrink-0 flex flex-col items-center">
            <div className="w-44 h-44 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center relative group cursor-pointer"
                 onClick={() => photoRef.current?.click()}
                 data-testid="photo-uploader">
              {form.documents.photo ? (
                <img src={fileUrl(form.documents.photo)} alt="staff" className="w-full h-full object-cover" />
              ) : (
                <div className="text-center text-slate-400">
                  <ImagePlus className="w-8 h-8 mx-auto mb-2" />
                  <div className="text-xs">Click to upload photo</div>
                </div>
              )}
              {photoUploading && <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-xs">Uploading…</div>}
            </div>
            <input ref={photoRef} type="file" accept="image/*" className="hidden"
                   onChange={async (e) => {
                     const f = e.target.files?.[0];
                     if (!f) return;
                     setPhotoUploading(true);
                     await uploadDoc("photo", f);
                     setPhotoUploading(false);
                   }} />
            <div className="text-[11px] uppercase tracking-[0.2em] text-slate-500 mt-3">Profile Photo</div>
          </div>

          <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-5">
            <Field label="Full Name *" span={2}>
              <Input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} required data-testid="input-fullname" />
            </Field>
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
            <Field label="Address" span={3}><Textarea rows={3} value={form.address} onChange={(e) => set("address", e.target.value)} data-testid="input-address" /></Field>
          </div>
        </div>
      </Section>

      {/* SECTION 2 - FINANCIALS */}
      <Section n="02" title="Financials & Service" subtitle="Branch, salary and bank information">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Field label="Branch *">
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
        </div>
      </Section>

      {/* SECTION 3 - SCAN VAULT */}
      <Section n="03" title="Scan Vault" subtitle="Upload official documents (PDF, JPG, PNG — max 15MB)">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {DOCS.map(({ key, label, icon: Icon, color }) => {
            const ready = !!form.documents[key];
            const uploading = !!docUploading[key];
            return (
              <label key={key}
                     className={`relative cursor-pointer rounded-xl p-5 transition-all flex flex-col items-center text-center ${
                       ready
                         ? "border-2 border-[#22c55e] bg-emerald-50 shadow-[0_0_15px_rgba(34,197,94,0.15)] text-emerald-700"
                         : "border-2 border-dashed border-slate-300 bg-slate-50 hover:border-[#1a3c5a]/50 hover:bg-white"
                     }`}
                     data-testid={`scan-${key}`}>
                <input type="file" accept="application/pdf,image/*" className="hidden"
                       onChange={(e) => uploadDoc(key, e.target.files?.[0])} />
                <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
                     style={{ background: ready ? "rgba(34,197,94,0.15)" : `${color}15`, color: ready ? "#15803d" : color }}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="font-display font-bold">{label}</div>
                {uploading ? (
                  <div className="vault-pill bg-amber-100 text-amber-700 mt-3">Uploading…</div>
                ) : ready ? (
                  <div className="vault-pill bg-emerald-100 text-emerald-700 mt-3"><CheckCircle2 className="w-3 h-3" /> Ready</div>
                ) : (
                  <div className="text-xs text-slate-500 mt-3">PDF / Image</div>
                )}
              </label>
            );
          })}
        </div>
        {!staffId && (
          <div className="mt-5 text-xs text-slate-500 italic">
            Tip: Documents will be saved automatically once basic details are entered.
          </div>
        )}
      </Section>
    </form>
  );
}
