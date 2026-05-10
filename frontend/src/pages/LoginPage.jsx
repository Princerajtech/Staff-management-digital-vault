import { useEffect, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import api, { API, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Lock, Mail, KeyRound } from "lucide-react";
import { toast } from "sonner";

export default function LoginPage() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("admin@gardenia.com");
  const [password, setPassword] = useState("Admin@123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [brand, setBrand] = useState({
    school_name: "Gardenia Public School", school_tagline: "Digital Vault ERP",
    login_title: "Sign in to the Vault",
    login_subtitle: "Authorized personnel only. Use your administrator credentials.",
    login_image_file_id: null, school_logo_file_id: null,
  });

  useEffect(() => {
    fetch(`${API}/public/branding`).then((r) => r.json()).then((d) => setBrand((b) => ({ ...b, ...d }))).catch(() => {});
  }, []);

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      await login(email.trim().toLowerCase(), password);
      toast.success("Welcome to the Vault");
      nav("/");
    } catch (err) {
      const msg = formatApiError(err.response?.data?.detail) || "Login failed";
      setError(msg); toast.error(msg);
    } finally { setLoading(false); }
  };

  const bgUrl = brand.login_image_file_id ? `${API}/public/files/${brand.login_image_file_id}` : null;
  const logoUrl = brand.school_logo_file_id ? `${API}/public/files/${brand.school_logo_file_id}` : null;

  return (
    <div className="min-h-screen grid md:grid-cols-2" data-testid="login-page">
      <div className="relative hidden md:flex flex-col justify-between p-12 text-white overflow-hidden"
           style={{
             background: bgUrl
               ? `linear-gradient(160deg, rgba(26,60,90,0.85) 0%, rgba(14,34,54,0.92) 100%), url(${bgUrl}) center/cover`
               : "linear-gradient(160deg, #1a3c5a 0%, #0e2236 100%)"
           }}>
        <div className="absolute inset-0 vault-grain opacity-50" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full"
             style={{ background: "radial-gradient(circle, rgba(245,158,11,0.18), transparent 70%)" }} />
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white/10 backdrop-blur flex items-center justify-center border border-white/20 overflow-hidden">
            {logoUrl ? <img src={logoUrl} alt="logo" className="w-full h-full object-contain p-1" />
              : <ShieldCheck className="w-6 h-6 text-amber-300" />}
          </div>
          <div>
            <div className="text-xs tracking-[0.3em] uppercase text-amber-200/80">{brand.school_name}</div>
            <div className="font-display font-extrabold text-xl">{brand.school_tagline}</div>
          </div>
        </div>

        <div className="relative z-10 max-w-md">
          <h1 className="font-display text-5xl font-black leading-tight">Secure.<br/>Organized.<br/><span className="text-amber-300">Digitalized.</span></h1>
          <p className="mt-6 text-white/70 leading-relaxed">
            Every staff record, every document, sealed in a fortress-grade vault.
          </p>
        </div>

        <div className="relative z-10 text-xs text-white/50 tracking-widest">
          DEVELOPED BY <span className="text-amber-300 font-semibold">PR TECH SRIJAN</span>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 md:p-12 bg-white">
        <form onSubmit={onSubmit} className="w-full max-w-md space-y-7" data-testid="login-form">
          <div>
            <div className="inline-flex items-center gap-2 text-[10px] tracking-[0.3em] text-[#1a3c5a]/70 font-semibold uppercase mb-3">
              <Lock className="w-3.5 h-3.5" /> Secure Gateway
            </div>
            <h2 className="font-display text-4xl font-black text-[#0f172a]" data-testid="login-title-text">{brand.login_title}</h2>
            <p className="text-sm text-slate-500 mt-2">{brand.login_subtitle}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="text-xs uppercase tracking-[0.2em] text-slate-600">Email</Label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                     className="pl-9 h-11" placeholder="admin@gardenia.com" data-testid="login-email" required />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-xs uppercase tracking-[0.2em] text-slate-600">Password</Label>
            <div className="relative">
              <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                     className="pl-9 h-11" placeholder="••••••••" data-testid="login-password" required />
            </div>
          </div>

          {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" data-testid="login-error">{error}</div>}

          <Button type="submit" disabled={loading}
                  className="w-full h-11 bg-[#1a3c5a] hover:bg-[#112a40] text-white font-semibold tracking-wide"
                  data-testid="login-submit">
            {loading ? "AUTHENTICATING…" : "ENTER THE VAULT"}
          </Button>

          <div className="text-xs text-slate-400 pt-4 border-t border-slate-100">
            Default: <span className="text-slate-600 font-mono">admin@gardenia.com</span> / <span className="text-slate-600 font-mono">Admin@123</span>
          </div>
        </form>
      </div>
    </div>
  );
}
