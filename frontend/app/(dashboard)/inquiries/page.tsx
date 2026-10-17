'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Loader2, Search, X, Mail, Phone, Clock, Filter, Inbox,
  AlertCircle, RefreshCw, Send, User, CheckCircle2, ChevronRight,
  Trash2, MessageSquare, Briefcase, Coffee, ShoppingBag, BedDouble,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { useDialog } from '@/components/ui/DialogProvider';
import { api, getErr } from '@/lib/api';
import { fmtDate, fmtRelative, cn } from '@/lib/utils';
import { toast } from 'sonner';

/* ══════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════ */

interface Reply {
  id: number;
  body: string;
  sent_by_email: boolean;
  sent_at: string | null;
  created_at: string | null;
  user: { id: number; name: string } | null;
}

interface Inquiry {
  id: number;
  reference: string;
  type: 'contact' | 'hostel' | 'meal_plan' | 'catering' | 'career' | 'other';
  status: 'new' | 'contacted' | 'converted' | 'closed';
  full_name: string;
  email: string | null;
  phone: string | null;
  subject: string | null;
  message: string | null;
  internal_notes: string | null;
  source: string;
  replies_count: number;
  replies: Reply[];
  created_at: string | null;
  updated_at: string | null;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  new:       { label: 'New',       cls: 'bg-sky-100 text-sky-800' },
  contacted: { label: 'Contacted', cls: 'bg-amber-100 text-amber-800' },
  converted: { label: 'Converted', cls: 'bg-emerald-100 text-emerald-800' },
  closed:    { label: 'Closed',    cls: 'bg-slate-100 text-slate-600' },
};

