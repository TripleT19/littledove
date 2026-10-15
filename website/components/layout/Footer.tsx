import Link from 'next/link';
import Image from 'next/image';
import { MapPin, Phone, Mail, MessageCircle } from 'lucide-react';
import { FacebookIcon, InstagramIcon } from '@/components/ui/BrandIcons';
import { SITE, WHATSAPP_LINK, CAMPUSES } from '@/lib/config';

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 bg-slate-900 text-slate-300">
      <div className="container-x py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="relative h-10 w-10">
                <Image src="/logo.png" alt={SITE.name} fill className="object-contain" />
              </div>
              <div>
                <div className="text-white font-extrabold leading-none">Little Dove</div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400 mt-0.5 font-semibold">
                  Investments
                </div>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-slate-400">
              Serving UNILIA students and staff with quality dining and safe, modern hostel accommodation.
            </p>
            <div className="flex items-center gap-3 mt-5">
              <a href="#" className="grid h-9 w-9 place-items-center rounded-lg bg-slate-800 hover:bg-sky-600 transition" aria-label="Facebook">
                <FacebookIcon className="h-4 w-4" />
              </a>
              <a href="#" className="grid h-9 w-9 place-items-center rounded-lg bg-slate-800 hover:bg-sky-600 transition" aria-label="Instagram">
                <InstagramIcon className="h-4 w-4" />
              </a>
              <a href={WHATSAPP_LINK()} target="_blank" rel="noreferrer" className="grid h-9 w-9 place-items-center rounded-lg bg-slate-800 hover:bg-emerald-600 transition" aria-label="WhatsApp">
                <MessageCircle className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-4">Explore</h4>
            <ul className="space-y-2 text-sm">
              <li><Link href="/restaurants" className="hover:text-white transition">Restaurants & Cafés</Link></li>
              <li><Link href="/hostels" className="hover:text-white transition">Hostels</Link></li>
              <li><Link href="/meal-plans" className="hover:text-white transition">Meal Plans</Link></li>
              <li><Link href="/about" className="hover:text-white transition">About Us</Link></li>
              <li><Link href="/contact" className="hover:text-white transition">Contact</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-4">Campuses</h4>
            <ul className="space-y-3 text-sm">
              {CAMPUSES.map((c) => (
                <li key={c.id} className="flex gap-2">
                  <MapPin className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-white font-semibold">{c.name}</div>
                    <div className="text-xs text-slate-400">{c.location} · {c.tagline}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-white text-sm font-bold uppercase tracking-wider mb-4">Contact</h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2">
                <Phone className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                <a href={`tel:${SITE.phone.replace(/\s/g, '')}`} className="hover:text-white transition">{SITE.phone}</a>
              </li>
              <li className="flex items-start gap-2">
                <Mail className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                <a href={`mailto:${SITE.email}`} className="hover:text-white transition">{SITE.email}</a>
              </li>
              <li className="flex items-start gap-2">
                <MessageCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <a href={WHATSAPP_LINK()} target="_blank" rel="noreferrer" className="hover:text-white transition">
                  WhatsApp us — fastest response
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div>© {year} {SITE.name}. All rights reserved.</div>
          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hover:text-slate-300">Privacy</Link>
            <Link href="/terms" className="hover:text-slate-300">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}