'use client';

import Link from 'next/link';
import Image from 'next/image';
import {
  MapPin, Phone, Mail, MessageCircle, Clock, ArrowRight,
} from 'lucide-react';
import { FacebookIcon, InstagramIcon } from '@/components/ui/BrandIcons';
import { SITE, CAMPUSES } from '@/lib/config';
import { useSiteSettings } from '@/lib/site-settings';
import { cleanPhone, cn } from '@/lib/utils';

/* ══════════════════════════════════════════════════════════════
   FOOTER — deep sky blue → cyan → emerald gradient
   ══════════════════════════════════════════════════════════════ */

export function Footer() {
  const { settings, whatsappLink } = useSiteSettings();
  const year = new Date().getFullYear();

  /* ── Company name split ── */
  const fullName  = settings.company_name || SITE.name;
  const nameParts = fullName.split(' ').filter(Boolean);
  const firstWord = nameParts[0] || 'Little Dove';
  const restWord  =
    nameParts.slice(1).join(' ') ||
    settings.company_tagline ||
    SITE.tagline ||
    'Investments';

  const hasPhone     = !!settings.contact_phone;
  const hasEmail     = !!settings.contact_email;
  const hasWhatsApp  = !!settings.whatsapp_number;
  const hasAddress   = !!settings.physical_address;
  const hasHours     = !!settings.office_hours;
  const hasFacebook  = !!settings.facebook_url;
  const hasInstagram = !!settings.instagram_url;

  const description =
    settings.footer_description ||
    settings.company_description ||
    SITE.description;

  return (
    <footer className="relative mt-20 bg-gradient-to-br from-sky-900 via-cyan-800 to-emerald-900 border-t border-white/10 text-white">
      {/* Top accent gradient line */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400" />

      {/* Soft background glow */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-gradient-to-br from-sky-400/20 to-emerald-400/15 blur-3xl" />
        <div className="absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-gradient-to-br from-emerald-400/20 to-sky-400/15 blur-3xl" />
      </div>

      <div className="container-x relative py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* ══ BRAND ══════════════════════════════════════ */}
          <div>
            <Link
              href="/"
              className="flex items-center gap-3 mb-4 group min-w-0"
              aria-label={`${settings.company_name} — Home`}
            >
              <div className="relative h-10 w-10 shrink-0 transition-transform group-hover:scale-105">
                <Image
                  src="/logo.png"
                  alt={settings.company_name}
                  fill
                  sizes="40px"
                  className="object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-extrabold text-white leading-none truncate">
                  {firstWord}
                </div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-sky-200 mt-0.5 font-semibold truncate">
                  {restWord}
                </div>
              </div>
            </Link>

            <p className="text-[13px] leading-relaxed text-white/70">
              {description}
            </p>

            {(hasFacebook || hasInstagram || hasWhatsApp) && (
              <div className="flex items-center gap-2 mt-5">
                {hasFacebook && (
                  <a
                    href={settings.facebook_url}
                    target="_blank"
                    rel="noreferrer"
                    className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 border border-white/15 text-white/80 hover:text-white hover:border-white/30 hover:bg-white/20 transition"
                    aria-label="Facebook"
                  >
                    <FacebookIcon className="h-4 w-4" />
                  </a>
                )}
                {hasInstagram && (
                  <a
                    href={settings.instagram_url}
                    target="_blank"
                    rel="noreferrer"
                    className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 border border-white/15 text-white/80 hover:text-white hover:border-white/30 hover:bg-white/20 transition"
                    aria-label="Instagram"
                  >
                    <InstagramIcon className="h-4 w-4" />
                  </a>
                )}
                {hasWhatsApp && (
                  <a
                    href={whatsappLink()}
                    target="_blank"
                    rel="noreferrer"
                    className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500 text-white hover:bg-emerald-400 shadow-sm shadow-emerald-500/40 transition"
                    aria-label="WhatsApp"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* ══ EXPLORE + TRACK ════════════════════════════ */}
          <div>
            <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-sky-200 mb-4">
              <span className="h-1 w-4 rounded bg-gradient-to-r from-sky-400 to-emerald-400" />
              Explore
            </h4>
            <ul className="space-y-2.5 text-[13px]">
              {[
                { href: '/restaurants', label: 'Restaurants & Cafés' },
                { href: '/hostels',     label: 'Hostels' },
                { href: '/meal-plans',  label: 'Meal Plans' },
                { href: '/about',       label: 'About Us' },
                { href: '/contact',     label: 'Contact' },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-1.5 text-white/70 hover:text-white font-medium transition"
                  >
                    <span className="h-1 w-1 rounded-full bg-white/40 group-hover:bg-sky-300 transition" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>

            <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-sky-200 mt-6 mb-3">
              <span className="h-1 w-4 rounded bg-gradient-to-r from-sky-400 to-emerald-400" />
              Track
            </h4>
            <ul className="space-y-2.5 text-[13px]">
              {[
                { href: '/order-status',     label: 'Food order' },
                { href: '/meal-plan-status', label: 'Meal plan' },
                { href: '/booking-status',   label: 'Hostel booking' },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group inline-flex items-center gap-1.5 text-white/70 hover:text-white font-medium transition"
                  >
                    <span className="h-1 w-1 rounded-full bg-white/40 group-hover:bg-sky-300 transition" />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* ══ CAMPUSES ═══════════════════════════════════ */}
          <div>
            <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-sky-200 mb-4">
              <span className="h-1 w-4 rounded bg-gradient-to-r from-sky-400 to-emerald-400" />
              Campuses
            </h4>
            <ul className="space-y-3">
              {CAMPUSES.map((c) => (
                <li key={c.id}>
                  <div className="flex gap-2.5 rounded-xl bg-white/10 border border-white/15 p-3 hover:border-white/30 hover:bg-white/15 transition">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/30">
                      <MapPin className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-bold text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-white/60 mt-0.5">
                        {c.location}
                      </div>
                      <div className="text-[10.5px] text-white/45 mt-0.5">
                        {c.tagline}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* ══ CONTACT ════════════════════════════════════ */}
          <div>
            <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-sky-200 mb-4">
              <span className="h-1 w-4 rounded bg-gradient-to-r from-sky-400 to-emerald-400" />
              Contact
            </h4>

            <ul className="space-y-2.5 text-[12.5px]">
              {hasPhone && (
                <li>
                  <a
                    href={`tel:${cleanPhone(settings.contact_phone)}`}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 -mx-2 text-white/80 hover:bg-white/10 hover:text-white transition"
                  >
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-sky-400/20 text-sky-200 ring-1 ring-sky-300/30">
                      <Phone className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-semibold truncate">
                      {settings.contact_phone}
                    </span>
                  </a>
                </li>
              )}

              {hasEmail && (
                <li>
                  <a
                    href={`mailto:${settings.contact_email}`}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 -mx-2 text-white/80 hover:bg-white/10 hover:text-white transition"
                  >
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/30">
                      <Mail className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-semibold break-all">
                      {settings.contact_email}
                    </span>
                  </a>
                </li>
              )}

              {hasWhatsApp && (
                <li>
                  <a
                    href={whatsappLink()}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 -mx-2 text-white/80 hover:bg-white/10 hover:text-white transition"
                  >
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/30">
                      <MessageCircle className="h-3.5 w-3.5" />
                    </div>
                    <span className="font-semibold">WhatsApp us</span>
                  </a>
                </li>
              )}

              {hasAddress && (
                <li>
                  <div className="flex gap-2.5 px-2 py-1.5 -mx-2 text-white/70">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white/10 text-white/70 ring-1 ring-white/15">
                      <MapPin className="h-3.5 w-3.5" />
                    </div>
                    <span className="leading-relaxed">
                      {settings.physical_address}
                    </span>
                  </div>
                </li>
              )}

              {hasHours && (
                <li>
                  <div className="flex gap-2.5 px-2 py-1.5 -mx-2 text-white/70">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white/10 text-white/70 ring-1 ring-white/15">
                      <Clock className="h-3.5 w-3.5" />
                    </div>
                    <span className="leading-relaxed">
                      {settings.office_hours}
                    </span>
                  </div>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* ══ BOTTOM BAR ═══════════════════════════════════ */}
        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11.5px] text-white/60">
          <div className="flex items-center gap-1.5">
            <span>© {year}</span>
            <span className="font-bold text-white">{settings.company_name}</span>
            <span>· All rights reserved.</span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/privacy"
              className="hover:text-white font-semibold transition"
            >
              Privacy
            </Link>
            <span className="h-3 w-px bg-white/20" />
            <Link
              href="/terms"
              className="hover:text-white font-semibold transition"
            >
              Terms
            </Link>
            {hasWhatsApp && (
              <>
                <span className="h-3 w-px bg-white/20" />
                <a
                  href={whatsappLink()}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-semibold transition"
                >
                  Support
                  <ArrowRight className="h-3 w-3" />
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}