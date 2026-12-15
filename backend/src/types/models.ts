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

export type OrganizationType = 'hospital' | 'blood_bank' | 'clinic';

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

export type MatchStatus = 'invited' | 'accepted' | 'declined' | 'completed' | 'cancelled';

export type UnitQualityStatus = 'quarantined' | 'passed' | 'failed';
export type UnitStatus = 'available' | 'reserved' | 'issued' | 'expired' | 'discarded';

export type NotificationType =
  | 'request_status'
  | 'donor_match'
  | 'low_stock'
  | 'expiry_alert'
  | 'verification_update'
  | 'system';

export interface NotificationPreferences {
  in_app: boolean;
  email: boolean;
  request_alerts: boolean;
  donor_match_alerts: boolean;
  low_stock_alerts: boolean;
  expiry_alerts: boolean;
  verification_alerts: boolean;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  isActive: boolean;
  organizationId?: string | null;
  organizationVerified?: boolean;
}
