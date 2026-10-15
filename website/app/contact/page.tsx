'use client';

import { useState } from 'react';
import { Phone, Mail, MessageCircle, MapPin, Loader2, CheckCircle2 } from 'lucide-react';
import { Container } from '@/components/ui/Container';
import { Section } from '@/components/ui/Section';
import { PageHero } from '@/components/layout/PageHero';
import { submitInquiry } from '@/lib/api';
import { SITE, WHATSAPP_LINK, CAMPUSES } from '@/lib/config';

export default function ContactPage() {
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('loading');
    const fd = new FormData(e.currentTarget);
    try {
      const res = await submitInquiry({
        type: 'contact',
        full_name: String(fd.get('full_name') ?? '').trim(),
        email:     String(fd.get('email') ?? '').trim() || undefined,
        phone:     String(fd.get('phone') ?? '').trim() || undefined,
        subject:   String(fd.get('subject') ?? '').trim() || undefined,
        message:   String(fd.get('message') ?? '').trim(),
        _hp:       String(fd.get('_hp') ?? ''),
      });
      setState('success');
      setMessage(res?.message ?? 'Thank you! We will get back to you shortly.');
      (e.target as HTMLFormElement).reset();
    } catch (err: any) {
      setState('error');
      setMessage(err?.response?.data?.message ?? 'Something went wrong. Please try again.');
    }
  }

  return (
    <>
      <PageHero
        title="Get in touch"
        subtitle="Questions, bookings, feedback — we're here to help."
        image="https://images.unsplash.com/photo-1423666639041-f56000c27a9a?w=2000"
      />

      <Section>
        <Container>
          <div className="grid gap-10 lg:grid-cols-5">
            <div className="lg:col-span-2 space-y-5">
              <div className="card p-6">
                <h3 className="font-bold text-slate-900 mb-5">Contact channels</h3>
                <ul className="space-y-4 text-sm">
                  <li className="flex gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                      <MessageCircle className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs uppercase tracking-widest text-slate-400 font-bold">WhatsApp — fastest</div>
                      <a href={WHATSAPP_LINK()} target="_blank" rel="noreferrer" className="font-bold text-slate-900 hover:text-emerald-600">
                        {SITE.phone}
                      </a>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-600 ring-1 ring-sky-100">
                      <Phone className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-widest text-slate-400 font-bold">Call us</div>
                      <a href={`tel:${SITE.phone.replace(/\s/g, '')}`} className="font-bold text-slate-900 hover:text-sky-600">
                        {SITE.phone}
                      </a>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs uppercase tracking-widest text-slate-400 font-bold">Email</div>
                      <a href={`mailto:${SITE.email}`} className="font-bold text-slate-900 hover:text-amber-600 break-all">
                        {SITE.email}
                      </a>
                    </div>
                  </li>
                </ul>
              </div>

              <div className="card p-6">
                <h3 className="font-bold text-slate-900 mb-4">Visit us</h3>
                <ul className="space-y-4">
                  {CAMPUSES.map((c) => (
                    <li key={c.id} className="flex gap-3">
                      <MapPin className="h-5 w-5 text-sky-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{c.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{c.location}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="lg:col-span-3">
              {state === 'success' ? (
                <div className="card p-12 text-center border-emerald-200 bg-emerald-50/40">
                  <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
                  <h3 className="mt-4 text-2xl font-bold text-slate-900">Message sent!</h3>
                  <p className="mt-2 text-slate-600">{message}</p>
                  <button onClick={() => setState('idle')} className="btn-ghost mt-6 mx-auto">Send another</button>
                </div>
              ) : (
                <form onSubmit={onSubmit} className="card p-7 sm:p-9 space-y-5">
                  <h3 className="text-2xl font-extrabold text-slate-900">Send us a message</h3>
                  <input type="text" name="_hp" tabIndex={-1} autoComplete="off" className="hidden" />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">Full Name *</label>
                      <input name="full_name" required className="input" placeholder="Your name" />
                    </div>
                    <div>
                      <label className="label">Phone</label>
                      <input name="phone" className="input" placeholder="+265 9XX XXX XXX" />
                    </div>
                  </div>
                  <div>
                    <label className="label">Email</label>
                    <input name="email" type="email" className="input" placeholder="you@example.com" />
                  </div>
                  <div>
                    <label className="label">Subject</label>
                    <input name="subject" className="input" placeholder="What is this about?" />
                  </div>
                  <div>
                    <label className="label">Message *</label>
                    <textarea name="message" required rows={6} className="input resize-none" placeholder="Tell us how we can help…" />
                  </div>

                  {state === 'error' && (
                    <div className="rounded-xl bg-rose-50 border border-rose-100 p-3 text-sm text-rose-700">{message}</div>
                  )}

                  <button type="submit" disabled={state === 'loading'} className="btn-primary w-full">
                    {state === 'loading' && <Loader2 className="h-4 w-4 animate-spin" />}
                    {state === 'loading' ? 'Sending…' : 'Send Message'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </Container>
      </Section>
    </>
  );
}