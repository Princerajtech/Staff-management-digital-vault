import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api, { fileUrl } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Printer, ShieldCheck } from "lucide-react";
import { durationLabel } from "@/lib/duration";
import { useBranding, logoUrl } from "@/context/BrandingContext";

const Row = ({ k, v }) => (
  <div className="flex justify-between py-1 border-b border-dashed border-slate-200 text-[12px]">
    <span className="text-slate-500 uppercase tracking-wider">{k}</span>
    <span className="font-semibold text-slate-800 text-right truncate max-w-[60%]">{v || "—"}</span>
  </div>
);

function Copy({ s, label, brand }) {
  const isInactive = s.status === "inactive";
  const dur = durationLabel(s.joining_date, isInactive ? s.inactive_date : null);
  const ms = s.original_docs?.marksheet || {};
  const logo = logoUrl(brand.school_logo_file_id);
  return (
    <div className="receipt-copy">
      <div className="flex items-center justify-between border-b-2 border-[#1a3c5a] pb-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded bg-[#1a3c5a] text-white flex items-center justify-center overflow-hidden">
            {logo ? <img src={logo} alt="logo" className="w-full h-full object-contain p-1" />
              : <ShieldCheck className="w-5 h-5 text-amber-300" />}
          </div>
          <div>
            <div className="font-display font-black text-base text-[#1a3c5a] leading-tight uppercase">{brand.school_name || "GARDENIA PUBLIC SCHOOL"}</div>
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">{brand.school_tagline || "Digital Vault"} — Staff Record</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-slate-500">Copy</div>
          <div className="font-display font-extrabold text-sm text-[#1a3c5a]">{label}</div>
        </div>
      </div>

      <div className="flex gap-3 mb-3">
        <div className="w-20 h-24 border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center text-[10px] text-slate-400">
          {s.documents?.photo ? <img src={fileUrl(s.documents.photo)} alt="" className="w-full h-full object-cover" /> : "PHOTO"}
        </div>
        <div className="flex-1">
          <div className="font-display font-extrabold text-lg text-[#0f172a] leading-tight">{s.full_name}</div>
          <div className="text-[11px] text-slate-500 uppercase tracking-wider">{s.branch} Branch · {s.status}</div>
          <div className="text-[10px] text-slate-400 mt-1">Staff ID: <span className="font-bold text-[#1a3c5a]">{s.staff_code || s.id}</span></div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4">
        <Row k="Father" v={s.father_name} />
        <Row k="Mother" v={s.mother_name} />
        <Row k="DOB" v={s.dob} />
        <Row k="Gender" v={s.gender} />
        <Row k="Phone" v={s.phone} />
        <Row k="Email" v={s.email} />
        <Row k="Joining" v={s.joining_date} />
        <Row k="Class" v={s.class_assigned} />
        <Row k="Salary" v={s.monthly_salary ? `₹ ${Number(s.monthly_salary).toLocaleString()}` : ""} />
        <Row k="Aadhaar" v={s.aadhaar_no} />
        <Row k="PAN" v={s.pan_no} />
        <Row k="Bank" v={s.bank_name} />
        <Row k="A/C No" v={s.account_no} />
        <Row k="IFSC" v={s.ifsc_code} />
        {isInactive && <>
          <Row k="Inactive Date" v={s.inactive_date?.slice(0,10)} />
          <Row k="Service Duration" v={dur} />
        </>}
        {!isInactive && s.joining_date && <Row k="Service Duration" v={dur} />}
      </div>

      <div className="mt-3 p-2 rounded bg-slate-50 border border-slate-200">
        <div className="text-[9px] uppercase tracking-widest text-slate-500 mb-1">Original Document</div>
        <div className="grid grid-cols-3 gap-2 text-[11px]">
          <div><span className="text-slate-500">Marksheet:</span> <span className="font-bold">{ms.submitted ? "Submitted ✓" : "Not Submitted"}</span></div>
          <div><span className="text-slate-500">Serial / Roll:</span> <span className="font-bold">{ms.serial_no || "—"}</span></div>
          <div><span className="text-slate-500">Notes:</span> <span className="font-bold">{ms.notes || "—"}</span></div>
        </div>
      </div>

      <div className="grid grid-cols-2 mt-6">
        <div><div className="border-t border-slate-400 mt-10 pt-1 text-[10px] uppercase tracking-widest text-slate-500 text-center">Staff Signature</div></div>
        <div><div className="border-t border-slate-400 mt-10 pt-1 text-[10px] uppercase tracking-widest text-slate-500 text-center">Authorized Signatory</div></div>
      </div>

      <div className="text-center text-[8px] text-slate-400 tracking-[0.25em] mt-3">DEVELOPED BY PR TECH SRIJAN</div>
    </div>
  );
}

export default function StaffReceipt() {
  const { id } = useParams();
  const [s, setS] = useState(null);
  const { brand } = useBranding();
  useEffect(() => { api.get(`/staff/${id}`).then((r) => setS(r.data)).catch(() => {}); }, [id]);
  if (!s) return <div className="p-10 text-slate-400">Loading…</div>;
  return (
    <div className="bg-slate-100 min-h-screen py-6">
      <div className="max-w-[210mm] mx-auto px-4 mb-4 flex justify-between items-center no-print">
        <div className="text-sm text-slate-600">A4 Dual Receipt — Teacher Copy + School Copy</div>
        <Button onClick={() => window.print()} className="bg-[#1a3c5a] hover:bg-[#112a40]" data-testid="print-btn">
          <Printer className="w-4 h-4 mr-2" /> Print
        </Button>
      </div>
      <div className="receipt-page bg-white shadow mx-auto" style={{ width: "210mm", minHeight: "297mm", padding: "12mm" }} data-testid="receipt-page">
        <Copy s={s} label="TEACHER COPY" brand={brand} />
        <div className="cut-line" />
        <Copy s={s} label="SCHOOL COPY" brand={brand} />
      </div>
    </div>
  );
}
