'use client';

import {
  createContext, useContext, useEffect, useState, ReactNode, useCallback,
} from 'react';
import { getPublicSettings } from './api';
import { applyRuntimeSettings, SITE } from './config';

export interface SiteSettings {
  company_name: string;
  company_tagline: string;
  company_description: string;
  contact_phone: string;
  contact_email: string;
  whatsapp_number: string;
  physical_address: string;
  office_hours: string;
  facebook_url: string;
  instagram_url: string;
  twitter_url: string;
  tiktok_url: string;
  footer_description: string;
  [key: string]: string;
}

const DEFAULTS: SiteSettings = {
  company_name:        SITE.name,
  company_tagline:     'Multi-Service',
  company_description: 'Serving UNILIA students and staff with quality dining and safe, modern hostel accommodation.',
  contact_phone:       SITE.phone,
  contact_email:       SITE.email,
  whatsapp_number:     SITE.whatsapp,
  physical_address:    "UNILIA Laws Campus, Lilongwe, Malawi",
  office_hours:        'Mon–Sun · 6am–9pm',
  facebook_url:        '',
  instagram_url:       '',
  twitter_url:         '',
  tiktok_url:          '',
  footer_description:  'Serving UNILIA students and staff with quality dining and safe, modern hostel accommodation.',
};

interface Ctx {
  settings: SiteSettings;
  loading: boolean;
  refresh: () => Promise<void>;
  whatsappLink: (message?: string) => string;
}

const SiteCtx = createContext<Ctx>({
  settings: DEFAULTS,
  loading: true,
  refresh: async () => {},
  whatsappLink: () => '#',
});

export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULTS);
  const [loading, setLoading]   = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await getPublicSettings();
      const merged = { ...DEFAULTS, ...data } as SiteSettings;
      setSettings(merged);
      applyRuntimeSettings(merged);
    } catch {
      /* keep defaults */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const whatsappLink = (message?: string) => {
    const num = (settings.whatsapp_number || '').replace(/\D/g, '');
    if (!num) return '#';
    return message
      ? `https://wa.me/${num}?text=${encodeURIComponent(message)}`
      : `https://wa.me/${num}`;
  };

  return (
    <SiteCtx.Provider value={{ settings, loading, refresh, whatsappLink }}>
      {children}
    </SiteCtx.Provider>
  );
}

export const useSiteSettings = () => useContext(SiteCtx);
