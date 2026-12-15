import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DonorCard } from '@/components/donors/DonorCard';
import { RequestCard } from '@/components/requests/RequestCard';
import { DiscoverableDonor, BloodRequest } from '@/types';

describe('Core UI Components', () => {
  it('renders DonorCard with blood group, masked display name, and clinical disclaimer', () => {
    const donor: DiscoverableDonor = {
      id: 'd1',
      displayName: 'Ananya S.',
      bloodGroup: 'O-',
      city: 'Mumbai',
      district: 'Mumbai Suburban',
      pinPrefix: '400***',
      availabilityStatus: 'available',
      verificationStatus: 'verified',
      consentEmergencyContact: true,
      lastDonationDate: '2026-01-01',
      intervalCheck: {
        daysSinceLastDonation: 120,
        intervalMet: true,
        intervalNotice: '120 days since last reported donation. Clinical screening still required.',
      },
      medicalDisclaimer: 'Profile interval data does not confirm medical eligibility.',
    };

    const onContact = vi.fn();
    render(<DonorCard donor={donor} onRequestContact={onContact} canRequestContact />);

    expect(screen.getByText('Ananya S.')).toBeInTheDocument();
    expect(screen.getByText('O-')).toBeInTheDocument();
    expect(screen.getByText(/Clinical screening still required/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Request Contact/i }));
    expect(onContact).toHaveBeenCalledWith(donor);
  });

  it('renders RequestCard with priority, verification status, and hospital details', () => {
    const req: BloodRequest = {
      id: 'r1',
      organization_id: 'o1',
      requester_user_id: 'u1',
      blood_group: 'A+',
      component_type: 'packed_rbc',
      quantity_units: 3,
      fulfilled_units: 0,
      hospital_name: 'Metro General Hospital',
      city: 'Mumbai',
      district: 'Mumbai City',
      required_date: '2026-12-22',
      priority: 'emergency',
      medical_contact_name: 'Dr. Rao',
      medical_contact_phone: '******2099',
      request_reason: 'Trauma support',
      status: 'verified',
      verification_status: 'verified',
      created_at: '2026-12-10T00:00:00Z',
      updated_at: '2026-12-10T00:00:00Z',
    };

    render(<RequestCard request={req} />);
    expect(screen.getByText('A+')).toBeInTheDocument();
    expect(screen.getByText(/Metro General Hospital/i)).toBeInTheDocument();
    expect(screen.getByText(/emergency/i)).toBeInTheDocument();
  });
});
