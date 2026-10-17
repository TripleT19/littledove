'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  Menu, X, Phone, MessageCircle, ChevronRight, Home, Store,
  BedDouble, UtensilsCrossed, Info, Mail, ShoppingBag, Briefcase,
} from 'lucide-react';
import { cn, cleanPhone } from '@/lib/utils';
import { SITE } from '@/lib/config';
import { useSiteSettings } from '@/lib/site-settings';
import { TrackStatusMenu } from '@/components/layout/TrackStatusMenu';

/* ══════════════════════════════════════════════════════════════
   NAV
   ══════════════════════════════════════════════════════════════ */

const NAV = [
  { href: '/',            label: 'Home',                icon: Home },
  { href: '/restaurants', label: 'Restaurants & Cafés', icon: Store },
  { href: '/hostels',     label: 'Hostels',             icon: BedDouble },
  { href: '/meal-plans',  label: 'Meal Plans',          icon: UtensilsCrossed },
  { href: '/careers',     label: 'Careers',             icon: Briefcase },
  { href: '/about',       label: 'About',               icon: Info },
  { href: '/contact',     label: 'Contact',             icon: Mail },
];

const TRACK_ITEMS = [
  { href: '/order-status',     label: 'Food order',     icon: ShoppingBag },
  { href: '/meal-plan-status', label: 'Meal plan',      icon: UtensilsCrossed },
  { href: '/booking-status',   label: 'Hostel booking', icon: BedDouble },
];

/* ══════════════════════════════════════════════════════════════
   HEADER
   ══════════════════════════════════════════════════════════════ */

