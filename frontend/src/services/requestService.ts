import { apiRequest } from './apiClient';
import { BloodRequest, PaginationMeta } from '@/types';

export const requestService = {
  listPublic: (filters: Record<string, string | number | undefined>) =>
    apiRequest<{
      items: BloodRequest[];
      pendingVerificationCount?: number;
      pagination: PaginationMeta;
    }>('/requests/public', {
      query: filters,
    }),

  list: (filters: Record<string, string | number | undefined>) =>
    apiRequest<{ items: BloodRequest[]; pagination: PaginationMeta }>('/requests', {
      query: filters,
    }),

  create: (payload: Record<string, unknown>) =>
    apiRequest<{ request: BloodRequest; deduplicated: boolean; autoMatchedCount?: number }>(
      '/requests',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  update: (requestId: string, payload: Record<string, unknown>) =>
    apiRequest<{ request: BloodRequest }>(`/requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  verify: (requestId: string, payload: { verificationStatus: 'verified' | 'rejected'; notes?: string }) =>
    apiRequest<{ request: BloodRequest }>(`/requests/${requestId}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStatus: (requestId: string, payload: { status: string; fulfilledUnits?: number; notes?: string }) =>
    apiRequest<{ request: BloodRequest }>(`/requests/${requestId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  matchDonors: (requestId: string, donorIds: string[]) =>
    apiRequest<{ matchedCount: number }>(`/requests/${requestId}/match-donors`, {
      method: 'POST',
      body: JSON.stringify({ donorIds }),
    }),

  autoMatchDonors: (requestId: string) =>
    apiRequest<{ matchedCount: number; totalCompatibleDonors: number }>(
      `/requests/${requestId}/auto-match`,
      { method: 'POST' }
    ),

  listMatches: (requestId: string) =>
    apiRequest<{
      items: {
        id: string;
        status: string;
        donorMessage: string | null;
        shareContactWithRequester: boolean;
        respondedAt: string | null;
        bloodGroup: string;
        city: string;
        donorDisplayName: string;
        contactPhone: string | null;
        contactEmail: string | null;
      }[];
    }>(`/requests/${requestId}/matches`),

  respondToRequest: (
    requestId: string,
    payload: { donorMessage?: string; shareContactWithRequester: boolean }
  ) =>
    apiRequest<{ match: Record<string, unknown> }>(`/requests/${requestId}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeMatchDonation: (
    requestId: string,
    matchId: string,
    payload: { unitsDonated?: number; screeningPassedNote?: string }
  ) =>
    apiRequest<{ donation: Record<string, unknown> }>(
      `/requests/${requestId}/matches/${matchId}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};
