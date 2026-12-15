import { apiRequest } from './apiClient';
import { BloodGroup } from '@/types';

export interface PublicOverviewResponse {
  bloodGroupOverview: { bloodGroup: BloodGroup; availableUnits: number }[];
  verifiedHospitals: {
    id: string;
    name: string;
    organization_type: string;
    city: string;
    district: string;
  }[];
  metrics: {
    verifiedDonors: number;
    verifiedOrganizations: number;
    activeVerifiedRequests: number;
    fulfilledRequests: number;
  };
}

export const publicService = {
  getOverview: () => apiRequest<PublicOverviewResponse>('/public/overview'),
  submitContact: (payload: { name: string; email: string; subject: string; message: string }) =>
    apiRequest<{ inquiry: { id: string; created_at: string }; message: string }>('/public/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