export function Header() {
  const pathname = usePathname();
  const { settings, whatsappLink } = useSiteSettings();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  /* ── Split company name into two lines for the logo block ── */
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

  return (
    <>
      {/* ── TOP STRIP ────────────────────────────────────── */}
      {(hasPhone || hasEmail || hasWhatsApp) && (
        <div className="hidden md:block bg-gradient-to-r from-sky-600 via-sky-700 to-emerald-600 text-white text-[12px]">
          <div className="container-x flex items-center justify-between py-2">
            <div className="flex items-center gap-3">
              {hasPhone && (
                <a
                  href={`tel:${cleanPhone(settings.contact_phone)}`}
                  className="flex items-center gap-1.5 hover:opacity-90 transition"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {settings.contact_phone}
                </a>
              )}
              {hasPhone && hasEmail && <span className="opacity-40">·</span>}
              {hasEmail && (
                <a
                  href={`mailto:${settings.contact_email}`}
                  className="opacity-90 hover:opacity-100 transition"
                >
                  {settings.contact_email}
                </a>
              )}
            </div>

            <div className="flex items-center gap-4">
              <Link
                href="/order-status"
                className="flex items-center gap-1.5 hover:opacity-90 transition font-semibold"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                Track order
              </Link>
              <span className="opacity-40">·</span>
              <Link
                href="/booking-status"
                className="flex items-center gap-1.5 hover:opacity-90 transition font-semibold"
              >
                <BedDouble className="h-3.5 w-3.5" />
                My booking
              </Link>
              {hasWhatsApp && (
                <>
                  <span className="opacity-40">·</span>
                  <a
                    href={whatsappLink()}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 hover:opacity-90 transition font-semibold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MAIN HEADER ──────────────────────────────────── */}
      <header
        className={cn(
          'sticky top-0 z-40 transition-all duration-300',
          scrolled
            ? 'bg-white/90 backdrop-blur-md shadow-[0_1px_0_0_rgba(15,23,42,0.06),0_8px_24px_-12px_rgba(15,23,42,0.08)]'
            : 'bg-white/70 backdrop-blur border-b border-transparent',
        )}
      >
        <div className="container-x flex items-center justify-between h-16 lg:h-20">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-center gap-3 min-w-0 group"
            aria-label={`${settings.company_name} — Home`}
          >
            <div className="relative h-10 w-10 shrink-0 transition-transform group-hover:scale-105">
              <Image
                src="/logo.png"
                alt={settings.company_name}
                fill
                priority
                sizes="40px"
                className="object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold text-slate-900 leading-none truncate">
                {firstWord}
              </div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-slate-500 font-semibold mt-0.5 truncate">
                {restWord}
              </div>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {NAV.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'relative rounded-xl px-3.5 py-2 text-[13.5px] font-semibold transition-colors',
                    active
                      ? 'text-sky-700 bg-sky-50'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-sky-700',
                  )}
                >
                  {item.label}
                  {active && (
                    <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-6 rounded-full bg-gradient-to-r from-sky-500 to-emerald-500" />
                  )}
                </Link>
              );
            })}

            <TrackStatusMenu />
          </nav>

          {/* Right cluster */}
          <div className="flex items-center gap-2">
            <Link
              href="/book"
              className="hidden sm:inline-flex btn-primary !py-2.5 !px-4 text-[13px]"
            >
              Book Now
            </Link>

            <button
              onClick={() => setOpen((v) => !v)}
              className="lg:hidden grid h-10 w-10 place-items-center rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors"
              aria-label="Toggle menu"
              aria-expanded={open}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* ── MOBILE DRAWER ─────────────────────────────────── */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          />

          <div className="relative h-full w-[86%] max-w-[340px] bg-white shadow-2xl flex flex-col animate-slide-in-left">
            {/* Drawer header */}
            <div className="flex items-center justify-between h-16 px-4 border-b border-slate-100">
              <Link href="/" className="flex items-center gap-2.5" onClick={() => setOpen(false)}>
                <div className="relative h-9 w-9">
                  <Image
                    src="/logo.png"
                    alt={settings.company_name}
                    fill
                    sizes="36px"
                    className="object-contain"
                  />
                </div>
                <div className="leading-tight">
                  <div className="text-[13px] font-extrabold text-slate-900">
                    {firstWord}
                  </div>
                  <div className="text-[9px] uppercase tracking-[0.18em] text-slate-400 font-semibold">
                    {restWord}
                  </div>
                </div>
              </Link>

              <button
                onClick={() => setOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer nav */}
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] font-semibold transition',
                      active
                        ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                        : 'text-slate-700 hover:bg-slate-100',
                    )}
                  >
                    <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-white' : 'text-slate-400')} />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight className={cn('h-4 w-4 shrink-0', active ? 'text-white/70' : 'text-slate-300')} />
                  </Link>
                );
              })}

              {/* Track section */}
              <div className="pt-3 mt-2 border-t border-slate-100">
                <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Track your status
                </div>
                {TRACK_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] font-semibold text-slate-700 hover:bg-slate-100 transition"
                    >
                      <Icon className="h-4 w-4 text-sky-500" />
                      <span className="flex-1">{item.label}</span>
                      <ChevronRight className="h-4 w-4 text-slate-300" />
                    </Link>
                  );
                })}
              </div>
            </nav>

            {/* Drawer footer */}
            <div className="border-t border-slate-100 p-4 space-y-2 bg-slate-50/60">
              <Link
                href="/book"
                onClick={() => setOpen(false)}
                className="btn-primary w-full"
              >
                Book Now
              </Link>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {hasPhone && (
                  <a
                    href={`tel:${cleanPhone(settings.contact_phone)}`}
                    className="flex items-center justify-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-100 transition"
                  >
                    <Phone className="h-3.5 w-3.5 text-sky-600" />
                    Call
                  </a>
                )}
                {hasWhatsApp && (
                  <a
                    href={whatsappLink()}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-white px-3 py-2.5 text-[12px] font-semibold hover:bg-emerald-600 transition"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Animations */}
      <style jsx global>{`
        @keyframes slideInLeft {
          from { transform: translateX(-100%); }
          to   { transform: translateX(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        .animate-slide-in-left { animation: slideInLeft 220ms cubic-bezier(0.32, 0.72, 0, 1); }
        .animate-fade-in       { animation: fadeIn 180ms ease-out; }
      `}</style>
    </>
  );
}