'use client';

import { MessageCircle } from 'lucide-react';
import { useSiteSettings } from '@/lib/site-settings';

export function WhatsAppButton() {
  const { whatsappLink, settings } = useSiteSettings();
  const num = (settings.whatsapp_number || '').replace(/\D/g, '');
  if (!num) return null;

  return (
    <a
      href={whatsappLink()}
      target="_blank"
      rel="noreferrer"
      aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-40 group flex items-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white pl-3 pr-4 py-3 shadow-lg shadow-emerald-500/30 transition-all hover:scale-105"
    >
      <span className="relative grid h-7 w-7 place-items-center">
        <span className="absolute inset-0 rounded-full bg-white/30 animate-ping" />
        <MessageCircle className="h-5 w-5 relative" />
      </span>
      <span className="hidden sm:inline text-sm font-bold">Chat with us</span>
    </a>
  );
}