import { useEffect, useMemo, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { History, RefreshCw, Search, User, Clock } from "lucide-react";
import { toast } from "sonner";

export default function ActivityHistory() {
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState("all");
  const [action, setAction] = useState("all");
  const [search, setSearch] = useState("");

  const load = async () => {
    try {
      const params = {};
      if (userId !== "all") params.user_id = userId;
      if (action !== "all") params.action = action;
      const { data } = await api.get("/activity", { params });
      setItems(data || []);
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail) || "Failed"); }
  };

  useEffect(() => {
    api.get("/users").then((r) => setUsers(r.data || [])).catch(() => {});
    load();
    /* eslint-disable-next-line */
  }, [userId, action]);

  const actions = useMemo(() => Array.from(new Set(items.map((i) => i.action))).sort(), [items]);
  const filtered = useMemo(() => {
    if (!search) return items;
    const q = search.toLowerCase();
    return items.filter((i) =>
      (i.user_name || "").toLowerCase().includes(q) ||
      (i.user_email || "").toLowerCase().includes(q) ||
      (i.action || "").toLowerCase().includes(q) ||
      (i.details || "").toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <div className="p-8 md:p-10 max-w-[1300px]" data-testid="activity-page">
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Audit Trail</div>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Activity History</h1>
          <p className="text-slate-500 mt-2">Every action across the vault, traceable to a user.</p>
        </div>
        <Button onClick={load} variant="outline" className="h-11" data-testid="refresh-activity">
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      <div className="vault-card p-4 mb-6 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9 h-10" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="activity-search" />
        </div>
        <Select value={userId} onValueChange={setUserId}>
          <SelectTrigger className="h-10" data-testid="activity-user"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Users</SelectItem>
            {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.email})</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="h-10" data-testid="activity-action"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Actions</SelectItem>
            {actions.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="vault-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-left text-[11px] tracking-[0.18em] uppercase text-slate-600">
                <th className="p-4">When</th>
                <th className="p-4">User</th>
                <th className="p-4">Action</th>
                <th className="p-4">Target</th>
                <th className="p-4">Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan="5" className="p-10 text-center text-slate-400">No activity yet.</td></tr>}
              {filtered.map((it) => (
                <tr key={it.id} className="border-b border-slate-100 hover:bg-slate-50/50" data-testid={`activity-row-${it.id}`}>
                  <td className="p-4 text-xs text-slate-600 font-mono">
                    <div className="flex items-center gap-1"><Clock className="w-3 h-3" /> {(it.at || "").replace("T", " ").slice(0, 19)}</div>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <div>
                        <div className="font-semibold">{it.user_name || "—"}</div>
                        <div className="text-[10px] text-slate-500">{it.user_email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4"><span className="vault-pill bg-indigo-50 text-indigo-700">{it.action}</span></td>
                  <td className="p-4 text-slate-600 text-xs">{it.target_type || "—"}{it.target_id ? ` · ${it.target_id.slice(0,8)}` : ""}</td>
                  <td className="p-4 text-slate-600 text-xs">{it.details || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
