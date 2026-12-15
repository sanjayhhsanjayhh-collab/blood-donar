import { apiRequest } from './apiClient';
import { NotificationItem, PaginationMeta } from '@/types';

export const organizationService = {
  getMe: () =>
    apiRequest<{
      organization: Record<string, unknown>;
      requestStats: Record<string, number>;
      inventoryStats: Record<string, number>;
      fulfillmentHistory: Record<string, unknown>[];
    }>('/organizations/me'),

  register: (payload: Record<string, unknown>) =>
    apiRequest<{ organization: Record<string, unknown> }>('/organizations/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const notificationService = {
  list: (page = 1, limit = 15) =>
    apiRequest<{ items: NotificationItem[]; unreadCount: number; pagination: PaginationMeta }>(
      '/notifications',
      { query: { page, limit } }
    ),

  markRead: (notificationId: string) =>
    apiRequest<{ updated: boolean }>(`/notifications/${notificationId}/read`, {
      method: 'PATCH',
    }),

  markAllRead: () =>
    apiRequest<{ updatedCount: number }>('/notifications/read-all', {
      method: 'POST',
    }),
};

export const adminService = {
  getAnalytics: (filters?: Record<string, string | undefined>) =>
    apiRequest<Record<string, unknown>>('/admin/analytics', { query: filters }),

  listUsers: (page = 1, role?: string) =>
    apiRequest<{ items: Record<string, unknown>[]; pagination: PaginationMeta }>('/admin/users', {
      query: { page, limit: 20, role },
    }),

  updateUserAccess: (userId: string, payload: { role?: string; isActive?: boolean }) =>
    apiRequest<{ user: Record<string, unknown> }>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listOrganizations: () =>
    apiRequest<{ items: Record<string, unknown>[] }>('/admin/organizations'),

  verifyOrganization: (orgId: string, payload: { status: string; notes?: string }) =>
    apiRequest<{ organization: Record<string, unknown> }>(`/admin/organizations/${orgId}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyDonor: (donorId: string, payload: { status: string; notes?: string }) =>
    apiRequest<{ donorProfile: Record<string, unknown> }>(`/admin/donors/${donorId}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listDonorReports: () =>
    apiRequest<{ items: Record<string, unknown>[] }>('/admin/donor-reports'),

  listAuditLogs: (page = 1) =>
    apiRequest<{ items: Record<string, unknown>[]; pagination: PaginationMeta }>('/admin/audit-logs', {
      query: { page, limit: 25 },
    }),
};
