'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Loader2, Plus, Pencil, Trash2, Eye, EyeOff, RefreshCw,
  Briefcase, Search, X, Calendar, MapPin, Building2, AlertCircle,
  FileText, Mail, Phone, Download, CheckCircle2, XCircle,
  ChevronRight, User, Filter, Inbox, Send,
} from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { Modal } from '@/components/Modal';
import { useDialog } from '@/components/ui/DialogProvider';
import { api, getErr } from '@/lib/api';
import { fmtDate, fmtRelative, cn } from '@/lib/utils';
import { toast } from 'sonner';

/* ══════════════════════════════════════════════════════════════
   TYPES
   ══════════════════════════════════════════════════════════════ */

interface AdminCareer {
  id: number;
  title: string;
  slug: string;
  department: string | null;
  location: string | null;
  job_type: string;
  job_type_label: string;
  description: string | null;
  long_description: string | null;
  responsibilities: string[];
  requirements: string[];
  benefits: string[];
  salary_range: string | null;
  closing_date: string | null;
  days_remaining: number | null;
  positions_available: number;
  is_featured: boolean;
  is_published: boolean;
  is_open: boolean;
  sort_order: number;
  created_at: string | null;
}

interface AdminApplication {
  id: number;
  reference: string;
  job_title: string;
  status: 'new' | 'reviewed' | 'shortlisted' | 'rejected' | 'hired';
  status_label: string;
  full_name: string;
  email: string;
  phone: string;
  cover_letter: string | null;
  has_cv: boolean;
  has_application_letter: boolean;
  internal_notes: string | null;
  career: { id: number; title: string; slug: string } | null;
  reviewer: { id: number; name: string } | null;
  reviewed_at: string | null;
  created_at: string | null;
}

type Tab = 'applications' | 'jobs';

const JOB_TYPES = [
  { key: 'full_time',  label: 'Full-time' },
  { key: 'part_time',  label: 'Part-time' },
  { key: 'contract',   label: 'Contract' },
  { key: 'internship', label: 'Internship' },
  { key: 'casual',     label: 'Casual' },
];

const APP_STATUSES: Array<{ key: AdminApplication['status']; label: string }> = [
  { key: 'new',         label: 'New' },
  { key: 'reviewed',    label: 'Reviewed' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'rejected',    label: 'Rejected' },
  { key: 'hired',       label: 'Hired' },
];

const EMPTY_JOB: Partial<AdminCareer> & Record<string, any> = {
  title: '',
  department: '',
  location: '',
  job_type: 'full_time',
  description: '',
  long_description: '',
  responsibilities: [],
  requirements: [],
  benefits: [],
  salary_range: '',
  closing_date: '',
  positions_available: 1,
  is_featured: false,
  is_published: true,
  sort_order: 0,
};

/* ══════════════════════════════════════════════════════════════
   PAGE
   ══════════════════════════════════════════════════════════════ */

