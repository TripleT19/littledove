'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, getErr } from '@/lib/api';
import { toast } from 'sonner';
import {
  Bell, Loader2, RefreshCw, Check, Trash2, CheckCircle2,
  Inbox, X, AlertTriangle, Send, ClipboardList,
  ChevronRight, Filter,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════════════ */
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

type FilterKey = 'all' | 'unread';

/* ══════════════════════════════════════════════════════════════════════
   HELPERS
   ══════════════════════════════════════════════════════════════════════ */
function iconFor(type: string): { icon: React.ElementType; cls: string; label: string } {
  if (type === 'sheet.submitted')
    return { icon: Send,           cls: 'bg-sky-50 text-sky-600 ring-sky-100',          label: 'Submitted' };
  if (type === 'sheet.escalated')
    return { icon: AlertTriangle,  cls: 'bg-amber-50 text-amber-600 ring-amber-100',    label: 'Escalated' };
  if (type === 'sheet.rejected')
    return { icon: X,              cls: 'bg-rose-50 text-rose-600 ring-rose-100',       label: 'Rejected' };
  if (type === 'sheet.approved')
    return { icon: CheckCircle2,   cls: 'bg-emerald-50 text-emerald-600 ring-emerald-100', label: 'Approved' };
  return { icon: ClipboardList,    cls: 'bg-slate-50 text-slate-600 ring-slate-100',     label: 'Update' };
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 30) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

function dayGroup(iso: string): 'Today' | 'Yesterday' | 'This week' | 'Earlier' {
  const d = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000);
  const startOfWeek = new Date(startOfToday.getTime() - 6 * 86400000);

  if (d >= startOfToday) return 'Today';
  if (d >= startOfYesterday) return 'Yesterday';
  if (d >= startOfWeek) return 'This week';
  return 'Earlier';
}