const TYPE_META: Record<string, { label: string; icon: React.ElementType }> = {
  contact:   { label: 'General',   icon: MessageSquare },
  hostel:    { label: 'Hostel',    icon: BedDouble },
  meal_plan: { label: 'Meal plan', icon: ShoppingBag },
  catering:  { label: 'Catering',  icon: Coffee },
  career:    { label: 'Career',    icon: Briefcase },
  other:     { label: 'Other',     icon: User },
};

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default function InquiriesPage() {
  const [items, setItems] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState('');

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | Inquiry['status']>('all');
  const [type, setType] = useState<'all' | Inquiry['type']>('all');

  const [active, setActive] = useState<Inquiry | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true); else setRefreshing(true);
    try {
      const { data } = await api.get<Inquiry[]>('/inquiries');
      setItems(Array.isArray(data) ? data : []);
      setErr('');
    } catch (e) {
      setErr(getErr(e, 'Could not load inquiries.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    let list = items;
    if (status !== 'all') list = list.filter((i) => i.status === status);
    if (type !== 'all') list = list.filter((i) => i.type === type);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((i) =>
        i.full_name.toLowerCase().includes(q) ||
        (i.email ?? '').toLowerCase().includes(q) ||
        (i.subject ?? '').toLowerCase().includes(q) ||
        i.reference.toLowerCase().includes(q) ||
        (i.message ?? '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [items, status, type, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: items.length };
    for (const i of items) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [items]);

  const hasFilters = search || status !== 'all' || type !== 'all';
  const clearFilters = () => { setSearch(''); setStatus('all'); setType('all'); };

  return (
    <Section>
      <Container>
        <div className="max-w-6xl mx-auto">
          <div className="flex items-start justify-between gap-3 flex-wrap mb-6">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Inbox</h1>
              <p className="text-[13px] text-slate-500 mt-1">
                Messages submitted through the website contact form.
              </p>
            </div>
            <button onClick={() => load(true)} disabled={refreshing} className="btn-outline btn-sm">
              <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Refresh
            </button>
          </div>

          {err && (
            <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 mb-4 text-[13px] text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {err}
            </div>
          )}

          <div className="card !p-3 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  className="input pl-10 pr-10"
                  placeholder="Search by name, email, subject, reference…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                )}
              </div>

              <select
                className="input w-auto min-w-[130px]"
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
              >
                <option value="all">All statuses ({counts.all ?? 0})</option>
                <option value="new">New ({counts.new ?? 0})</option>
                <option value="contacted">Contacted ({counts.contacted ?? 0})</option>
                <option value="converted">Converted ({counts.converted ?? 0})</option>
                <option value="closed">Closed ({counts.closed ?? 0})</option>
              </select>

              <select
                className="input w-auto min-w-[130px]"
                value={type}
                onChange={(e) => setType(e.target.value as any)}
              >
                <option value="all">All types</option>
                <option value="contact">General</option>
                <option value="hostel">Hostel</option>
                <option value="meal_plan">Meal plan</option>
                <option value="catering">Catering</option>
                <option value="career">Career</option>
                <option value="other">Other</option>
              </select>
            </div>

            {hasFilters && (
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> of {items.length}</span>
                <button onClick={clearFilters} className="text-sky-600 hover:text-sky-700 font-semibold">
                  Clear filters
                </button>
              </div>
            )}
          </div>

          {loading && items.length === 0 ? (
            <div className="card p-12 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
              <p className="mt-3 text-[13px] text-slate-500">Loading inbox…</p>
            </div>
          ) : items.length === 0 ? (
            <div className="card p-12 text-center">
              <Inbox className="h-9 w-9 text-slate-300 mx-auto" />
              <h3 className="mt-3 text-[15px] font-bold text-slate-900">Inbox is empty</h3>
              <p className="mt-1 text-[13px] text-slate-500 max-w-md mx-auto">
                Messages from the contact form will appear here.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="card p-12 text-center">
              <Filter className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="mt-2 text-[13px] text-slate-600">No messages match your filters.</p>
              <button onClick={clearFilters} className="btn-outline mt-4">Clear filters</button>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((i) => (
                <InquiryRow key={i.id} inquiry={i} onClick={() => setActive(i)} />
              ))}
            </div>
          )}
        </div>
      </Container>

      {active && (
        <InquiryModal
          inquiry={active}
          onClose={() => setActive(null)}
          onUpdate={(fresh) => {
            setItems((prev) => prev.map((x) => (x.id === fresh.id ? fresh : x)));
            setActive(fresh);
          }}
          onDelete={() => {
            setItems((prev) => prev.filter((x) => x.id !== active.id));
            setActive(null);
          }}
        />
      )}
    </Section>
  );
}

/* ══════════════════════════════════════════════════════════════
   ROW
   ══════════════════════════════════════════════════════════════ */

function InquiryRow({ inquiry, onClick }: { inquiry: Inquiry; onClick: () => void }) {
  const statusMeta = STATUS_META[inquiry.status] ?? STATUS_META.new;
  const typeMeta = TYPE_META[inquiry.type] ?? TYPE_META.other;
  const TypeIcon = typeMeta.icon;

  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full text-left card !p-4 hover:border-sky-300 hover:shadow-md transition',
        inquiry.status === 'new' && 'ring-1 ring-sky-200 border-sky-200',
      )}
    >
      <div className="flex items-start gap-3 flex-wrap">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[15px]">
          {inquiry.full_name.charAt(0).toUpperCase()}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-[14px] font-extrabold text-slate-900 truncate">
              {inquiry.full_name}
            </span>
            <span className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
              statusMeta.cls,
            )}>
              {statusMeta.label}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">
              <TypeIcon className="h-2.5 w-2.5" />
              {typeMeta.label}
            </span>
            {inquiry.replies_count > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[9px] font-bold">
                <MessageSquare className="h-2.5 w-2.5" /> {inquiry.replies_count}
              </span>
            )}
          </div>

          <div className="text-[12.5px] font-semibold text-slate-700 mt-1 truncate">
            {inquiry.subject || 'No subject'}
          </div>

          {inquiry.message && (
            <p className="text-[11.5px] text-slate-500 mt-1 line-clamp-2">
              {inquiry.message}
            </p>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="font-mono">{inquiry.reference}</span>
            {inquiry.email && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {inquiry.email}</span>
              </>
            )}
            {inquiry.phone && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {inquiry.phone}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="text-[10.5px] text-slate-400">{fmtRelative(inquiry.created_at)}</span>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </div>
      </div>
    </button>
  );
}

/* ══════════════════════════════════════════════════════════════
   DETAIL MODAL
   ══════════════════════════════════════════════════════════════ */

