import { useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Archive, Download, FolderTree } from "lucide-react";
import { toast } from "sonner";
import { useAuth, hasPerm } from "@/context/AuthContext";

export default function DataBackup() {
  const [branch, setBranch] = useState("all");
  const [status, setStatus] = useState("all");
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();

  const download = async () => {
    if (!hasPerm(user, "can_backup")) {
      toast.error("Permission Not Granted: Contact Priyanshu Rajput");
      return;
    }
    setBusy(true);
    try {
      const params = {};
      if (branch !== "all") params.branch = branch;
      if (status !== "all") params.status = status;
      const res = await api.get("/backup/zip", { params, responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vault_backup_${new Date().toISOString().slice(0,10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Backup downloaded");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail) || "Backup failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-8 md:p-10 max-w-[1100px]" data-testid="backup-page">
      <div className="mb-8">
        <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Vault Archive</div>
        <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Data Backup</h1>
        <p className="text-slate-500 mt-2">Generate a complete ZIP archive — staff manifest plus every uploaded document, organized by branch and status.</p>
      </div>

      <div className="vault-card p-7">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><FolderTree className="w-6 h-6" /></div>
          <div>
            <div className="font-display text-xl font-bold">Auto-Folder Logic</div>
            <div className="text-sm text-slate-500">Files are nested as <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{`{branch}/{status}/{name}_{id}/`}</span></div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.2em] text-slate-600 font-semibold">Branch</div>
            <Select value={branch} onValueChange={setBranch}>
              <SelectTrigger data-testid="backup-branch"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Branches</SelectItem>
                <SelectItem value="Head">Head Branch</SelectItem>
                <SelectItem value="New">New Branch</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-[0.2em] text-slate-600 font-semibold">Status</div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger data-testid="backup-status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button onClick={download} disabled={busy}
                className="mt-7 w-full md:w-auto bg-[#1a3c5a] hover:bg-[#112a40] h-12 px-8"
                data-testid="download-backup-btn">
          <Download className="w-4 h-4 mr-2" /> {busy ? "Preparing archive…" : "Download ZIP Archive"}
        </Button>
      </div>

      <div className="vault-card p-7 mt-6">
        <div className="flex items-center gap-3 mb-3">
          <Archive className="w-5 h-5 text-[#1a3c5a]" />
          <div className="font-display font-bold">What's inside the ZIP?</div>
        </div>
        <ul className="text-sm text-slate-600 space-y-2 list-disc pl-5">
          <li><strong>staff_manifest.csv</strong> — full data export (identity, financials, bank).</li>
          <li>Per-staff folders containing every uploaded document (Aadhaar, PAN, Passbook, Marksheet, Photo).</li>
          <li>Auto-organized by branch and status for instant audit retrieval.</li>
        </ul>
      </div>
    </div>
  );
}