/* ══════════════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════════════ */
export default function NotificationsPage() {
  const router = useRouter();

  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showTypeFilter, setShowTypeFilter] = useState(false);

  /* ══════════════════════════════════════════════════════════════════
     LOAD
     ══════════════════════════════════════════════════════════════════ */
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get('/notifications', {
        params: { limit: 100, unread_only: filter === 'unread' ? 1 : 0 },
      });
      setItems(data.data ?? []);
      setUnread(data.unread_count ?? 0);
    } catch (e) {
      toast.error(getErr(e, 'Failed to load notifications'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const refresh = () => { setRefreshing(true); load(true); };

  /* ══════════════════════════════════════════════════════════════════
     ACTIONS
     ══════════════════════════════════════════════════════════════════ */
  const markRead = async (n: Notification) => {
    if (n.read_at) return;
    try {
      await api.post(`/notifications/${n.id}/read`);
      setItems((prev) =>
        prev.map((x) =>
          x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x
        )
      );
      setUnread((c) => Math.max(0, c - 1));
    } catch (e) { /* silent — non-critical */ }
  };

  const markAllRead = async () => {
    if (unread === 0) return;
    try {
      await api.post('/notifications/read-all');
      setItems((prev) =>
        prev.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() }))
      );
      setUnread(0);
      toast.success('All notifications marked as read');
    } catch (e) { toast.error(getErr(e)); }
  };

  const remove = async (n: Notification) => {
    try {
      await api.delete(`/notifications/${n.id}`);
      setItems((prev) => prev.filter((x) => x.id !== n.id));
      if (!n.read_at) setUnread((c) => Math.max(0, c - 1));
      toast.success('Notification removed');
    } catch (e) { toast.error(getErr(e)); }
  };

  const openNotification = (n: Notification) => {
    markRead(n);
    if (n.action_url) router.push(n.action_url);
  };

  /* ══════════════════════════════════════════════════════════════════
     DERIVED
     ══════════════════════════════════════════════════════════════════ */
  const filtered = useMemo(() => {
    let r = items;
    if (filter === 'unread') r = r.filter((n) => !n.read_at);
    if (typeFilter !== 'all') r = r.filter((n) => n.type === typeFilter);
    return r;
  }, [items, filter, typeFilter]);

  /* Group by day */
  const groups = useMemo(() => {
    const order: Array<'Today' | 'Yesterday' | 'This week' | 'Earlier'> =
      ['Today', 'Yesterday', 'This week', 'Earlier'];
    const buckets: Record<string, Notification[]> = {
      Today: [], Yesterday: [], 'This week': [], Earlier: [],
    };
    filtered.forEach((n) => buckets[dayGroup(n.created_at)].push(n));
    return order
      .filter((k) => buckets[k].length > 0)
      .map((k) => ({ key: k, items: buckets[k] }));
  }, [filtered]);

  const availableTypes = useMemo(() => {
    const s = new Set<string>();
    items.forEach((n) => s.add(n.type));
    return Array.from(s);
  }, [items]);

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="animate-fade-up space-y-4">

      {/* ══════════════════════════════════════════════════════════════
         HEADER
         ══════════════════════════════════════════════════════════════ */}
      <div className="card !p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20">
              <Bell className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-lg font-extrabold text-slate-900">Notifications</div>
              <div className="text-[11px] text-slate-500">
                {unread > 0
                  ? `${unread} unread notification${unread === 1 ? '' : 's'}`
                  : "You're all caught up"}
              </div>
            </div>
          </div>

          <div className="flex gap-2 flex-wrap">
            <button onClick={refresh} disabled={refreshing} className="btn-outline">
              {refreshing
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <RefreshCw className="h-4 w-4" />}
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {unread > 0 && (
              <button onClick={markAllRead} className="btn-accent">
                <Check className="h-4 w-4" />
                <span className="hidden sm:inline">Mark all read</span>
                <span className="sm:hidden">Read all</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
         FILTER BAR
         ══════════════════════════════════════════════════════════════ */}
      <div className="card !p-0 overflow-hidden">
        <div className="flex border-b border-slate-100">
          {([
            { key: 'all',    label: 'All',    icon: Inbox },
            { key: 'unread', label: 'Unread', icon: Bell },
          ] as const).map(({ key, label, icon: Icon }) => {
            const active = filter === key;
            const count = key === 'unread' ? unread : items.length;
            return (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-[12px] font-semibold transition ${
                  active
                    ? 'text-sky-700 border-b-2 border-sky-500 -mb-px bg-sky-50/40'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {count > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                    active ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="flex-1" />

          {availableTypes.length > 0 && (
            <button
              onClick={() => setShowTypeFilter((v) => !v)}
              className={`flex items-center gap-1.5 px-4 py-3 text-[12px] font-semibold transition ${
                showTypeFilter || typeFilter !== 'all'
                  ? 'text-sky-700 bg-sky-50/40'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Type</span>
              {typeFilter !== 'all' && (
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              )}
            </button>
          )}
        </div>

        {showTypeFilter && availableTypes.length > 0 && (
          <div className="px-3 py-3 border-b border-slate-100 bg-slate-50/40 flex flex-wrap gap-1.5">
            <button
              onClick={() => setTypeFilter('all')}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                typeFilter === 'all'
                  ? 'bg-sky-500 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-sky-300'
              }`}
            >
              All types
            </button>
            {availableTypes.map((t) => {
              const meta = iconFor(t);
              const active = typeFilter === t;
              return (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-sky-500 text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-sky-300'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════
         LIST
         ══════════════════════════════════════════════════════════════ */}
      {loading && items.length === 0 ? (
        <div className="card py-16 grid place-items-center">
          <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
          <div className="text-[12px] text-slate-500 mt-2">Loading notifications…</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card py-16 text-center">
          <div className="grid h-14 w-14 mx-auto place-items-center rounded-full bg-slate-100 text-slate-400">
            <Bell className="h-6 w-6" />
          </div>
          <div className="text-[14px] font-semibold text-slate-700 mt-3">
            {filter === 'unread'
              ? 'No unread notifications'
              : typeFilter !== 'all'
                ? 'No notifications of this type'
                : 'No notifications yet'}
          </div>
          <div className="text-[12px] text-slate-500 mt-1 max-w-xs mx-auto">
            {filter === 'unread'
              ? "You're all caught up."
              : 'Daily sheet updates — submitted, escalated, rejected, or approved — will appear here.'}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.key} className="space-y-2">
              {/* Day group label */}
              <div className="flex items-center gap-2 px-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {group.key}
                </div>
                <div className="flex-1 h-px bg-slate-100" />
                <div className="text-[10px] text-slate-400">
                  {group.items.length}
                </div>
              </div>

              {/* Notifications in this group */}
              <div className="card !p-0 overflow-hidden divide-y divide-slate-100">
                {group.items.map((n) => (
                  <NotificationCard
                    key={n.id}
                    n={n}
                    onOpen={() => openNotification(n)}
                    onMarkRead={() => markRead(n)}
                    onRemove={() => remove(n)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   NOTIFICATION CARD
   ══════════════════════════════════════════════════════════════════════ */
function NotificationCard({
  n, onOpen, onMarkRead, onRemove,
}: {
  n: Notification;
  onOpen: () => void;
  onMarkRead: () => void;
  onRemove: () => void;
}) {
  const unread = !n.read_at;
  const meta = iconFor(n.type);
  const Icon = meta.icon;

  return (
    <div
      className={`group relative flex items-start gap-3 p-3.5 sm:p-4 transition ${
        unread ? 'bg-sky-50/30' : 'hover:bg-slate-50/60'
      }`}
    >
      {/* Unread accent stripe */}
      {unread && (
        <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-gradient-to-b from-sky-500 to-emerald-500" />
      )}

      {/* Icon */}
      <button
        onClick={onOpen}
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 transition hover:scale-105 active:scale-95 ${meta.cls}`}
        aria-label={`Open: ${n.title}`}
      >
        <Icon className="h-4.5 w-4.5" />
      </button>

      {/* Content */}
      <button
        onClick={onOpen}
        className="flex-1 min-w-0 text-left"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <div className={`text-[13px] truncate ${
            unread ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
          }`}>
            {n.title}
          </div>
          {unread && (
            <span className="inline-flex items-center rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sky-700 ring-1 ring-sky-200">
              New
            </span>
          )}
        </div>

        {n.body && (
          <div className="text-[12px] text-slate-600 mt-1 leading-relaxed break-words line-clamp-3">
            {n.body}
          </div>
        )}

        <div className="flex items-center gap-2 mt-1.5 text-[10px] text-slate-400">
          <span>{timeAgo(n.created_at)}</span>
          <span>·</span>
          <span className="uppercase tracking-wider font-semibold">{meta.label}</span>
        </div>
      </button>

      {/* Row actions */}
      <div className="flex items-center gap-0.5 shrink-0">
        {unread && (
          <button
            onClick={onMarkRead}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600 transition"
            title="Mark as read"
            aria-label="Mark as read"
          >
            <CheckCircle2 className="h-4 w-4" />
          </button>
        )}
        <button
          onClick={onRemove}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition"
          title="Delete"
          aria-label="Delete notification"
        >
          <Trash2 className="h-4 w-4" />
        </button>
        {n.action_url && (
          <button
            onClick={onOpen}
            className="hidden sm:grid place-items-center rounded-lg p-1.5 text-slate-300 group-hover:text-sky-500 transition"
            aria-label="Open"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}