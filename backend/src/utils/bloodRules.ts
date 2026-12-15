import { BloodComponent, BloodGroup, RequestStatus } from '../types/models.js';

/**
 * Standard component-specific maximum storage durations (days).
 * Never assume all blood components share the same storage duration.
 */
export const COMPONENT_SHELF_LIFE_DAYS: Record<BloodComponent, number> = {
  whole_blood: 35,
  packed_rbc: 42,
  platelets: 5,
  plasma: 365,
  cryoprecipitate: 365,
};

export const COMPONENT_STORAGE_CONDITIONS: Record<BloodComponent, string> = {
  whole_blood: '2°C to 6°C (Refrigerated)',
  packed_rbc: '2°C to 6°C (Additive Solution)',
  platelets: '20°C to 24°C (Continuous Agitation)',
  plasma: '-18°C or colder (Frozen)',
  cryoprecipitate: '-18°C or colder (Frozen)',
};

export const LOW_STOCK_THRESHOLD_UNITS = 3;
export const EXPIRY_WARNING_DAYS = 5;
export const DONATION_INTERVAL_DAYS = 90;

/**
 * Red cell donor -> compatible recipient mapping.
 * Key = recipient blood group, Value = compatible donor blood groups.
 */
export const COMPATIBLE_DONOR_GROUPS: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

/**
 * Evaluates ONLY the elapsed days since last reported donation.
 * Does NOT determine medical eligibility (which requires clinical screening).
 */
export function evaluateDonationInterval(lastDonationDate: string | Date | null): {
  daysSinceLastDonation: number | null;
  intervalMet: boolean;
  intervalNotice: string;
} {
  if (!lastDonationDate) {
    return {
      daysSinceLastDonation: null,
      intervalMet: true,
      intervalNotice:
        'No prior donation date recorded. Final medical eligibility must be assessed by qualified healthcare personnel.',
    };
  }

  const last = new Date(lastDonationDate);
  const now = new Date();
  const diffMs = now.getTime() - last.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const met = days >= DONATION_INTERVAL_DAYS;

  return {
    daysSinceLastDonation: Math.max(days, 0),
    intervalMet: met,
    intervalNotice: met
      ? `${days} days since last reported donation (meets ${DONATION_INTERVAL_DAYS}-day reference interval). Clinical screening still required.`
      : `${days} days since last reported donation (within ${DONATION_INTERVAL_DAYS}-day reference waiting interval).`,
  };
}

export function validateComponentShelfLife(
  component: BloodComponent,
  collectionDateStr: string,
  expirationDateStr: string
): { valid: boolean; reason?: string; maxDays: number } {
  const collection = new Date(collectionDateStr);
  const expiration = new Date(expirationDateStr);
  if (Number.isNaN(collection.getTime()) || Number.isNaN(expiration.getTime())) {
    return { valid: false, reason: 'Invalid collection or expiration date', maxDays: COMPONENT_SHELF_LIFE_DAYS[component] };
  }
  const diffDays = Math.ceil((expiration.getTime() - collection.getTime()) / (1000 * 60 * 60 * 24));
  const maxDays = COMPONENT_SHELF_LIFE_DAYS[component];
  if (diffDays <= 0) {
    return { valid: false, reason: 'Expiration date must be after collection date', maxDays };
  }
  if (diffDays > maxDays) {
    return {
      valid: false,
      reason: `Expiration exceeds maximum ${maxDays}-day shelf life for ${component.replace('_', ' ')}`,
      maxDays,
    };
  }
  return { valid: true, maxDays };
}

/**
 * Strict state machine transitions for blood requests.
 * Emergency requests STILL start as 'submitted' and require verification before matching.
 */
export const ALLOWED_REQUEST_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  submitted: ['under_review', 'verified', 'rejected', 'cancelled'],
  under_review: ['verified', 'rejected', 'cancelled'],
  verified: ['matching_donors', 'partially_fulfilled', 'fulfilled', 'cancelled'],
  matching_donors: ['partially_fulfilled', 'fulfilled', 'cancelled'],
  partially_fulfilled: ['fulfilled', 'cancelled'],
  fulfilled: [],
  cancelled: [],
  rejected: [],
};

export function canTransitionRequestStatus(from: RequestStatus, to: RequestStatus): boolean {
  return ALLOWED_REQUEST_TRANSITIONS[from]?.includes(to) ?? false;
}