function InquiryModal({
  inquiry, onClose, onUpdate, onDelete,
}: {
  inquiry: Inquiry;
  onClose: () => void;
  onUpdate: (fresh: Inquiry) => void;
  onDelete: () => void;
}) {
  const { confirm, alert } = useDialog();

  const [replyBody, setReplyBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState('');
  const [busyStatus, setBusyStatus] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, sending]);

  useEffect(() => {
    if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [inquiry.replies.length]);

  const sendReply = async () => {
    setSendErr('');
    const body = replyBody.trim();
    if (!body) { setSendErr('Please type a reply.'); return; }
    if (!inquiry.email) {
      setSendErr('This inquiry has no email address — contact by phone instead.');
      return;
    }

    setSending(true);
    try {
      const { data } = await api.post(`/inquiries/${inquiry.id}/reply`, { body });
      setReplyBody('');
      if (data?.inquiry) onUpdate(data.inquiry as Inquiry);
      toast.success(data?.message ?? 'Reply sent');
    } catch (e: any) {
      setSendErr(
        e?.response?.data?.error ??
        e?.response?.data?.message ??
        'Could not send reply.',
      );
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (status: Inquiry['status']) => {
    if (status === inquiry.status) return;
    setBusyStatus(status);
    try {
      const { data } = await api.patch<Inquiry>(`/inquiries/${inquiry.id}/status`, { status });
      onUpdate(data);
      toast.success('Status updated');
    } catch (e) {
      await alert({
        title: 'Could not update status',
        message: getErr(e, 'Please try again.'),
        variant: 'danger',
      });
    } finally {
      setBusyStatus(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete inquiry ${inquiry.reference}?`,
      message: 'This action cannot be undone. The message and any replies will be permanently removed.',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await api.delete(`/inquiries/${inquiry.id}`);
      toast.success('Inquiry deleted');
      onDelete();
    } catch (e) {
      await alert({
        title: 'Delete failed',
        message: getErr(e, 'Could not delete the inquiry.'),
        variant: 'danger',
      });
    }
  };

  const statusMeta = STATUS_META[inquiry.status] ?? STATUS_META.new;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
      onClick={() => !sending && onClose()}
    >
      <div
        className="w-full max-w-2xl my-8 bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              {inquiry.reference}
            </div>
            <div className="text-[16px] font-extrabold text-slate-900 mt-0.5 truncate">
              {inquiry.subject || 'No subject'}
            </div>
            <div className="mt-1 flex items-center gap-2 flex-wrap">
              <span className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                statusMeta.cls,
              )}>
                {statusMeta.label}
              </span>
              <span className="text-[11px] text-slate-500">
                {fmtDate(inquiry.created_at)}
              </span>
            </div>
          </div>
          <button
            onClick={() => !sending && onClose()}
            className="shrink-0 grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Thread */}
        <div className="max-h-[calc(100vh-18rem)] overflow-y-auto" ref={threadRef}>
          <div className="px-6 py-5 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[13px]">
                {inquiry.full_name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] font-bold text-slate-900">
                    {inquiry.full_name}
                  </span>
                  <span className="text-[10.5px] text-slate-400">
                    {fmtRelative(inquiry.created_at)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mb-2">
                  {inquiry.email && <span>{inquiry.email}</span>}
                  {inquiry.email && inquiry.phone && <span> · </span>}
                  {inquiry.phone && <span>{inquiry.phone}</span>}
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-[13px] text-slate-700 whitespace-pre-line leading-relaxed">
                  {inquiry.message || '—'}
                </div>
              </div>
            </div>
          </div>

          {inquiry.replies.map((r) => (
            <div key={r.id} className="px-6 py-5 border-b border-slate-100 bg-sky-50/30">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-slate-700 to-slate-900 text-white font-bold text-[13px]">
                  {(r.user?.name ?? 'A').charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-bold text-slate-900">
                      {r.user?.name ?? 'Admin'}
                    </span>
                    <span className="text-[10.5px] text-slate-400">
                      {fmtRelative(r.created_at)}
                    </span>
                    {r.sent_by_email ? (
                      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Emailed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                        <AlertCircle className="h-2.5 w-2.5" /> Not emailed
                      </span>
                    )}
                  </div>
                  <div className="mt-2 rounded-xl bg-white border border-sky-100 p-3 text-[13px] text-slate-700 whitespace-pre-line leading-relaxed">
                    {r.body}
                  </div>
                </div>
              </div>
            </div>
          ))}

          <div className="px-6 py-5 border-t border-slate-100 bg-white">
            {!inquiry.email ? (
              <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-[12.5px] text-amber-900">
                <strong>No email on file.</strong> Contact {inquiry.full_name} by phone
                {inquiry.phone ? <> at <strong>{inquiry.phone}</strong></> : null} instead.
              </div>
            ) : (
              <>
                <label className="label">Reply to {inquiry.email}</label>
                <textarea
                  rows={4}
                  className="input resize-none"
                  placeholder="Write your reply — the customer receives it by email…"
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  maxLength={10000}
                  disabled={sending}
                />
                {sendErr && (
                  <div className="mt-2 flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-2.5 text-[12px] text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <div>{sendErr}</div>
                  </div>
                )}
                <div className="mt-3 flex justify-end">
                  <button
                    onClick={sendReply}
                    disabled={sending || !replyBody.trim()}
                    className={cn('btn-primary', (sending || !replyBody.trim()) && 'opacity-60')}
                  >
                    {sending ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</>
                    ) : (
                      <><Send className="h-4 w-4" /> Send reply</>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(['new', 'contacted', 'converted', 'closed'] as const).map((s) => {
              const active = inquiry.status === s;
              return (
                <button
                  key={s}
                  onClick={() => changeStatus(s)}
                  disabled={active || busyStatus !== null}
                  className={cn(
                    'rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition',
                    active
                      ? 'border-slate-900 bg-slate-900 text-white cursor-default'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                  )}
                >
                  {busyStatus === s ? (
                    <Loader2 className="h-3 w-3 animate-spin inline" />
                  ) : (
                    STATUS_META[s].label
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={remove}
            className="btn-outline btn-sm !border-rose-200 !text-rose-600 hover:!bg-rose-50"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}