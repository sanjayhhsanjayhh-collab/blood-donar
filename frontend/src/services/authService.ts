import { apiRequest, setStoredAccessToken } from './apiClient';
import { getSupabaseClient } from './supabaseClient';
import { UserProfile } from '@/types';

export const authService = {
  getSetupStatus: () => apiRequest<{ hasAdmin: boolean }>('/auth/setup-status'),

  setupAdmin: async (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
  }) => {
    const res = await apiRequest<{
      user: { id: string; email: string; fullName: string; role: string };
      session: { accessToken: string } | null;
    }>('/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.session?.accessToken) {
      setStoredAccessToken(res.session.accessToken);
    }
    return res;
  },

  register: async (payload: Record<string, unknown>) => {
    const res = await apiRequest<{
      user: { id: string; email: string; fullName: string; role: string };
      session: { accessToken: string } | null;
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.session?.accessToken) {
      setStoredAccessToken(res.session.accessToken);
    }
    return res;
  },

  login: async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.session) {
        throw new Error(error?.message || 'Invalid credentials');
      }
      setStoredAccessToken(data.session.access_token);
      const me = await apiRequest<{ profile: UserProfile }>('/auth/me');
      return { profile: me.profile };
    }

    const res = await apiRequest<{
      user: { id: string; email: string; fullName: string; role: string };
      session: { accessToken: string };
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.session?.accessToken) {
      setStoredAccessToken(res.session.accessToken);
    }
    const me = await apiRequest<{ profile: UserProfile }>('/auth/me');
    return { profile: me.profile };
  },

  logout: async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    setStoredAccessToken(null);
  },

  getMe: () => apiRequest<{ profile: UserProfile }>('/auth/me'),

  updateMe: (payload: {
    fullName?: string;
    phone?: string | null;
    notificationPreferences?: Record<string, boolean>;
  }) =>
    apiRequest<{ profile: UserProfile }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteMe: () =>
    apiRequest<{ deleted: boolean }>('/auth/me', {
      method: 'DELETE',
    }),
};
