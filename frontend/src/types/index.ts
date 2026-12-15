export type UserRole = 'donor' | 'hospital' | 'admin';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type BloodComponent =
  | 'whole_blood'
  | 'packed_rbc'
  | 'platelets'
  | 'plasma'
  | 'cryoprecipitate';

export type DonorAvailability = 'available' | 'unavailable' | 'cooldown';
export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';
export type RequestPriority = 'routine' | 'urgent' | 'emergency';
export type RequestStatus =
  | 'submitted'
  | 'under_review'
  | 'verified'
  | 'matching_donors'
  | 'partially_fulfilled'
  | 'fulfilled'
  | 'cancelled'
  | 'rejected';

export interface NotificationPreferences {
  in_app: boolean;
  email: boolean;
  request_alerts: boolean;
  donor_match_alerts: boolean;
  low_stock_alerts: boolean;
  expiry_alerts: boolean;
  verification_alerts: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  notification_preferences: NotificationPreferences;
  organization_id?: string | null;
  organization_name?: string | null;
  organization_verification_status?: VerificationStatus | null;
}

export interface DiscoverableDonor {
  id: string;
  displayName: string;
  bloodGroup: BloodGroup;
  city: string;
  district: string;
  pinPrefix: string;
  availabilityStatus: DonorAvailability;
  verificationStatus: VerificationStatus;
  consentEmergencyContact: boolean;
  lastDonationDate: string | null;
  intervalCheck: {
    daysSinceLastDonation: number | null;
    intervalMet: boolean;
    intervalNotice: string;
  };
  medicalDisclaimer: string;
}

export interface BloodRequest {
  id: string;
  organization_id: string | null;
  requester_user_id: string;
  blood_group: BloodGroup;
  component_type: BloodComponent;
  quantity_units: number;
  fulfilled_units: number;
  hospital_name: string;
  city: string;
  district: string;
  required_date: string;
  priority: RequestPriority;
  medical_contact_name: string;
  medical_contact_phone: string | null;
  request_reason: string;
  status: RequestStatus;
  verification_status: VerificationStatus;
  rejection_reason?: string | null;
  matches_count?: number;
  accepted_matches_count?: number;
  created_at: string;
  updated_at: string;
}

export interface BloodUnit {
  id: string;
  organization_id: string;
  organization_name?: string;
  unit_identifier: string;
  blood_group: BloodGroup;
  component_type: BloodComponent;
  units_total: number;
  units_available: number;
  units_reserved: number;
  units_issued: number;
  collection_date: string;
  expiration_date: string;
  storage_location: string;
  quality_status: 'quarantined' | 'passed' | 'failed';
  status: 'available' | 'reserved' | 'issued' | 'expired' | 'discarded';
  created_at: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  email_sent?: boolean;
  sms_sent?: boolean;
  delivery_summary?: string | null;
  created_at: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
