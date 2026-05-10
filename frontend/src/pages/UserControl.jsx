import { useEffect, useState } from "react";
import api, { formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { UserPlus, Trash2, KeyRound, Shield } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

const PERM_LABELS = {
  can_add_staff: "Add Staff",
  can_edit_staff: "Edit Staff",
  can_delete_staff: "Delete Staff",
  can_view_records: "View Records",
  can_backup: "Data Backup",
  can_manage_users: "Manage Users",
  can_restore: "Restore from Bin",
};

const defaultPerms = {
  can_add_staff: true, can_edit_staff: true, can_delete_staff: false,
  can_view_records: true, can_backup: false, can_manage_users: false, can_restore: false,
};

export default function UserControl() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ email: "", name: "", password: "", role: "staff", permissions: defaultPerms });

  const load = async () => {
    try {
      const { data } = await api.get("/users");
      setUsers(data);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };
  useEffect(() => { load(); }, []);

  if (me?.role !== "admin") {
    return (
      <div className="p-10">
        <div className="vault-card p-12 text-center max-w-md mx-auto">
          <Shield className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <div className="font-display text-xl font-bold">Permission Not Granted</div>
          <div className="text-sm text-slate-500 mt-2">Contact <strong>Priyanshu Rajput</strong> for admin access.</div>
        </div>
      </div>
    );
  }

  const startCreate = () => {
    setEditing(null);
    setForm({ email: "", name: "", password: "", role: "staff", permissions: defaultPerms });
    setOpen(true);
  };
  const startEdit = (u) => {
    setEditing(u);
    setForm({ email: u.email, name: u.name, password: "", role: u.role, permissions: { ...defaultPerms, ...(u.permissions || {}) } });
    setOpen(true);
  };

  const save = async () => {
    try {
      if (editing) {
        const payload = { name: form.name, role: form.role, permissions: form.permissions };
        if (form.password) payload.password = form.password;
        await api.patch(`/users/${editing.id}`, payload);
        toast.success("User updated");
      } else {
        if (!form.email || !form.password) return toast.error("Email and password required");
        await api.post("/users", form);
        toast.success("User created");
      }
      setOpen(false);
      load();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this user?")) return;
    try {
      await api.delete(`/users/${id}`);
      toast.success("User deleted");
      load();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    }
  };

  return (
    <div className="p-8 md:p-10 max-w-[1300px]" data-testid="user-control-page">
      <div className="flex items-end justify-between mb-8">
        <div>
          <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Access Console</div>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">User Control</h1>
          <p className="text-slate-500 mt-2">Manage who can access what — fine-grained permissions per user.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="bg-[#1a3c5a] hover:bg-[#112a40] h-11 px-5" onClick={startCreate} data-testid="add-user-btn">
              <UserPlus className="w-4 h-4 mr-2" /> Add User
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl" data-testid="user-dialog">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">{editing ? "Edit User" : "Add User"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs uppercase tracking-wider text-slate-600">Name</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="user-name" />
                </div>
                <div>
                  <Label className="text-xs uppercase tracking-wider text-slate-600">Email</Label>
                  <Input type="email" value={form.email} disabled={!!editing}
                         onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="user-email" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs uppercase tracking-wider text-slate-600">{editing ? "New Password (optional)" : "Password"}</Label>
                  <Input type="password" value={form.password}
                         onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="user-password" />
                </div>
                <div>
                  <Label className="text-xs uppercase tracking-wider text-slate-600">Role</Label>
                  <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                    <SelectTrigger data-testid="user-role"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">Admin</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wider text-slate-600">Permissions</Label>
                <div className="grid grid-cols-2 gap-3 mt-2 p-4 rounded-lg bg-slate-50 border border-slate-200">
                  {Object.entries(PERM_LABELS).map(([k, label]) => (
                    <label key={k} className="flex items-center justify-between gap-3 text-sm">
                      <span>{label}</span>
                      <Switch checked={form.permissions[k]}
                              onCheckedChange={(v) => setForm({ ...form, permissions: { ...form.permissions, [k]: v } })}
                              data-testid={`perm-${k}`} />
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={save} className="bg-[#1a3c5a] hover:bg-[#112a40]" data-testid="save-user-btn">
                <KeyRound className="w-4 h-4 mr-2" /> {editing ? "Update" : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {users.map((u) => (
          <div key={u.id} className="vault-card p-5" data-testid={`user-card-${u.id}`}>
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <div className="font-display text-lg font-bold">{u.name}</div>
                  <span className={`vault-pill ${u.role === "admin" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-700"}`}>{u.role}</span>
                </div>
                <div className="text-sm text-slate-500 mt-1">{u.email}</div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {Object.entries(PERM_LABELS).map(([k, l]) => (
                    <span key={k} className={`text-[10px] px-2 py-1 rounded ${u.permissions?.[k] || u.role === "admin" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-400 line-through"}`}>{l}</span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Button size="sm" variant="outline" onClick={() => startEdit(u)} data-testid={`edit-user-${u.id}`}>Edit</Button>
                {u.id !== me.id && (
                  <Button size="sm" variant="outline" onClick={() => remove(u.id)} className="border-rose-300 text-rose-600 hover:bg-rose-50" data-testid={`del-user-${u.id}`}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
