'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Loader2, X, Upload, FileText, CheckCircle2, AlertCircle,
  User, Mail, Phone, MessageSquare, Send, Trash2,
} from 'lucide-react';
import { submitCareerApplication } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Career } from '@/lib/types';

type FileKey = 'cv' | 'application_letter';

export function ApplyModal({
  career, onClose,
}: {
  career: Career;
  onClose: () => void;
}) {
  const [name, setName]   = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [letterFile, setLetterFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ reference: string } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose, submitting]);

  const hasMaterial =
    coverLetter.trim().length > 0 || !!cvFile || !!letterFile;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError('Please enter your full name.');
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Please enter a valid email address.');
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 7) {
      return setError('Please enter a valid phone number.');
    }
    if (!hasMaterial) {
      return setError('Please write a cover letter or upload at least one document.');
    }

    setSubmitting(true);
    try {
      const res = await submitCareerApplication(career.id, {
        full_name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        cover_letter: coverLetter.trim() || undefined,
        cv: cvFile,
        application_letter: letterFile,
      });
      setSuccess({ reference: res.reference });
    } catch (err: any) {
      setError(
        err?.response?.data?.error ??
        err?.response?.data?.message ??
        'Could not submit your application. Please try again.',
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
      onClick={() => !submitting && onClose()}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl my-8 bg-white rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-gradient-to-r from-sky-50 to-emerald-50">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
              Applying for
            </div>
            <div className="text-[16px] font-extrabold text-slate-900 mt-0.5 truncate">
              {career.title}
            </div>
          </div>
          <button
            onClick={() => !submitting && onClose()}
            className="shrink-0 grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-white"
            aria-label="Close"
            disabled={submitting}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {success ? (
          /* ── Success state ───────────────────────── */
          <div className="px-6 py-10 text-center">
            <CheckCircle2 className="h-14 w-14 text-emerald-500 mx-auto" />
            <h3 className="mt-4 text-xl font-extrabold text-slate-900">
              Application submitted!
            </h3>
            <p className="mt-2 text-[13px] text-slate-600 max-w-sm mx-auto leading-relaxed">
              Thank you for applying. We&apos;ll review your application and reach out
              if there&apos;s a match.
            </p>

            <div className="mt-6 rounded-xl bg-sky-50 border border-sky-100 p-4 inline-block">
              <div className="text-[10px] uppercase tracking-widest font-bold text-sky-700">
                Reference
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 tracking-wider">
                {success.reference}
              </div>
            </div>

            <p className="mt-4 text-[11px] text-slate-500">
              We also emailed a copy to you.
            </p>

            <button
              onClick={onClose}
              className="btn-primary mt-6 mx-auto"
            >
              Done
            </button>
          </div>
        ) : (
          /* ── Form ──────────────────────────────── */
          <form
            onSubmit={submit}
            className="px-6 py-5 space-y-4 max-h-[calc(100vh-12rem)] overflow-y-auto"
          >
            <p className="text-[12.5px] text-slate-600 leading-relaxed">
              Fill in your details and either write a short cover letter,
              upload your CV, or upload an application letter — whichever you prefer.
            </p>

            {/* Identity */}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label">
                  <User className="inline h-3 w-3 mr-1" />
                  Full name <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  className="input"
                  placeholder="Jane Banda"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </div>
              <div>
                <label className="label">
                  <Phone className="inline h-3 w-3 mr-1" />
                  Phone <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="tel"
                  className="input tabular-nums"
                  placeholder="+265 991 234 567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                />
              </div>
            </div>

            <div>
              <label className="label">
                <Mail className="inline h-3 w-3 mr-1" />
                Email <span className="text-rose-500">*</span>
              </label>
              <input
                required
                type="email"
                className="input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 pt-2">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[10px] uppercase tracking-widest font-bold text-slate-400">
                Your application
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            {/* Cover letter text */}
            <div>
              <label className="label">
                <MessageSquare className="inline h-3 w-3 mr-1" />
                Cover letter (optional)
              </label>
              <textarea
                rows={4}
                maxLength={5000}
                className="input resize-none"
                placeholder="Tell us about yourself, your experience, and why you're a great fit…"
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
              />
              <div className="mt-1 flex justify-between text-[10.5px] text-slate-500">
                <span>Or upload documents below.</span>
                <span className="tabular-nums">{coverLetter.length}/5000</span>
              </div>
            </div>

            {/* File uploads */}
            <div className="grid sm:grid-cols-2 gap-3">
              <FileUpload
                label="CV / Résumé"
                file={cvFile}
                onSelect={setCvFile}
              />
              <FileUpload
                label="Application letter"
                file={letterFile}
                onSelect={setLetterFile}
              />
            </div>

            <p className="text-[10.5px] text-slate-500">
              Accepted formats: PDF, DOC, DOCX · Max 10 MB each.
            </p>

            {/* Error */}
            {error && (
              <div className="flex gap-2 items-start rounded-xl bg-rose-50 border border-rose-100 p-3 text-[12.5px] text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>{error}</div>
              </div>
            )}

            {/* Submit */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="btn-outline"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={cn('btn-primary', submitting && 'opacity-70')}
              >
                {submitting ? (
                  <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</>
                ) : (
                  <><Send className="h-4 w-4" /> Submit application</>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ── File upload widget ───────────────────────────────── */

function FileUpload({
  label, file, onSelect,
}: {
  label: string;
  file: File | null;
  onSelect: (f: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = () => inputRef.current?.click();

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (!f) return;

    const maxBytes = 10 * 1024 * 1024;
    const allowed = /\.(pdf|doc|docx)$/i.test(f.name);

    if (!allowed) {
      alert('Only PDF, DOC, or DOCX files are allowed.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (f.size > maxBytes) {
      alert('File must be less than 10 MB.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    onSelect(f);
  };

  return (
    <div>
      <label className="label">{label}</label>

      {file ? (
        <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/60 p-3 flex items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-500 text-white">
            <FileText className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12.5px] font-bold text-slate-900 truncate">
              {file.name}
            </div>
            <div className="text-[10.5px] text-slate-500">
              {(file.size / 1024).toFixed(0)} KB
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
            className="shrink-0 grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-white"
            aria-label="Remove file"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={pick}
          className="w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 hover:border-sky-400 hover:bg-sky-50/60 transition flex items-center justify-center gap-2"
        >
          <Upload className="h-4 w-4 text-slate-500" />
          <span className="text-[12px] font-semibold text-slate-700">
            Upload file
          </span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.doc,.docx"
        className="hidden"
        onChange={onChange}
      />
    </div>
  );
}