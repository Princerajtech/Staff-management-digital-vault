import { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { RotateCcw, Trash2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useAuth, hasPerm } from "@/context/AuthContext";

export default function RecycleBin() {
  const [items, setItems] = useState([]);
  const { user } = useAuth();

  const load = async () => {
    try {
      const { data } = await api.get("/staff", { params: { deleted: true } });
      setItems(data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  useEffect(() => { load(); }, []);

  const restore = async (id) => {
    if (!hasPerm(user, "can_restore")) {
      toast.error("Permission Not Granted: Contact Priyanshu Rajput");
      return;
    }
    try {
      await api.post(`/staff/${id}/restore`);
      toast.success("Restored to active records");
      load();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  const purge = async (id) => {
    if (user?.role !== "admin") {
      toast.error("Permission Not Granted: Contact Priyanshu Rajput");
      return;
    }
    if (!window.confirm("This will permanently delete the staff record. Continue?")) return;
    try {
      await api.delete(`/staff/${id}/permanent`);
      toast.success("Permanently deleted");
      load();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  return (
    <div className="p-8 md:p-10 max-w-[1300px]" data-testid="recycle-bin-page">
      <div className="mb-8">
        <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Recovery Zone</div>
        <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Recycle Bin</h1>
        <p className="text-slate-500 mt-2">Restore deleted staff records or purge them permanently.</p>
      </div>

      {items.length === 0 ? (
        <div className="vault-card p-12 text-center">
          <Trash2 className="w-10 h-10 text-slate-300 mx-auto mb-4" />
          <div className="font-display text-xl font-bold text-slate-700">Recycle bin is empty</div>
          <div className="text-sm text-slate-500 mt-1">Deleted staff records will appear here.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {items.map((s) => (
            <div key={s.id} className="vault-card p-5" data-testid={`bin-row-${s.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-display font-bold text-lg">{s.full_name}</div>
                  <div className="text-xs text-slate-500 mt-1">{s.branch} · {s.class_assigned || "—"} · {s.phone || "—"}</div>
                  <div className="text-[11px] text-rose-600 mt-3 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> Deleted on {(s.deleted_at || "").slice(0,10)}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Button size="sm" onClick={() => restore(s.id)} className="bg-emerald-600 hover:bg-emerald-700 text-white" data-testid={`restore-${s.id}`}>
                    <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Restore
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => purge(s.id)} className="border-rose-300 text-rose-600 hover:bg-rose-50" data-testid={`purge-${s.id}`}>
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Purge
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
