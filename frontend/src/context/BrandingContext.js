import { createContext, useContext, useEffect, useState } from "react";
import { API } from "@/lib/api";

const BrandingContext = createContext(null);

const DEFAULT_BRAND = {
  school_name: "Gardenia Public School",
  school_tagline: "Digital Vault ERP",
  login_title: "Sign in to the Vault",
  login_subtitle: "Authorized personnel only. Use your administrator credentials.",
  login_image_file_id: null,
  school_logo_file_id: null,
};

export function BrandingProvider({ children }) {
  const [brand, setBrand] = useState(DEFAULT_BRAND);

  const refresh = async () => {
    try {
      const r = await fetch(`${API}/public/branding`);
      if (r.ok) {
        const data = await r.json();
        setBrand((b) => ({ ...b, ...data }));
      }
    } catch {}
  };

  useEffect(() => { refresh(); }, []);

  return (
    <BrandingContext.Provider value={{ brand, refresh }}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext) || { brand: DEFAULT_BRAND, refresh: () => {} };
}

export function logoUrl(fileId) {
  return fileId ? `${API}/public/files/${fileId}` : null;
}
