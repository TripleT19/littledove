'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { api } from '@/lib/api';
import { getUser, logout, User, Role } from '@/lib/auth';
import {
  LayoutDashboard, ClipboardList, ShoppingBag, UtensilsCrossed,
  Home, Car, BookOpen, Package, Users, BarChart3, LogOut,
  Menu as MenuIcon, UserCircle, X, ChevronsLeft, ChevronsRight,
  ShieldCheck, Crown, UserCog, Receipt, Wallet,
} from 'lucide-react';

/* ══════════════════════════════════════════════════════════════════════
   NAVIGATION
   ══════════════════════════════════════════════════════════════════════ */
type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  badge?: 'admin';
};

const ALL: NavItem[] = [
  { href: '/dashboard',     label: 'Dashboard',    icon: LayoutDashboard },
  { href: '/daily-sheets',  label: 'Daily Sheets', icon: ClipboardList },
  { href: '/orders',        label: 'Orders',       icon: ShoppingBag },
  { href: '/subscriptions', label: 'Meal Plans',   icon: UtensilsCrossed },
  { href: '/invoices',      label: 'Invoices',     icon: Receipt },
  { href: '/hostels',       label: 'Hostels',      icon: Home },
  { href: '/car-hire',      label: 'Car Hire',     icon: Car },
  { href: '/menu',          label: 'Menu',         icon: BookOpen },
  { href: '/inventory',     label: 'Inventory',    icon: Package },
  { href: '/expenses',      label: 'Expenses',     icon: Wallet },
  { href: '/reports',       label: 'Reports',      icon: BarChart3 },
  { href: '/users',         label: 'Users',        icon: Users, badge: 'admin' },
  { href: '/profile',       label: 'My Profile',   icon: UserCircle },
];

const NAV: Record<Role, string[]> = {
  admin: [
    '/dashboard', '/daily-sheets', '/orders', '/subscriptions', '/invoices',
    '/hostels', '/car-hire', '/menu', '/inventory', '/expenses',
    '/reports', '/users', '/profile',
  ],
  coo: [
    '/dashboard', '/daily-sheets', '/orders', '/subscriptions', '/invoices',
    '/hostels', '/car-hire', '/menu', '/inventory', '/expenses',
    '/reports', '/profile',
  ],
  manager: [
    '/dashboard', '/daily-sheets', '/orders', '/subscriptions', '/invoices',
    '/hostels', '/car-hire', '/menu', '/inventory', '/expenses',
    '/reports', '/profile',
  ],
  chef: [
    '/dashboard', '/daily-sheets', '/orders', '/inventory',
    '/menu', '/profile',
  ],
  baker: [
    '/dashboard', '/daily-sheets', '/orders', '/inventory',
    '/menu', '/profile',
  ],
  driver: ['/dashboard', '/car-hire', '/profile'],
  customer: [
    '/dashboard', '/subscriptions', '/orders', '/hostels',
    '/car-hire', '/profile',
  ],
};

/* ══════════════════════════════════════════════════════════════════════
   PAGE TITLE
   ══════════════════════════════════════════════════════════════════════ */
