'use client';

import { useEffect, useState, useCallback } from 'react';
import { api, getErr } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ResponsiveTabs } from '@/components/ResponsiveTabs';
import { toast } from 'sonner';
import {
  Loader2, RefreshCw, Building2, Store, BookOpen, Quote, Settings,
} from 'lucide-react';

import { HostelsTab } from './_components/HostelsTab';
import { OutletsTab } from './_components/OutletsTab';
import { MenusTab }   from './_components/MenusTab';
import { TestimonialsTab } from './_components/TestimonialsTab';
import { SettingsTab } from './_components/SettingsTab';

type Tab = 'hostels' | 'outlets' | 'menus' | 'testimonials' | 'settings';

export default function WebsiteContentPage() {
  const [tab, setTab] = useState<Tab>('hostels');

  const [hostels, setHostels] = useState<any[]>([]);
  const [outlets, setOutlets] = useState<any[]>([]);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [h, o, t, s] = await Promise.all([
        api.get('/website-content/hostels').catch(() => ({ data: [] })),
        api.get('/website-content/outlets').catch(() => ({ data: [] })),
        api.get('/website-content/testimonials').catch(() => ({ data: [] })),
        api.get('/website-content/settings').catch(() => ({ data: {} })),
      ]);
      setHostels(Array.isArray(h.data) ? h.data : []);
      setOutlets(Array.isArray(o.data) ? o.data : []);
      setTestimonials(Array.isArray(t.data) ? t.data : []);
      setSettings(s.data || {});
    } catch (e) {
      toast.error(getErr(e, 'Failed to load content'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Website Content"
        subtitle="Manage what appears on littledoveinvestments.com"
        action={
          <button onClick={load} disabled={loading} className="btn-outline">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="hidden sm:inline">Refresh</span>
          </button>
        }
      />

      <div className="mb-4">
        <ResponsiveTabs
          tabs={[
            { key: 'hostels'      as Tab, label: 'Hostels',       icon: Building2 },
            { key: 'outlets'      as Tab, label: 'Restaurants',   icon: Store },
            { key: 'menus'        as Tab, label: 'Menus',         icon: BookOpen },
            { key: 'testimonials' as Tab, label: 'Testimonials',  icon: Quote },
            { key: 'settings'     as Tab, label: 'Site Settings', icon: Settings },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'hostels' && (
        <HostelsTab hostels={hostels} onReload={load} />
      )}
      {tab === 'outlets' && (
        <OutletsTab outlets={outlets} onReload={load} />
      )}
      {tab === 'menus' && (
        <MenusTab outlets={outlets} onReload={load} />
      )}
      {tab === 'testimonials' && (
        <TestimonialsTab testimonials={testimonials} onReload={load} />
      )}
      {tab === 'settings' && (
        <SettingsTab settings={settings} onReload={load} />
      )}
    </div>
  );
}