'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getUser, logout, User } from '@/lib/auth';
import { api } from '@/lib/api';
// ... (import your sidebar/nav components)

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const cached = getUser();
    if (!cached) {
      router.replace('/login');
      return;
    }
    setUser(cached);
    api.get('/auth/me').catch(() => {
      logout();
      router.replace('/login');
    });
  }, [router]);

  if (!user) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  // Once user is loaded, render the full sidebar + main content
  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* ... your full sidebar markup here ... */}
      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}