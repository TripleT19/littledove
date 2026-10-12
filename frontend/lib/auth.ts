export type Role = 'admin' | 'coo' | 'manager' | 'chef' | 'baker' | 'driver' | 'customer';

export interface User {
  id: number;
  full_name: string;
  email: string | null;
  username?: string | null;
  phone?: string | null;
  role: Role;
  outlet_id?: number | null;
  is_active?: boolean;
  must_change_password?: boolean;
}

const AUTH_VERSION = 3;

export const saveAuth = (token: string, user: User) => {
  localStorage.setItem('ld_token', token);
  localStorage.setItem('ld_user', JSON.stringify(user));
  localStorage.setItem('ld_auth_version', String(AUTH_VERSION));
};

export const getUser = (): User | null => {
  if (typeof window === 'undefined') return null;

  if (localStorage.getItem('ld_auth_version') !== String(AUTH_VERSION)) {
    localStorage.removeItem('ld_token');
    localStorage.removeItem('ld_user');
    localStorage.removeItem('ld_auth_version');
    return null;
  }

  const raw = localStorage.getItem('ld_user');
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return {
      ...parsed,
      id: Number(parsed.id),
      outlet_id: parsed.outlet_id != null ? Number(parsed.outlet_id) : null,
    };
  } catch {
    return null;
  }
};

export const logout = () => {
  localStorage.removeItem('ld_token');
  localStorage.removeItem('ld_user');
  localStorage.removeItem('ld_auth_version');
};

export const canManage = (role?: Role) =>
  role === 'admin' || role === 'coo' || role === 'manager';