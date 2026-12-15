import { apiRequest } from './apiClient';
import { BloodRequest, DiscoverableDonor, PaginationMeta } from '@/types';

export const donorService = {
  search: (filters: Record<string, string | number | boolean | undefined>) =>
    apiRequest<{
      items: DiscoverableDonor[];
      pendingDonorsCount?: number;
      pagination: PaginationMeta;
    }>('/donors/search', {
      query: filters,
    }),

  getMe: () =>
    apiRequest<{
      profile: Record<string, unknown>;
      donations: Record<string, unknown>[];
      matches: Record<string, unknown>[];
      matchedProfileRequests?: BloodRequest[];
      pendingRequestsCount?: number;
    }>('/donors/me'),

  updateMe: (payload: Record<string, unknown>) =>
    apiRequest<{ donorProfile: Record<string, unknown> }>('/donors/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  respondToMatch: (
    matchId: string,
    payload: { status: 'accepted' | 'declined'; donorMessage?: string; shareContactWithRequester: boolean }
  ) =>
    apiRequest<{ match: Record<string, unknown> }>(`/donors/matches/${matchId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  requestContact: (donorId: string, requestId: string) =>
    apiRequest<{ match: Record<string, unknown> }>(`/donors/${donorId}/contact`, {
      method: 'POST',
      body: JSON.stringify({ requestId }),
    }),

  reportDonor: (donorId: string, reason: string) =>
    apiRequest<{ reported: boolean }>(`/donors/${donorId}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};
