'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { api } from '@/lib/api';
import { getUser, logout, User, Role } from '@/lib/auth';
import { NotificationBell } from '@/components/NotificationBell';
import { DialogProvider } from '@/components/ui/DialogProvider';
import {
  LayoutDashboard, ClipboardList, ShoppingBag, UtensilsCrossed,
  Home, Car, BookOpen, Package, Users, BarChart3, LogOut,
  Menu as MenuIcon, UserCircle, X, ChevronsLeft, ChevronsRight,
  ShieldCheck, Crown, UserCog, Receipt, Wallet, Bell, Globe,
  Briefcase, ChevronDown, Inbox,
  // ── NEW ──────────────────────────────────────────────────
  ClipboardCheck, Settings2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ══════════════════════════════════════════════════════════════════════
   NAVIGATION — GROUPED
   ══════════════════════════════════════════════════════════════════════ */

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  badge?: 'admin' | 'new';
};

type NavGroup = {
  key: string;
  label: string;
  items: NavItem[];
};

const GROUPS: NavGroup[] = [
  {
    key: 'overview',
    label: 'Overview',
    items: [
      { href: '/dashboard',     label: 'Dashboard',     icon: LayoutDashboard },
      { href: '/inquiries',     label: 'Inbox',         icon: Inbox },
      { href: '/reports',       label: 'Reports',       icon: BarChart3 },
      { href: '/notifications', label: 'Notifications', icon: Bell },
      { href: '/profile',       label: 'My Profile',    icon: UserCircle },
    ],
  },
  {
    key: 'food',
    label: 'Food & Beverage',
    items: [
      { href: '/orders',        label: 'Orders',       icon: ShoppingBag },
      { href: '/subscriptions', label: 'Meal Plans',   icon: UtensilsCrossed },
      { href: '/daily-sheets',  label: 'Daily Sheets', icon: ClipboardList },
      { href: '/menu',          label: 'Menu',         icon: BookOpen },
      { href: '/inventory',     label: 'Inventory',    icon: Package },
    ],
  },
  {
    key: 'services',
    label: 'Services',
    items: [
      { href: '/hostels',          label: 'Hostels',          icon: Home },
      // ── NEW ─────────────────────────────────────────────
      { href: '/hostel-bookings',  label: 'Hostel Bookings',  icon: ClipboardCheck },
      { href: '/car-hire',         label: 'Car Hire',         icon: Car },
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    items: [
      { href: '/invoices', label: 'Invoices',       icon: Receipt },
      { href: '/expenses', label: 'Expenses',       icon: Wallet },
      { href: '/ledger',   label: 'Project Ledger', icon: BookOpen },
    ],
  },
  {
    key: 'website',
    label: 'Website',
    items: [
      { href: '/website-content', label: 'Website Content', icon: Globe },
      { href: '/careers',         label: 'Careers',         icon: Briefcase },
    ],
  },
  {
    key: 'admin',
    label: 'Administration',
    items: [
      // ── NEW ─────────────────────────────────────────────
      { href: '/payment-settings', label: 'Payment Settings', icon: Settings2, badge: 'admin' },
      { href: '/users',            label: 'Users',            icon: Users,     badge: 'admin' },
    ],
  },
];

/* ══════════════════════════════════════════════════════════════════════
   ROLE PERMISSIONS
   ══════════════════════════════════════════════════════════════════════ */

const NAV: Record<Role, string[]> = {
  admin: [
    '/dashboard', '/inquiries', '/reports', '/notifications',
    '/orders', '/subscriptions', '/daily-sheets', '/menu', '/inventory',
    '/hostels', '/hostel-bookings', '/car-hire',
    '/invoices', '/expenses', '/ledger',
    '/website-content', '/careers',
    '/payment-settings', '/users', '/profile',
  ],
  coo: [
    '/dashboard', '/inquiries', '/reports', '/notifications',
    '/orders', '/subscriptions', '/daily-sheets', '/menu', '/inventory',
    '/hostels', '/hostel-bookings', '/car-hire',
    '/invoices', '/expenses', '/ledger',
    '/website-content', '/careers',
    '/payment-settings',
    '/profile',
  ],
  manager: [
    '/dashboard', '/inquiries', '/reports', '/notifications',
    '/orders', '/subscriptions', '/daily-sheets', '/menu', '/inventory',
    '/hostels', '/hostel-bookings', '/car-hire',
    '/invoices', '/expenses', '/ledger',
    '/website-content', '/careers',
    '/payment-settings',
    '/profile',
  ],
  chef: [
    '/dashboard', '/notifications',
    '/orders', '/daily-sheets', '/menu', '/inventory',
    '/profile',
  ],
  baker: [
    '/dashboard', '/notifications',
    '/orders', '/daily-sheets', '/menu', '/inventory',
    '/profile',
  ],
  driver: [
    '/dashboard', '/notifications',
    '/car-hire',
    '/profile',
  ],
  customer: [
    '/dashboard', '/notifications',
    '/orders', '/subscriptions',
    '/hostels', '/car-hire',
    '/profile',
  ],
};

/* ══════════════════════════════════════════════════════════════════════
   PAGE TITLE
   ══════════════════════════════════════════════════════════════════════ */

function pageTitle(pathname: string): string {
  const map: Record<string, string> = {
    '/dashboard':       'Dashboard',
    '/inquiries':       'Inbox',
    '/daily-sheets':    'Daily Sheets',
    '/orders':          'Orders',
    '/subscriptions':   'Meal Plans',
    '/invoices':        'Invoices',
    '/hostels':         'Hostels',
    '/hostel-bookings': 'Hostel Bookings',      // ── NEW
    '/car-hire':        'Car Hire',
    '/menu':            'Menu Pricing',
    '/inventory':       'Inventory',
    '/expenses':        'Expenses',
    '/ledger':          'Project Ledger',
    '/reports':         'Reports',
    '/website-content': 'Website Content',
    '/careers':         'Careers',
    '/payment-settings':'Payment Settings',     // ── NEW
    '/users':           'Manage Users',
    '/notifications':   'Notifications',
    '/profile':         'My Profile',
  };
  const key = Object.keys(map).find(
    (k) => pathname === k || pathname.startsWith(k + '/'),
  );
  return key ? map[key] : 'Dashboard';
}

/* ══════════════════════════════════════════════════════════════════════
   ROLE BADGE
   ══════════════════════════════════════════════════════════════════════ */

function RoleBadge({ role }: { role: string }) {
  const meta: Record<string, any> = {
    admin:    { bg: 'bg-red-50',     text: 'text-red-700',     ring: 'ring-red-100',     icon: Crown },
    coo:      { bg: 'bg-purple-50',  text: 'text-purple-700',  ring: 'ring-purple-100',  icon: ShieldCheck },
    manager:  { bg: 'bg-sky-50',     text: 'text-sky-700',     ring: 'ring-sky-100',     icon: UserCog },
    chef:     { bg: 'bg-amber-50',   text: 'text-amber-700',   ring: 'ring-amber-100',   icon: UserCircle },
    baker:    { bg: 'bg-amber-50',   text: 'text-amber-700',   ring: 'ring-amber-100',   icon: UserCircle },
    driver:   { bg: 'bg-emerald-50', text: 'text-emerald-700', ring: 'ring-emerald-100', icon: Car },
    customer: { bg: 'bg-slate-100',  text: 'text-slate-700',   ring: 'ring-slate-200',   icon: UserCircle },
  };
  const m = meta[role] || meta.customer;
  const Icon = m.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full ${m.bg} ${m.text} ${m.ring} ring-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
      <Icon className="h-2.5 w-2.5" />
      {role}
    </span>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   LOGO
   ══════════════════════════════════════════════════════════════════════ */

function Logo({
  size = 40,
  className = '',
  priority = false,
}: {
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div
      className={`relative shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/logo.png"
        alt="Little Dove"
        fill
        sizes={`${size}px`}
        priority={priority}
        className="object-contain"
      />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   LAYOUT
   ══════════════════════════════════════════════════════════════════════ */

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();

  const [user, setUser]             = useState<User | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [verifying, setVerifying]   = useState(true);
  const [title, setTitle]           = useState<string>('Dashboard');
  const [collapsed, setCollapsed]   = useState(false);

  /* ── ACCORDION: exactly one group can be expanded at a time ── */
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  useEffect(() => { setTitle(pageTitle(pathname)); }, [pathname]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (mobileOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = prev; };
    }
  }, [mobileOpen]);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  /* ── Restore sidebar + group state ──────────────────────── */
  useEffect(() => {
    try {
      const rawC = localStorage.getItem('ld_sidebar_collapsed');
      if (rawC === '1') setCollapsed(true);

      const rawG = localStorage.getItem('ld_sidebar_expanded_group');
      if (rawG && typeof rawG === 'string' && rawG.length > 0) {
        setExpandedGroup(rawG);
      }
    } catch { /* ignore */ }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem('ld_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  }, []);

  const toggleGroup = useCallback((key: string) => {
    setExpandedGroup((prev) => {
      const next = prev === key ? null : key;
      try {
        if (next) localStorage.setItem('ld_sidebar_expanded_group', next);
        else      localStorage.removeItem('ld_sidebar_expanded_group');
      } catch { /* ignore */ }
      return next;
    });
  }, []);

  /* ── Bootstrap auth ────────────────────────────────────── */
  useEffect(() => {
    const cached = getUser();
    if (!cached) {
      router.replace('/login');
      setVerifying(false);
      return;
    }
    if (cached.must_change_password && pathname !== '/change-password') {
      router.replace('/change-password');
      setVerifying(false);
      return;
    }
    setUser(cached);

    api.get('/auth/me')
      .then((r) => {
        const fresh: User = r.data.user || r.data;
        if (fresh.must_change_password && pathname !== '/change-password') {
          router.replace('/change-password');
          return;
        }
        setUser(fresh);
        localStorage.setItem('ld_user', JSON.stringify(fresh));
      })
      .catch(() => {
        logout();
        router.replace('/login');
      })
      .finally(() => setVerifying(false));
  }, [router, pathname]);

  /* ── Filter groups by role ────────────────────────────── */
  const allowedList = user ? NAV[user.role] || ['/dashboard'] : [];

  const filteredGroups = useMemo(
    () =>
      GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => allowedList.includes(i.href)),
      })).filter((g) => g.items.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allowedList.join('|')],
  );

  /* ── Auto-expand the group that contains the active page ── */
  useEffect(() => {
    if (!user) return;
    const allowed = NAV[user.role] || ['/dashboard'];
    const activeGroupKey = GROUPS.find((g) =>
      g.items.some(
        (i) =>
          allowed.includes(i.href) &&
          (pathname === i.href || pathname.startsWith(i.href + '/')),
      ),
    )?.key;

    if (!activeGroupKey) return;

    setExpandedGroup((prev) => {
      if (prev === activeGroupKey) return prev;
      try { localStorage.setItem('ld_sidebar_expanded_group', activeGroupKey); }
      catch { /* ignore */ }
      return activeGroupKey;
    });
  }, [pathname, user]);

  /* ══════════════════════════════════════════════════════════
     NAV RENDERER
     ══════════════════════════════════════════════════════════ */

  const renderNavItems = () => {
    if (!user) {
      return (
        <div className="space-y-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                'flex items-center animate-pulse rounded-xl',
                collapsed ? 'justify-center h-11 w-11 mx-auto' : 'gap-3 px-3 py-2.5',
              )}
            >
              <div className="h-4 w-4 rounded bg-slate-200" />
              {!collapsed && <div className="h-3 flex-1 rounded bg-slate-200" />}
            </div>
          ))}
        </div>
      );
    }

    /* ── ICON-ONLY MODE ─────────────────────────────────── */
    if (collapsed) {
      return (
        <div className="space-y-0.5">
          {filteredGroups.map((group, gIdx) => (
            <div key={group.key}>
              {gIdx > 0 && <div className="h-px bg-slate-100 mx-3 my-2" />}
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(href + '/');
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    title={label}
                    className={cn(
                      'group relative flex items-center justify-center h-11 w-11 mx-auto rounded-xl transition-all duration-200',
                      active
                        ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-sky-700 active:bg-slate-200',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-[18px] w-[18px]',
                        active ? 'text-white' : 'text-slate-400 group-hover:text-sky-600',
                      )}
                    />
                    {active && (
                      <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_2px_rgba(255,255,255,1)]" />
                    )}
                    <span className="pointer-events-none absolute left-full ml-3 hidden group-hover:block whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg z-50">
                      {label}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      );
    }

    /* ── GROUPED / ACCORDION MODE ───────────────────────── */
    return (
      <div className="space-y-2">
        {filteredGroups.map((group) => {
          const isOpen = expandedGroup === group.key;
          const hasActive = group.items.some(
            (i) => pathname === i.href || pathname.startsWith(i.href + '/'),
          );

          return (
            <div key={group.key}>
              {/* ── Group header ───────────────────────── */}
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                aria-expanded={isOpen}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg',
                  'text-[10px] font-bold uppercase tracking-[0.14em]',
                  'transition-colors',
                  isOpen
                    ? 'text-sky-700 bg-sky-50/60'
                    : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50',
                )}
              >
                <span className="truncate flex items-center gap-1.5">
                  {group.label}
                  {hasActive && !isOpen && (
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                  )}
                </span>
                <ChevronDown
                  className={cn(
                    'h-3 w-3 shrink-0 transition-transform duration-200',
                    !isOpen && '-rotate-90',
                  )}
                />
              </button>

              {/* ── Items ──────────────────────────────── */}
              {isOpen && (
                <div className="space-y-0.5 mt-0.5">
                  {group.items.map(({ href, label, icon: Icon, badge }) => {
                    const active = pathname === href || pathname.startsWith(href + '/');
                    return (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
                          active
                            ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-sky-700 active:bg-slate-200',
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-[18px] w-[18px] shrink-0 transition-colors',
                            active ? 'text-white' : 'text-slate-400 group-hover:text-sky-600',
                          )}
                        />
                        <span className="truncate flex-1">{label}</span>
                        {badge && (
                          <span
                            className={cn(
                              'shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                              active ? 'bg-white/20 text-white' : 'bg-red-50 text-red-600',
                            )}
                          >
                            {badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const SidebarInner = (
    <div className="flex flex-col h-full bg-white">
      {/* Sidebar header */}
      <div
        className={cn(
          'shrink-0 flex items-center h-16 border-b border-slate-100 bg-white transition-all duration-300',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 min-w-0 group"
          onClick={() => setMobileOpen(false)}
          aria-label="Go to dashboard"
        >
          <Logo size={collapsed ? 38 : 36} priority className="transition-all duration-300" />

          {!collapsed && (
            <div className="min-w-0 transition-all duration-300 overflow-hidden">
              <div className="text-sm font-extrabold text-slate-900 leading-none whitespace-nowrap">
                Little Dove
              </div>
              <div className="text-[9px] uppercase tracking-[0.18em] text-slate-400 whitespace-nowrap mt-0.5 font-semibold">
                Multi-Service
              </div>
            </div>
          )}
        </Link>

        {!collapsed && (
          <button
            onClick={toggleCollapsed}
            className="hidden lg:grid place-items-center rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-all"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <ChevronsLeft className="h-4 w-4" />
          </button>
        )}

        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-2 -mr-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 active:bg-slate-200 transition-colors"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {collapsed && (
        <button
          onClick={toggleCollapsed}
          className="hidden lg:grid place-items-center mx-auto mt-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-all"
          title="Expand sidebar"
          aria-label="Expand sidebar"
        >
          <ChevronsRight className="h-4 w-4" />
        </button>
      )}

      {/* Scrollable nav */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2">
        {renderNavItems()}
      </nav>

      {/* User footer */}
      <div className="shrink-0 border-t border-slate-100 bg-white p-2.5">
        {user ? (
          <>
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              title={collapsed ? user.full_name : undefined}
              className={cn(
                'group relative flex items-center rounded-xl transition',
                collapsed
                  ? 'justify-center h-11 w-11 mx-auto hover:bg-slate-100'
                  : 'gap-3 px-2 py-2 hover:bg-slate-50',
              )}
            >
              <div className="relative shrink-0">
                <div className="h-9 w-9 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-sm shadow-sm">
                  {user.full_name.charAt(0).toUpperCase()}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>

              {!collapsed && (
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-800 truncate leading-tight">
                    {user.full_name}
                  </div>
                  <div className="mt-0.5">
                    <RoleBadge role={user.role} />
                  </div>
                </div>
              )}

              {collapsed && (
                <span className="pointer-events-none absolute left-full ml-3 hidden group-hover:block whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg z-50">
                  {user.full_name}
                </span>
              )}
            </Link>

            <button
              onClick={async () => {
                try { await api.post('/auth/logout'); } catch {}
                logout();
                router.replace('/login');
              }}
              title={collapsed ? 'Sign out' : undefined}
              className={cn(
                'group relative mt-1 w-full flex items-center rounded-xl text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 transition',
                collapsed ? 'justify-center h-10 w-10 mx-auto' : 'gap-3 px-3 py-2',
              )}
            >
              <LogOut className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span>Sign out</span>}

              {collapsed && (
                <span className="pointer-events-none absolute left-full ml-3 hidden group-hover:block whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg z-50">
                  Sign out
                </span>
              )}
            </button>
          </>
        ) : (
          <div className={cn('flex items-center gap-3', collapsed ? 'justify-center' : 'px-2 py-2')}>
            <div className="h-9 w-9 rounded-full bg-slate-200 animate-pulse" />
            {!collapsed && (
              <div className="flex-1 space-y-1">
                <div className="h-3 w-24 rounded bg-slate-200 animate-pulse" />
                <div className="h-2 w-16 rounded bg-slate-200 animate-pulse" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <DialogProvider>
      <div className="h-screen w-screen overflow-hidden flex bg-slate-50">
        {/* DESKTOP SIDEBAR */}
        <aside
          className={cn(
            'hidden lg:flex h-full shrink-0 border-r border-slate-200 bg-white transition-[width] duration-300 ease-in-out',
            collapsed ? 'w-[68px]' : 'w-64',
          )}
        >
          {SidebarInner}
        </aside>

        {/* MOBILE DRAWER */}
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
            <div
              className="w-[280px] max-w-[85vw] h-full shadow-2xl bg-white animate-slide-in-left"
              style={{ animation: 'slideInLeft 220ms cubic-bezier(0.32, 0.72, 0, 1)' }}
            >
              {SidebarInner}
            </div>
            <div
              className="flex-1 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
            />
          </div>
        )}

        {/* MAIN COLUMN */}
        <div className="flex-1 flex flex-col min-w-0 h-full relative">
          <header
            className="shrink-0 sticky top-0 z-40 h-14 sm:h-16 bg-white/85 backdrop-blur-md border-b border-slate-200"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            <div className="flex items-center justify-between h-full px-3 sm:px-4 lg:px-6">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <button
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden grid h-10 w-10 place-items-center rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors -ml-1"
                  aria-label="Open menu"
                >
                  <MenuIcon className="h-5 w-5" />
                </button>

                <div className="min-w-0">
                  <div
                    className="text-[14px] sm:text-[15px] font-semibold text-slate-900 leading-tight truncate"
                    suppressHydrationWarning
                  >
                    {title}
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 leading-tight hidden sm:block">
                    Little Dove · Multi-Service Management
                  </div>
                </div>
              </div>

              {user && (
                <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                  <NotificationBell />
                  <div className="hidden sm:flex flex-col items-end">
                    <div className="text-xs font-semibold text-slate-800 truncate max-w-[160px]">
                      {user.full_name}
                    </div>
                    <div className="mt-0.5"><RoleBadge role={user.role} /></div>
                  </div>
                  <Link
                    href="/profile"
                    className="h-9 w-9 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-sm shadow-md shadow-sky-500/20 hover:scale-105 active:scale-95 transition-transform"
                    title="View profile"
                  >
                    {user.full_name.charAt(0).toUpperCase()}
                  </Link>
                </div>
              )}
            </div>
          </header>

          <main className="flex-1 overflow-y-auto relative">
            <div
              className="p-3 sm:p-5 lg:p-7"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
            >
              {children}
            </div>

            {verifying && !user && (
              <div className="absolute inset-0 z-10 grid place-items-center bg-slate-50/80 backdrop-blur-sm">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-sky-500 border-t-transparent" />
                  <span className="text-xs font-medium text-slate-500">
                    Loading your session…
                  </span>
                </div>
              </div>
            )}
          </main>
        </div>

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
      </div>
    </DialogProvider>
  );
}