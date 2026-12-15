import { apiRequest } from './apiClient';
import { BloodUnit, PaginationMeta } from '@/types';

export const inventoryService = {
  list: (filters: Record<string, string | number | undefined>) =>
    apiRequest<{ items: BloodUnit[]; pagination: PaginationMeta }>('/inventory', {
      query: filters,
    }),

  addUnit: (payload: Record<string, unknown>) =>
    apiRequest<{ unit: BloodUnit }>('/inventory', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUnit: (unitId: string, payload: { storageLocation?: string; qualityStatus?: string }) =>
    apiRequest<{ unit: BloodUnit }>(`/inventory/${unitId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reserveUnit: (unitId: string, payload: { quantity: number; requestId?: string; notes?: string }) =>
    apiRequest<{ unit: BloodUnit }>(`/inventory/${unitId}/reserve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  issueUnit: (
    unitId: string,
    payload: { quantity: number; fromReserved: boolean; requestId?: string; notes?: string }
  ) =>
    apiRequest<{ unit: BloodUnit }>(`/inventory/${unitId}/issue`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reconcileUnit: (
    unitId: string,
    payload: { action: 'release' | 'discard' | 'reconcile'; quantity: number; notes: string }
  ) =>
    apiRequest<{ unit: BloodUnit }>(`/inventory/${unitId}/reconcile`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listMovements: (organizationId?: string) =>
    apiRequest<{ items: Record<string, unknown>[] }>('/inventory/movements', {
      query: { organizationId },
    }),

  scanExpiry: () =>
    apiRequest<{ markedExpiredCount: number; expiringSoonCount: number }>('/inventory/scan-expiry', {
      method: 'POST',
    }),
};
