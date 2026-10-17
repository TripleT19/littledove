'use client';

import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * "Go to top" button.
 * Appears after the user scrolls past 400px and smooth-scrolls back up.
 * Positioned above the WhatsApp button (which sits at bottom-5 right-5).
 */
export function ScrollToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 400);
    onScroll();                                    // set initial state on mount
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Scroll back to top"
      tabIndex={visible ? 0 : -1}
      className={cn(
        'fixed right-5 bottom-24 z-40 grid h-12 w-12 place-items-center rounded-full',
        'bg-white text-slate-700 shadow-lg ring-1 ring-slate-200/80',
        'transition-all duration-300 ease-out',
        'hover:bg-slate-50 hover:text-slate-900 hover:scale-105 hover:shadow-xl',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2',
        visible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-4 pointer-events-none',
      )}
    >
      <ArrowUp className="h-5 w-5" strokeWidth={2.5} />
    </button>
  );
}