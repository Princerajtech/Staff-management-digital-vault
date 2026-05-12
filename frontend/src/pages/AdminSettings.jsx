import { useEffect, useRef, useState } from "react";
import api, { API, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Settings, Save, ImagePlus, Hash, Building2, Type } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";

export default function AdminSettings() {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);
  const loginRef = useRef(null);
  const logoRef = useRef(null);

  useEffect(() => {
    api.get("/settings").then((r) => setS(r.data)).catch(() => {});
  }, []);

  if (user?.role !== "admin") {
    return <div className="p-10"><div className="vault-card p-12 text-center max-w-md mx-auto">
      <div className="font-display text-xl font-bold">Permission Not Granted</div>
      <div className="text-sm text-slate-500 mt-2">Contact <strong>Priyanshu Rajput</strong> for admin access.</div>
    </div></div>;
  }

  if (!s) return <div className="p-10 text-slate-400">Loading…</div>;

  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await api.put("/settings", {
        school_name: s.school_name,
        school_tagline: s.school_tagline,
        login_title: s.login_title,
        login_subtitle: s.login_subtitle,
        id_prefix: s.id_prefix,
        id_next_number: parseInt(s.id_next_number) || 1001,
        id_padding: parseInt(s.id_padding) || 0,
      });
      toast.success("Settings saved");
      refreshBranding();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
    finally { setSaving(false); }
  };

  const uploadImage = async (slot, file) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("slot", slot);
      fd.append("file", file);
      const { data } = await api.post("/settings/upload-image", fd, { headers: { "Content-Type": "multipart/form-data" } });
      const updated = await api.get("/settings");
      setS(updated.data);
      refreshBranding();
      toast.success("Image uploaded");
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail) || "Upload failed"); }
  };

  const previewUrl = (id) => id ? `${API}/public/files/${id}` : null;

  return (
    <div className="p-8 md:p-10 max-w-[1200px]" data-testid="admin-settings-page">
      <div className="flex items-end justify-between mb-8 flex-wrap gap-4">
        <div>
          <div className="text-[11px] tracking-[0.3em] uppercase text-[#1a3c5a]/70 font-semibold">Configuration</div>
          <h1 className="font-display text-4xl md:text-5xl font-black text-[#0f172a] mt-2">Admin Control Panel</h1>
          <p className="text-slate-500 mt-2">Customize school identity, login page branding & staff ID format.</p>
        </div>
        <Button onClick={save} disabled={saving} className="bg-[#1a3c5a] hover:bg-[#112a40] h-11 px-5" data-testid="save-settings-btn">
          <Save className="w-4 h-4 mr-2" /> {saving ? "Saving…" : "Save Settings"}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* School identity */}
        <div className="vault-card p-7">
          <div className="flex items-center gap-2 mb-5">
            <Building2 className="w-5 h-5 text-[#1a3c5a]" />
            <div className="font-display text-xl font-bold">School Identity</div>
          </div>
          <div className="space-y-4">
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">School Name</Label>
              <Input value={s.school_name || ""} onChange={(e) => set("school_name", e.target.value)} data-testid="setting-school-name" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Tagline</Label>
              <Input value={s.school_tagline || ""} onChange={(e) => set("school_tagline", e.target.value)} data-testid="setting-school-tagline" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">School Logo</Label>
              <div className="flex items-center gap-4 mt-2">
                <div onClick={() => logoRef.current?.click()}
                     className="w-24 h-24 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center cursor-pointer overflow-hidden hover:border-[#1a3c5a]/60"
                     data-testid="logo-uploader">
                  {s.school_logo_file_id ? <img src={previewUrl(s.school_logo_file_id)} alt="" className="w-full h-full object-contain p-2" />
                    : <ImagePlus className="w-6 h-6 text-slate-400" />}
                </div>
                <input ref={logoRef} type="file" accept="image/*" className="hidden"
                       onChange={(e) => uploadImage("school_logo", e.target.files?.[0])} />
                <div className="text-xs text-slate-500">Square logo recommended (PNG/SVG-style PNG, max 8MB).</div>
              </div>
            </div>
          </div>
        </div>

        {/* Login page */}
        <div className="vault-card p-7">
          <div className="flex items-center gap-2 mb-5">
            <Type className="w-5 h-5 text-[#1a3c5a]" />
            <div className="font-display text-xl font-bold">Login Page</div>
          </div>
          <div className="space-y-4">
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Login Title</Label>
              <Input value={s.login_title || ""} onChange={(e) => set("login_title", e.target.value)} data-testid="setting-login-title" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Login Subtitle</Label>
              <Textarea rows={2} value={s.login_subtitle || ""} onChange={(e) => set("login_subtitle", e.target.value)} data-testid="setting-login-subtitle" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Login Background Image</Label>
              <div onClick={() => loginRef.current?.click()}
                   className="mt-2 h-40 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center cursor-pointer overflow-hidden hover:border-[#1a3c5a]/60"
                   data-testid="login-image-uploader">
                {s.login_image_file_id ? <img src={previewUrl(s.login_image_file_id)} alt="" className="w-full h-full object-cover" />
                  : <div className="text-center text-slate-400"><ImagePlus className="w-7 h-7 mx-auto mb-2" /><div className="text-xs">Upload background</div></div>}
              </div>
              <input ref={loginRef} type="file" accept="image/*" className="hidden"
                     onChange={(e) => uploadImage("login_image", e.target.files?.[0])} />
              <div className="text-xs text-slate-500 mt-2">Wide image recommended. Will be overlaid with brand color on login screen.</div>
            </div>
          </div>
        </div>

        {/* Staff ID format */}
        <div className="vault-card p-7 lg:col-span-2">
          <div className="flex items-center gap-2 mb-5">
            <Hash className="w-5 h-5 text-[#1a3c5a]" />
            <div className="font-display text-xl font-bold">Staff ID Generator</div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Prefix</Label>
              <Input value={s.id_prefix || ""} onChange={(e) => set("id_prefix", e.target.value)} placeholder="GPS-" data-testid="setting-prefix" />
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Next Number</Label>
              <Input type="number" value={s.id_next_number ?? 1001} onChange={(e) => set("id_next_number", e.target.value)} data-testid="setting-next-num" />
              <div className="text-[11px] text-slate-500 mt-1">The next staff added will get this number.</div>
            </div>
            <div>
              <Label className="text-[10px] uppercase tracking-wider text-slate-500">Zero-Padding Width</Label>
              <Input type="number" value={s.id_padding ?? 0} onChange={(e) => set("id_padding", e.target.value)} placeholder="4" data-testid="setting-padding" />
              <div className="text-[11px] text-slate-500 mt-1">e.g. 4 → "0001". 0 = no padding.</div>
            </div>
          </div>
          <div className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Preview</div>
            <div className="font-display font-black text-2xl text-[#1a3c5a] mt-1" data-testid="id-preview">
              {(s.id_prefix || "")}{(parseInt(s.id_padding) || 0) > 0
                ? String(parseInt(s.id_next_number) || 1001).padStart(parseInt(s.id_padding), "0")
                : (parseInt(s.id_next_number) || 1001)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
