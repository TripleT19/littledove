'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  Bell, X, ClipboardList, AlertTriangle, CheckCircle2,
  Send, Loader2, Check,
} from 'lucide-react';

const POLL_INTERVAL = 30_000;

interface Notification {
  id: number;
  type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
  data: any;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/notifications', { params: { limit: 8 } });
      setItems(data.data ?? []);
      setUnread(data.unread_count ?? 0);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  const fetchCount = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications/unread-count');
      setUnread(data.count ?? 0);
    } catch { /* silent */ }
  }, []);

  // Poll unread count + refresh on tab focus
  useEffect(() => {
    fetchCount();
    const id = setInterval(fetchCount, POLL_INTERVAL);
    const onFocus = () => fetchCount();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchCount]);

  // Fetch the list when the dropdown opens
  useEffect(() => {
    if (open) fetchList();
  }, [open, fetchList]);

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const markRead = async (id: number) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setItems((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n
        )
      );
      setUnread((c) => Math.max(0, c - 1));
    } catch { /* silent */ }
  };

  const markAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      setItems((prev) =>
        prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() }))
      );
      setUnread(0);
    } catch { /* silent */ }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={`relative grid h-10 w-10 place-items-center rounded-xl transition ${
          open
            ? 'bg-sky-100 text-sky-700'
            : 'text-slate-600 hover:bg-slate-100 active:bg-slate-200'
        }`}
        aria-label="Notifications"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 grid place-items-center rounded-full bg-rose-500 text-white text-[9px] font-bold ring-2 ring-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 top-full mt-2 w-[360px] max-w-[calc(100vw-1.5rem)] rounded-2xl bg-white shadow-xl ring-1 ring-slate-200 overflow-hidden z-50 animate-fade-up"
          role="menu"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="text-[13px] font-bold text-slate-900">Notifications</div>
              {unread > 0 && (
                <span className="inline-flex items-center rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-100">
                  {unread} new
                </span>
              )}
            </div>
            {unread > 0 && (
              <button
                onClick={markAllRead}
                className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 inline-flex items-center gap-1"
              >
                <Check className="h-3 w-3" />
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[420px] overflow-y-auto">
            {loading ? (
              <div className="py-10 grid place-items-center">
                <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center">
                <Bell className="h-6 w-6 mx-auto text-slate-300 mb-2" />
                <div className="text-[12px] font-semibold text-slate-600">
                  No notifications
                </div>
                <div className="text-[11px] text-slate-400">You're all caught up.</div>
              </div>
            ) : (
              items.map((n) => (
                <NotificationRow
                  key={n.id}
                  n={n}
                  onClick={() => { markRead(n.id); setOpen(false); }}
                />
              ))
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-slate-100">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-center text-[12px] font-semibold text-sky-600 hover:bg-sky-50 transition"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   ROW
   ══════════════════════════════════════════════════════════════════════ */
function NotificationRow({ n, onClick }: { n: Notification; onClick: () => void }) {
  const unread = !n.read_at;
  const { icon: Icon, cls } = iconFor(n.type);

  const Wrapper: any = n.action_url ? Link : 'div';
  const href = n.action_url || '#';

  return (
    <Wrapper
      href={href}
      onClick={onClick}
      className={`flex items-start gap-3 px-4 py-3 border-b border-slate-50 last:border-0 transition cursor-pointer ${
        unread ? 'bg-sky-50/40 hover:bg-sky-50' : 'hover:bg-slate-50'
      }`}
    >
      <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ${cls}`}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <div
            className={`text-[12px] truncate flex-1 ${
              unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
            }`}
          >
            {n.title}
          </div>
          {unread && <span className="h-1.5 w-1.5 rounded-full bg-sky-500 shrink-0" />}
        </div>
        {n.body && (
          <div className="text-[11px] text-slate-500 truncate mt-0.5">{n.body}</div>
        )}
        <div className="text-[10px] text-slate-400 mt-1">{timeAgo(n.created_at)}</div>
      </div>
    </Wrapper>
  );
}

export function iconFor(type: string): { icon: React.ElementType; cls: string } {
  if (type === 'sheet.submitted')
    return { icon: Send, cls: 'bg-sky-50 text-sky-600 ring-sky-100' };
  if (type === 'sheet.escalated')
    return { icon: AlertTriangle, cls: 'bg-amber-50 text-amber-600 ring-amber-100' };
  if (type === 'sheet.rejected')
    return { icon: X, cls: 'bg-rose-50 text-rose-600 ring-rose-100' };
  if (type === 'sheet.approved')
    return { icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-600 ring-emerald-100' };
  return { icon: ClipboardList, cls: 'bg-sky-50 text-sky-600 ring-sky-100' };
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}