function pageTitle(pathname: string): string {
  const map: Record<string, string> = {
    '/dashboard':     'Dashboard',
    '/daily-sheets':  'Daily Sheets',
    '/orders':        'Orders',
    '/subscriptions': 'Meal Plans',
    '/invoices':      'Invoices',
    '/hostels':       'Hostels',
    '/car-hire':      'Car Hire',
    '/menu':          'Menu Pricing',
    '/inventory':     'Inventory',
    '/expenses':      'Expenses',
    '/reports':       'Reports',
    '/users':         'Manage Users',
    '/profile':       'My Profile',
  };
  const key = Object.keys(map).find(
    (k) => pathname === k || pathname.startsWith(k + '/')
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
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [verifying, setVerifying] = useState(true);

  /* ★ Hydration-safe page title.
     Server renders the placeholder ("Dashboard"); client hydration matches
     that placeholder; only after mount does the real title get applied. */
  const [title, setTitle] = useState<string>('Dashboard');

  useEffect(() => {
    setTitle(pageTitle(pathname));
  }, [pathname]);

  /* Collapsible sidebar — persisted across refreshes */
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('ld_sidebar_collapsed');
    if (stored === '1') setCollapsed(true);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem('ld_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  }, []);

  /* ══════════════════════════════════════════════════════════════════
     BOOTSTRAP
     ══════════════════════════════════════════════════════════════════ */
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

  const allowed = user ? NAV[user.role] || ['/dashboard'] : [];
  const nav = ALL.filter((n) => allowed.includes(n.href));

  /* ══════════════════════════════════════════════════════════════════
     SIDEBAR CONTENT
     ══════════════════════════════════════════════════════════════════ */
  const SidebarInner = (
    <div className="flex flex-col h-full bg-white">

      {/* ── Sidebar header with logo ── */}
      <div className={`shrink-0 flex items-center h-16 border-b border-slate-100 bg-white transition-all duration-300 ${
        collapsed ? 'justify-center px-2' : 'justify-between px-4'
      }`}>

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
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Collapsed-mode expand button */}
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

      {/* ── Nav ── */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-4 space-y-1 px-2">
        {!collapsed && (
          <div className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Menu
          </div>
        )}

        {user
          ? nav.map(({ href, label, icon: Icon, badge }) => {
              const active = pathname === href || pathname.startsWith(href + '/');
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? label : undefined}
                  className={`group relative flex items-center rounded-xl text-sm font-medium transition-all duration-200 ${
                    collapsed
                      ? 'justify-center h-11 w-11 mx-auto'
                      : 'gap-3 px-3 py-2.5'
                  } ${
                    active
                      ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-sky-700'
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                      active ? 'text-white' : 'text-slate-400 group-hover:text-sky-600'
                    }`}
                  />

                  {!collapsed && (
                    <>
                      <span className="truncate flex-1">{label}</span>
                      {badge && (
                        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                          active ? 'bg-white/20 text-white' : 'bg-red-50 text-red-600'
                        }`}>
                          {badge}
                        </span>
                      )}
                    </>
                  )}

                  {collapsed && active && (
                    <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_0_2px_rgba(255,255,255,1)]" />
                  )}

                  {collapsed && (
                    <span className="pointer-events-none absolute left-full ml-3 hidden group-hover:block whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg z-50">
                      {label}
                    </span>
                  )}
                </Link>
              );
            })
          : Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className={`flex items-center animate-pulse rounded-xl ${
                  collapsed ? 'justify-center h-11 w-11 mx-auto' : 'gap-3 px-3 py-2.5'
                }`}
              >
                <div className="h-4 w-4 rounded bg-slate-200" />
                {!collapsed && <div className="h-3 flex-1 rounded bg-slate-200" />}
              </div>
            ))}
      </nav>

      {/* ── User footer ── */}
      <div className="shrink-0 border-t border-slate-100 bg-white p-2.5">
        {user ? (
          <>
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              title={collapsed ? user.full_name : undefined}
              className={`group relative flex items-center rounded-xl transition ${
                collapsed
                  ? 'justify-center h-11 w-11 mx-auto hover:bg-slate-100'
                  : 'gap-3 px-2 py-2 hover:bg-slate-50'
              }`}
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
              className={`group relative mt-1 w-full flex items-center rounded-xl text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 transition ${
                collapsed ? 'justify-center h-10 w-10 mx-auto' : 'gap-3 px-3 py-2'
              }`}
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
          <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : 'px-2 py-2'}`}>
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

  /* ══════════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════════ */
  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50">

      {/* ═══════════════════════════════════════════════════════════════
         DESKTOP SIDEBAR
         ═══════════════════════════════════════════════════════════════ */}
      <aside
        className={`hidden lg:flex h-full shrink-0 border-r border-slate-200 bg-white transition-[width] duration-300 ease-in-out ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {SidebarInner}
      </aside>

      {/* ═══════════════════════════════════════════════════════════════
         MOBILE DRAWER
         ═══════════════════════════════════════════════════════════════ */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 h-full shadow-2xl animate-fade-up bg-white">
            <div className="flex flex-col h-full bg-white">
              <div className="shrink-0 flex items-center justify-between h-16 px-4 border-b border-slate-100">
                <Link href="/dashboard" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 min-w-0">
                  <Logo size={36} />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 leading-none">Little Dove</div>
                    <div className="text-[9px] uppercase tracking-[0.18em] text-slate-400 mt-0.5 font-semibold">
                      Multi-Service
                    </div>
                  </div>
                </Link>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Close menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto py-4 space-y-1 px-2">
                <div className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Menu
                </div>
                {user && nav.map(({ href, label, icon: Icon, badge }) => {
                  const active = pathname === href || pathname.startsWith(href + '/');
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setMobileOpen(false)}
                      className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                        active
                          ? 'bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/25'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-sky-700'
                      }`}
                    >
                      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-white' : 'text-slate-400 group-hover:text-sky-600'}`} />
                      <span className="truncate flex-1">{label}</span>
                      {badge && (
                        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                          active ? 'bg-white/20 text-white' : 'bg-red-50 text-red-600'
                        }`}>
                          {badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              {user && (
                <div className="shrink-0 border-t border-slate-100 bg-white p-3">
                  <Link
                    href="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50 transition"
                  >
                    <div className="h-9 w-9 shrink-0 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-sm shadow-sm">
                      {user.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-800 truncate">{user.full_name}</div>
                      <div className="mt-0.5"><RoleBadge role={user.role} /></div>
                    </div>
                  </Link>
                  <button
                    onClick={async () => {
                      try { await api.post('/auth/logout'); } catch {}
                      logout();
                      router.replace('/login');
                    }}
                    className="mt-1 w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 transition"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
          <div
            className="flex-1 bg-slate-900/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════
         MAIN COLUMN
         ═══════════════════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0 h-full">

        {/* ── Top header ── */}
        <header className="shrink-0 h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 z-30">
          <div className="flex items-center justify-between h-full px-4 lg:px-6">

            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <MenuIcon className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <div
                  className="text-[15px] font-semibold text-slate-900 leading-tight truncate"
                  suppressHydrationWarning
                >
                  {title}
                </div>
                <div className="text-[11px] text-slate-400 leading-tight hidden sm:block">
                  Little Dove · Multi-Service Management
                </div>
              </div>
            </div>

            {user && (
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col items-end">
                  <div className="text-xs font-semibold text-slate-800 truncate max-w-[160px]">
                    {user.full_name}
                  </div>
                  <div className="mt-0.5"><RoleBadge role={user.role} /></div>
                </div>
                <Link
                  href="/profile"
                  className="h-9 w-9 grid place-items-center rounded-full bg-gradient-to-br from-sky-500 to-emerald-500 text-white font-bold text-sm shadow-md shadow-sky-500/20 hover:scale-105 transition-transform"
                  title="View profile"
                >
                  {user.full_name.charAt(0).toUpperCase()}
                </Link>
              </div>
            )}
          </div>
        </header>

        {/* ── Scrollable content ── */}
        <main className="flex-1 overflow-y-auto relative">
          <div className="p-5 lg:p-7">{children}</div>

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
    </div>
  );
}