export default function CareersManagementPage() {
  const { confirm, alert } = useDialog();

  const [tab, setTab] = useState<Tab>('applications');

  /* Jobs state */
  const [jobs, setJobs]               = useState<AdminCareer[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobSearch, setJobSearch]     = useState('');
  const [editingJob, setEditingJob]   = useState<(Partial<AdminCareer> & { id?: number }) | null>(null);
  const [savingJob, setSavingJob]     = useState(false);

  /* Applications state */
  const [apps, setApps]               = useState<AdminApplication[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);
  const [appSearch, setAppSearch]     = useState('');
  const [appStatus, setAppStatus]     = useState<'all' | AdminApplication['status']>('all');
  const [viewingApp, setViewingApp]   = useState<AdminApplication | null>(null);

  /* Shared error */
  const [err, setErr] = useState('');

  /* ── Loaders ─────────────────────────────────────── */

  const loadJobs = useCallback(async () => {
    setJobsLoading(true);
    try {
      const { data } = await api.get<AdminCareer[]>('/careers');
      setJobs(Array.isArray(data) ? data : []);
      setErr('');
    } catch (e) {
      setErr(getErr(e, 'Could not load jobs.'));
    } finally {
      setJobsLoading(false);
    }
  }, []);

  const loadApps = useCallback(async () => {
    setAppsLoading(true);
    try {
      const { data } = await api.get<AdminApplication[]>('/career-applications');
      setApps(Array.isArray(data) ? data : []);
      setErr('');
    } catch (e) {
      setErr(getErr(e, 'Could not load applications.'));
    } finally {
      setAppsLoading(false);
    }
  }, []);

  useEffect(() => { loadJobs(); loadApps(); }, [loadJobs, loadApps]);

  /* ── Derived lists ───────────────────────────────── */

  const filteredJobs = useMemo(() => {
    if (!jobSearch.trim()) return jobs;
    const q = jobSearch.toLowerCase();
    return jobs.filter((j) =>
      j.title.toLowerCase().includes(q) ||
      (j.department ?? '').toLowerCase().includes(q) ||
      (j.location ?? '').toLowerCase().includes(q),
    );
  }, [jobs, jobSearch]);

  const filteredApps = useMemo(() => {
    let list = apps;
    if (appStatus !== 'all') list = list.filter((a) => a.status === appStatus);
    if (appSearch.trim()) {
      const q = appSearch.toLowerCase();
      list = list.filter((a) =>
        a.full_name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.reference.toLowerCase().includes(q) ||
        a.job_title.toLowerCase().includes(q),
      );
    }
    return list;
  }, [apps, appSearch, appStatus]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: apps.length };
    for (const s of APP_STATUSES) counts[s.key] = 0;
    for (const a of apps) counts[a.status] = (counts[a.status] ?? 0) + 1;
    return counts;
  }, [apps]);

  /* ── Job actions ─────────────────────────────────── */

  const openNewJob = () => setEditingJob({ ...EMPTY_JOB });
  const openEditJob = (j: AdminCareer) => setEditingJob({ ...j });

  const saveJob = async () => {
    if (!editingJob) return;
    if (!editingJob.title?.trim()) {
      await alert({
        title: 'Title required',
        message: 'Please give this position a title before saving.',
        variant: 'warning',
      });
      return;
    }

    setSavingJob(true);
    try {
      const payload = {
        title:                editingJob.title.trim(),
        department:           editingJob.department || null,
        location:             editingJob.location || null,
        job_type:             editingJob.job_type || 'full_time',
        description:          editingJob.description || null,
        long_description:     editingJob.long_description || null,
        responsibilities:     editingJob.responsibilities ?? [],
        requirements:         editingJob.requirements ?? [],
        benefits:             editingJob.benefits ?? [],
        salary_range:         editingJob.salary_range || null,
        closing_date:         editingJob.closing_date || null,
        positions_available:  Number(editingJob.positions_available) || 1,
        is_featured:          !!editingJob.is_featured,
        is_published:         editingJob.is_published !== false,
        sort_order:           Number(editingJob.sort_order) || 0,
      };

      if (editingJob.id) {
        await api.patch(`/careers/${editingJob.id}`, payload);
        toast.success('Updated');
      } else {
        await api.post('/careers', payload);
        toast.success('Job posting created');
      }
      setEditingJob(null);
      await loadJobs();
    } catch (e) {
      await alert({
        title: 'Could not save',
        message: getErr(e, 'Please try again.'),
        variant: 'danger',
      });
    } finally {
      setSavingJob(false);
    }
  };

  const togglePublish = async (j: AdminCareer) => {
    try {
      await api.post(`/careers/${j.id}/toggle`);
      await loadJobs();
    } catch (e) {
      await alert({
        title: 'Could not update',
        message: getErr(e, 'Please try again.'),
        variant: 'danger',
      });
    }
  };

  const destroyJob = async (j: AdminCareer) => {
    const ok = await confirm({
      title: `Delete "${j.title}"?`,
      message: 'This job posting and its details will be permanently removed. Applications already received are kept.',
      confirmLabel: 'Delete job',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await api.delete(`/careers/${j.id}`);
      toast.success('Deleted');
      await loadJobs();
    } catch (e) {
      await alert({
        title: 'Delete failed',
        message: getErr(e, 'Could not delete the job posting.'),
        variant: 'danger',
      });
    }
  };

  /* ── Application actions ─────────────────────────── */

  const updateAppStatus = async (
    app: AdminApplication,
    status: AdminApplication['status'],
  ) => {
    try {
      const { data } = await api.patch<AdminApplication>(
        `/career-applications/${app.id}/status`,
        { status },
      );
      setApps((prev) => prev.map((a) => (a.id === data.id ? data : a)));
      if (viewingApp?.id === data.id) setViewingApp(data);
      toast.success(`Marked as ${data.status_label}`);
    } catch (e) {
      await alert({
        title: 'Could not update status',
        message: getErr(e, 'Please try again.'),
        variant: 'danger',
      });
    }
  };

  const downloadFile = (app: AdminApplication, file: 'cv' | 'application-letter') => {
    const token = (typeof localStorage !== 'undefined')
      ? localStorage.getItem('ld_token') ?? ''
      : '';
    const base = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api')
      .replace(/\/public$/, '');
    const url = `${base}/career-applications/${app.id}/download/${file}`;

    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const destroyApp = async (app: AdminApplication) => {
    const ok = await confirm({
      title: `Delete application ${app.reference}?`,
      message: 'The CV, letter, and any internal notes for this application will be permanently removed.',
      confirmLabel: 'Delete application',
      cancelLabel: 'Keep it',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await api.delete(`/career-applications/${app.id}`);
      toast.success('Deleted');
      setViewingApp(null);
      await loadApps();
    } catch (e) {
      await alert({
        title: 'Delete failed',
        message: getErr(e, 'Could not delete the application.'),
        variant: 'danger',
      });
    }
  };

  /* ══════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════ */

  return (
    <Section>
      <Container>
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 flex-wrap mb-6">
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900">Careers</h1>
              <p className="text-[13px] text-slate-500 mt-1">
                Manage job postings and review applications.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => { loadJobs(); loadApps(); }}
                disabled={jobsLoading || appsLoading}
                className="btn-outline btn-sm"
              >
                <RefreshCw className={cn(
                  'h-3.5 w-3.5',
                  (jobsLoading || appsLoading) && 'animate-spin',
                )} />
                Refresh
              </button>
              {tab === 'jobs' && (
                <button onClick={openNewJob} className="btn-primary btn-sm">
                  <Plus className="h-3.5 w-3.5" />
                  New position
                </button>
              )}
            </div>
          </div>

          {err && (
            <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 mb-4 text-[13px] text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {err}
            </div>
          )}

          {/* Tabs */}
          <div className="mb-6 flex flex-wrap gap-1.5">
            <TabButton
              active={tab === 'applications'}
              onClick={() => setTab('applications')}
              icon={Inbox}
              label="Applications"
              count={apps.length}
            />
            <TabButton
              active={tab === 'jobs'}
              onClick={() => setTab('jobs')}
              icon={Briefcase}
              label="Job postings"
              count={jobs.length}
            />
          </div>

          {/* ══════════════════════════════════════════════
             APPLICATIONS TAB
             ══════════════════════════════════════════════ */}
          {tab === 'applications' && (
            <>
              <div className="card !p-3 sm:!p-4 mb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      className="input pl-10 pr-10"
                      placeholder="Search by name, email, reference, or job…"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                    />
                    {appSearch && (
                      <button
                        onClick={() => setAppSearch('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5 text-slate-500" />
                      </button>
                    )}
                  </div>

                  <select
                    className="input w-auto min-w-[140px]"
                    value={appStatus}
                    onChange={(e) => setAppStatus(e.target.value as any)}
                  >
                    <option value="all">All statuses ({statusCounts.all ?? 0})</option>
                    {APP_STATUSES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label} ({statusCounts[s.key] ?? 0})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {appsLoading ? (
                <div className="card p-12 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
                  <p className="mt-3 text-[13px] text-slate-500">Loading applications…</p>
                </div>
              ) : apps.length === 0 ? (
                <div className="card p-12 text-center">
                  <Inbox className="h-9 w-9 text-slate-300 mx-auto" />
                  <h3 className="mt-3 text-[15px] font-bold text-slate-900">
                    No applications yet
                  </h3>
                  <p className="mt-1 text-[13px] text-slate-500 max-w-md mx-auto">
                    Applications submitted on the public careers page will appear here.
                  </p>
                </div>
              ) : filteredApps.length === 0 ? (
                <div className="card p-12 text-center">
                  <Filter className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="mt-2 text-[13px] text-slate-600">No applications match your filters.</p>
                  <button
                    onClick={() => { setAppSearch(''); setAppStatus('all'); }}
                    className="btn-outline mt-4"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredApps.map((app) => (
                    <ApplicationRow
                      key={app.id}
                      app={app}
                      onView={() => setViewingApp(app)}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* ══════════════════════════════════════════════
             JOBS TAB
             ══════════════════════════════════════════════ */}
          {tab === 'jobs' && (
            <>
              {jobs.length > 0 && (
                <div className="relative mb-4">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    className="input pl-10 pr-10"
                    placeholder="Search jobs by title, department, or location…"
                    value={jobSearch}
                    onChange={(e) => setJobSearch(e.target.value)}
                  />
                  {jobSearch && (
                    <button
                      onClick={() => setJobSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5 text-slate-500" />
                    </button>
                  )}
                </div>
              )}

              {jobsLoading && jobs.length === 0 ? (
                <div className="card p-12 text-center">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-500 mx-auto" />
                  <p className="mt-3 text-[13px] text-slate-500">Loading…</p>
                </div>
              ) : jobs.length === 0 ? (
                <div className="card p-12 text-center">
                  <Briefcase className="h-9 w-9 text-slate-300 mx-auto" />
                  <h3 className="mt-3 text-[15px] font-bold text-slate-900">No job postings yet</h3>
                  <p className="mt-1 text-[13px] text-slate-500">
                    Add your first position to get started.
                  </p>
                  <button onClick={openNewJob} className="btn-primary mt-4">
                    <Plus className="h-4 w-4" /> New position
                  </button>
                </div>
              ) : filteredJobs.length === 0 ? (
                <div className="card p-12 text-center">
                  <X className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="mt-2 text-[13px] text-slate-600">No matches for &ldquo;{jobSearch}&rdquo;.</p>
                  <button onClick={() => setJobSearch('')} className="btn-outline mt-4">
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredJobs.map((c) => (
                    <JobRow
                      key={c.id}
                      job={c}
                      onEdit={() => openEditJob(c)}
                      onToggle={() => togglePublish(c)}
                      onDelete={() => destroyJob(c)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </Container>

      {/* JOB EDIT MODAL */}
      <Modal
        open={!!editingJob}
        onClose={() => !savingJob && setEditingJob(null)}
        title={editingJob?.id ? 'Edit position' : 'New position'}
        maxWidth="max-w-2xl"
      >
        {editingJob && (
          <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            <Field label="Title *">
              <input
                className="input"
                autoFocus
                value={editingJob.title ?? ''}
                onChange={(e) => setEditingJob({ ...editingJob, title: e.target.value })}
                placeholder="e.g. Senior Chef"
              />
            </Field>

            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Department">
                <input
                  className="input"
                  value={editingJob.department ?? ''}
                  onChange={(e) => setEditingJob({ ...editingJob, department: e.target.value })}
                  placeholder="Kitchen, Front Office…"
                />
              </Field>
              <Field label="Location">
                <input
                  className="input"
                  value={editingJob.location ?? ''}
                  onChange={(e) => setEditingJob({ ...editingJob, location: e.target.value })}
                  placeholder="Laws Campus, Rumphi"
                />
              </Field>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Job type">
                <select
                  className="input"
                  value={editingJob.job_type ?? 'full_time'}
                  onChange={(e) => setEditingJob({ ...editingJob, job_type: e.target.value })}
                >
                  {JOB_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>{t.label}</option>
                  ))}
                </select>
              </Field>
              <Field label="Positions available">
                <input
                  type="number" min={1}
                  className="input tabular-nums"
                  value={editingJob.positions_available ?? 1}
                  onChange={(e) => setEditingJob({ ...editingJob, positions_available: Number(e.target.value) || 1 })}
                />
              </Field>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Salary range (optional)">
                <input
                  className="input"
                  value={editingJob.salary_range ?? ''}
                  onChange={(e) => setEditingJob({ ...editingJob, salary_range: e.target.value })}
                  placeholder="e.g. MWK 120,000 – 180,000 / month"
                />
              </Field>
              <Field label="Closing date">
                <input
                  type="date"
                  className="input"
                  value={editingJob.closing_date ?? ''}
                  onChange={(e) => setEditingJob({ ...editingJob, closing_date: e.target.value })}
                />
              </Field>
            </div>

            <Field label="Short description (shown on the listing)">
              <textarea
                rows={2}
                className="input resize-none"
                value={editingJob.description ?? ''}
                onChange={(e) => setEditingJob({ ...editingJob, description: e.target.value })}
                maxLength={500}
                placeholder="One-sentence summary"
              />
            </Field>

            <Field label="Full description (shown on the detail page)">
              <textarea
                rows={5}
                className="input"
                value={editingJob.long_description ?? ''}
                onChange={(e) => setEditingJob({ ...editingJob, long_description: e.target.value })}
                maxLength={10000}
                placeholder="Describe the role, team, and expectations"
              />
            </Field>

            <ListEditor
              label="Responsibilities"
              items={editingJob.responsibilities ?? []}
              onChange={(v) => setEditingJob({ ...editingJob, responsibilities: v })}
              placeholder="Add a responsibility…"
            />

            <ListEditor
              label="Requirements"
              items={editingJob.requirements ?? []}
              onChange={(v) => setEditingJob({ ...editingJob, requirements: v })}
              placeholder="Add a requirement…"
            />

            <ListEditor
              label="Benefits / What we offer"
              items={editingJob.benefits ?? []}
              onChange={(v) => setEditingJob({ ...editingJob, benefits: v })}
              placeholder="Add a benefit…"
            />

            <div className="flex flex-wrap gap-4 pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300"
                  checked={editingJob.is_published !== false}
                  onChange={(e) => setEditingJob({ ...editingJob, is_published: e.target.checked })}
                />
                <span className="text-[12.5px] font-semibold text-slate-700">Publish on website</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300"
                  checked={!!editingJob.is_featured}
                  onChange={(e) => setEditingJob({ ...editingJob, is_featured: e.target.checked })}
                />
                <span className="text-[12.5px] font-semibold text-slate-700">Feature this role</span>
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button onClick={() => setEditingJob(null)} disabled={savingJob} className="btn-outline">
                Cancel
              </button>
              <button onClick={saveJob} disabled={savingJob} className="btn-primary">
                {savingJob
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : editingJob.id ? 'Save changes' : 'Create position'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* APPLICATION DETAIL MODAL */}
      <Modal
        open={!!viewingApp}
        onClose={() => setViewingApp(null)}
        title={viewingApp ? `Application — ${viewingApp.reference}` : ''}
        maxWidth="max-w-2xl"
      >
        {viewingApp && (
          <ApplicationDetail
            app={viewingApp}
            onUpdateStatus={(s) => updateAppStatus(viewingApp, s)}
            onDownload={(f) => downloadFile(viewingApp, f)}
            onDelete={() => destroyApp(viewingApp)}
          />
        )}
      </Modal>
    </Section>
  );
}

/* ══════════════════════════════════════════════════════════════
   SUB-COMPONENTS
   ══════════════════════════════════════════════════════════════ */

function TabButton({
  active, onClick, icon: Icon, label, count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
  count: number;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-bold transition',
        active
          ? 'bg-slate-900 text-white'
          : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300',
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
      {count > 0 && (
        <span className={cn(
          'rounded-full text-[10px] font-bold px-1.5 py-0.5 min-w-[20px] text-center',
          active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600',
        )}>
          {count}
        </span>
      )}
    </button>
  );
}

function ApplicationRow({
  app, onView,
}: {
  app: AdminApplication;
  onView: () => void;
}) {
  const tone = (() => {
    switch (app.status) {
      case 'new':         return { cls: 'bg-sky-100 text-sky-800',          label: 'New' };
      case 'reviewed':    return { cls: 'bg-slate-100 text-slate-700',      label: 'Reviewed' };
      case 'shortlisted': return { cls: 'bg-emerald-100 text-emerald-800',  label: 'Shortlisted' };
      case 'rejected':    return { cls: 'bg-rose-100 text-rose-800',        label: 'Rejected' };
      case 'hired':       return { cls: 'bg-emerald-500 text-white',        label: 'Hired' };
      default:            return { cls: 'bg-slate-100 text-slate-700',      label: app.status };
    }
  })();

  return (
    <button
      onClick={onView}
      className="w-full text-left card !p-4 hover:border-sky-300 hover:shadow-md transition"
    >
      <div className="flex items-start gap-3 flex-wrap">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[15px]">
          {app.full_name.charAt(0).toUpperCase()}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-[14px] font-extrabold text-slate-900 truncate">
              {app.full_name}
            </span>
            <span className={cn(
              'inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
              tone.cls,
            )}>
              {tone.label}
            </span>
          </div>
          <div className="text-[12px] text-slate-600 mt-0.5">
            Applied for <span className="font-semibold text-slate-800">{app.job_title}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="font-mono">{app.reference}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Mail className="h-3 w-3" /> {app.email}
            </span>
            {app.has_cv && (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <FileText className="h-3 w-3" /> CV
              </span>
            )}
            {app.has_application_letter && (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <FileText className="h-3 w-3" /> Letter
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="text-[10.5px] text-slate-400">
            {fmtRelative(app.created_at)}
          </span>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </div>
      </div>
    </button>
  );
}

function JobRow({
  job, onEdit, onToggle, onDelete,
}: {
  job: AdminCareer;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="card !p-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-emerald-500 text-white">
          <Briefcase className="h-5 w-5" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[14px] font-extrabold text-slate-900">
              {job.title}
            </span>
            {!job.is_published && (
              <span className="rounded-full bg-slate-100 text-slate-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                Draft
              </span>
            )}
            {job.is_featured && (
              <span className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                Featured
              </span>
            )}
            {!job.is_open && job.is_published && (
              <span className="rounded-full bg-rose-100 text-rose-700 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                Closed
              </span>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
            <span className="font-semibold">{job.job_type_label}</span>
            {job.department && (
              <span className="inline-flex items-center gap-1">
                · <Building2 className="h-3 w-3" /> {job.department}
              </span>
            )}
            {job.location && (
              <span className="inline-flex items-center gap-1">
                · <MapPin className="h-3 w-3" /> {job.location}
              </span>
            )}
            {job.closing_date && (
              <span className="inline-flex items-center gap-1">
                · <Calendar className="h-3 w-3" /> closes {fmtDate(job.closing_date)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onToggle}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
            title={job.is_published ? 'Unpublish' : 'Publish'}
          >
            {job.is_published ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
          <button
            onClick={onEdit}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
            title="Edit"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={onDelete}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            title="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ApplicationDetail({
  app, onUpdateStatus, onDownload, onDelete,
}: {
  app: AdminApplication;
  onUpdateStatus: (s: AdminApplication['status']) => void;
  onDownload: (f: 'cv' | 'application-letter') => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
      <div className="flex items-start gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-[16px]">
          {app.full_name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[16px] font-extrabold text-slate-900">
            {app.full_name}
          </div>
          <div className="text-[12px] text-slate-500">
            Applied for <span className="font-semibold text-slate-700">{app.job_title}</span>
          </div>
          <div className="text-[10.5px] font-mono text-slate-400 mt-0.5">
            {app.reference}
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 border border-slate-100 p-3">
        <a
          href={`mailto:${app.email}`}
          className="flex items-center gap-2.5 text-[12.5px] text-slate-700 hover:text-sky-700"
        >
          <Mail className="h-4 w-4 text-slate-400" />
          <span className="truncate">{app.email}</span>
        </a>
        <a
          href={`tel:${app.phone.replace(/\s/g, '')}`}
          className="flex items-center gap-2.5 text-[12.5px] text-slate-700 hover:text-sky-700"
        >
          <Phone className="h-4 w-4 text-slate-400" />
          <span>{app.phone}</span>
        </a>
      </div>

      {(app.has_cv || app.has_application_letter) && (
        <div>
          <div className="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-2">
            Attachments
          </div>
          <div className="space-y-2">
            {app.has_cv && (
              <button
                onClick={() => onDownload('cv')}
                className="w-full flex items-center gap-3 rounded-lg border border-slate-200 p-3 hover:border-sky-300 hover:bg-sky-50 transition text-left"
              >
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-900">CV / Résumé</div>
                  <div className="text-[10.5px] text-slate-500">Click to download</div>
                </div>
                <Download className="h-4 w-4 text-slate-400" />
              </button>
            )}
            {app.has_application_letter && (
              <button
                onClick={() => onDownload('application-letter')}
                className="w-full flex items-center gap-3 rounded-lg border border-slate-200 p-3 hover:border-sky-300 hover:bg-sky-50 transition text-left"
              >
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[12.5px] font-bold text-slate-900">Application letter</div>
                  <div className="text-[10.5px] text-slate-500">Click to download</div>
                </div>
                <Download className="h-4 w-4 text-slate-400" />
              </button>
            )}
          </div>
        </div>
      )}

      {app.cover_letter && (
        <div>
          <div className="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-2">
            Cover letter (typed)
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-[12.5px] text-slate-700 whitespace-pre-line leading-relaxed max-h-48 overflow-y-auto">
            {app.cover_letter}
          </div>
        </div>
      )}

      <div>
        <div className="text-[10px] uppercase tracking-widest font-bold text-slate-500 mb-2">
          Status
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {APP_STATUSES.map((s) => {
            const active = app.status === s.key;
            return (
              <button
                key={s.key}
                onClick={() => !active && onUpdateStatus(s.key)}
                disabled={active}
                className={cn(
                  'rounded-lg border-2 px-3 py-2 text-[12px] font-bold transition',
                  active
                    ? 'border-slate-900 bg-slate-900 text-white cursor-default'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        {app.reviewed_at && (
          <p className="mt-2 text-[10.5px] text-slate-500">
            Last reviewed {fmtRelative(app.reviewed_at)}
            {app.reviewer?.name ? ` by ${app.reviewer.name}` : ''}
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-4 border-t border-slate-100">
        <button
          onClick={onDelete}
          className="btn-outline !border-rose-200 !text-rose-600 hover:!bg-rose-50"
        >
          <Trash2 className="h-4 w-4" /> Delete application
        </button>
        <a
          href={`mailto:${app.email}?subject=Re: Application for ${app.job_title}`}
          className="btn-primary"
        >
          <Send className="h-4 w-4" /> Email applicant
        </a>
      </div>
    </div>
  );
}

/* ── Small helpers ───────────────────────────────────── */

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

function ListEditor({
  label, items, onChange, placeholder,
}: {
  label: string;
  items: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState('');

  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...items, v]);
    setDraft('');
  };

  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex gap-2 mb-2">
        <input
          className="input"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <button type="button" onClick={add} className="btn-outline shrink-0">
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it, idx) => (
          <span key={idx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700">
            {it}
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="text-slate-400 hover:text-red-600"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        {items.length === 0 && (
          <span className="text-[11px] text-slate-400 italic">None yet</span>
        )}
      </div>
    </div>
  );
}