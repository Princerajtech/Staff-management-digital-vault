import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Printer, ShieldCheck } from "lucide-react";
import { useBranding, logoUrl } from "@/context/BrandingContext";

const Row = ({ k, v }) => (
  <div className="flex justify-between py-1 border-b border-dashed border-slate-200 text-[12px]">
    <span className="text-slate-500 uppercase tracking-wider">{k}</span>
    <span className="font-semibold text-slate-800">{v || "—"}</span>
  </div>
);

function Copy({ rec, label, mode, brand }) {
  const days = rec.returned && rec.returned_at && rec.issued_at
    ? Math.max(1, Math.round((new Date(rec.returned_at) - new Date(rec.issued_at)) / (24*60*60*1000)))
    : null;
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
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Document {mode === "return" ? "Return" : "Issue"} Receipt</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-slate-500">Copy</div>
          <div className="font-display font-extrabold text-sm text-[#1a3c5a]">{label}</div>
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded p-3 mb-3 grid grid-cols-2 gap-x-4">
        <div>
          <div className="text-[9px] uppercase tracking-widest text-slate-500">Staff Name</div>
          <div className="font-display font-extrabold text-base text-[#0f172a]">{rec.staff_name}</div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-widest text-slate-500">Document</div>
          <div className="font-display font-extrabold text-base text-[#0f172a] uppercase">{rec.doc_type}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4">
        <Row k="Reference ID" v={rec.id?.slice(0, 8)} />
        <Row k="Issued On" v={(rec.issued_at || "").slice(0,10)} />
        <Row k="Expected Return" v={rec.expected_return} />
        <Row k="Issued By" v={rec.issued_by} />
        {rec.returned && (
          <>
            <Row k="Returned On" v={(rec.returned_at || "").slice(0,10)} />
            <Row k="Duration" v={days ? `${days} day${days > 1 ? "s" : ""}` : "—"} />
            <Row k="Returned By" v={rec.returned_by} />
          </>
        )}
      </div>

      <div className="mt-3">
        <div className="text-[9px] uppercase tracking-widest text-slate-500">Reason</div>
        <div className="text-sm">{rec.reason}</div>
        {rec.notes && <div className="text-xs text-slate-500 mt-1">Note: {rec.notes}</div>}
      </div>

      <div className="grid grid-cols-2 mt-6">
        <div><div className="border-t border-slate-400 mt-10 pt-1 text-[10px] uppercase tracking-widest text-slate-500 text-center">Staff Signature</div></div>
        <div><div className="border-t border-slate-400 mt-10 pt-1 text-[10px] uppercase tracking-widest text-slate-500 text-center">Authorized Signatory</div></div>
      </div>

      <div className="text-center text-[8px] text-slate-400 tracking-[0.25em] mt-3">DEVELOPED BY PR TECH SRIJAN</div>
    </div>
  );
}

export default function IssueReceipt() {
  const { id } = useParams();
  const [rec, setRec] = useState(null);
  const { brand } = useBranding();

  useEffect(() => {
    api.get("/issued-docs").then((r) => {
      const all = r.data || [];
      api.get("/issued-docs", { params: { returned: true } }).then((r2) => {
        const found = [...all, ...(r2.data || [])].find((x) => x.id === id);
        setRec(found || null);
      });
    });
  }, [id]);

  if (!rec) return <div className="p-10 text-slate-400">Loading…</div>;
  const mode = rec.returned ? "return" : "issue";

  return (
    <div className="bg-slate-100 min-h-screen py-6">
      <div className="max-w-[210mm] mx-auto px-4 mb-4 flex justify-between items-center no-print">
        <div className="text-sm text-slate-600">A4 Dual Receipt — {mode === "return" ? "Return" : "Issue"}</div>
        <Button onClick={() => window.print()} className="bg-[#1a3c5a] hover:bg-[#112a40]" data-testid="issue-print-btn">
          <Printer className="w-4 h-4 mr-2" /> Print
        </Button>
      </div>
      <div className="receipt-page bg-white shadow mx-auto" style={{ width: "210mm", minHeight: "297mm", padding: "12mm" }}>
        <Copy rec={rec} label="STAFF COPY" mode={mode} brand={brand} />
        <div className="cut-line" />
        <Copy rec={rec} label="SCHOOL COPY" mode={mode} brand={brand} />
      </div>
    </div>
  );
}
