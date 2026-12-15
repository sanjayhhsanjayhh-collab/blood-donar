import { describe, expect, it } from 'vitest';
import {
  canTransitionRequestStatus,
  COMPONENT_SHELF_LIFE_DAYS,
  evaluateDonationInterval,
  validateComponentShelfLife,
} from '../../backend/src/utils/bloodRules.js';
import { maskDonorDisplayName, maskPhone, sanitizeText } from '../../backend/src/utils/sanitize.js';

describe('Blood Domain Rules & Privacy Utilities', () => {
  it('enforces component-specific storage durations', () => {
    expect(COMPONENT_SHELF_LIFE_DAYS.platelets).toBe(5);
    expect(COMPONENT_SHELF_LIFE_DAYS.whole_blood).toBe(35);
    expect(COMPONENT_SHELF_LIFE_DAYS.packed_rbc).toBe(42);
    expect(COMPONENT_SHELF_LIFE_DAYS.plasma).toBe(365);

    const invalidPlatelets = validateComponentShelfLife('platelets', '2026-01-01', '2026-01-20');
    expect(invalidPlatelets.valid).toBe(false);
    expect(invalidPlatelets.maxDays).toBe(5);

    const validRbc = validateComponentShelfLife('packed_rbc', '2026-01-01', '2026-02-05');
    expect(validRbc.valid).toBe(true);
  });

  it('evaluates donation interval without claiming medical eligibility', () => {
    const recent = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10);
    const recentCheck = evaluateDonationInterval(recent);
    expect(recentCheck.intervalMet).toBe(false);

    const older = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
    const olderCheck = evaluateDonationInterval(older);
    expect(olderCheck.intervalMet).toBe(true);
    expect(olderCheck.intervalNotice.toLowerCase()).toContain('clinical screening');
  });

  it('enforces strict request state machine transitions', () => {
    expect(canTransitionRequestStatus('submitted', 'verified')).toBe(true);
    expect(canTransitionRequestStatus('submitted', 'fulfilled')).toBe(false);
    expect(canTransitionRequestStatus('fulfilled', 'cancelled')).toBe(false);
    expect(canTransitionRequestStatus('verified', 'matching_donors')).toBe(true);
  });

  it('masks donor names, phone numbers, and strips HTML tags', () => {
    expect(maskDonorDisplayName('Ananya Sharma')).toBe('Ananya S.');
    expect(maskPhone('+91-9876543210')).toBe('******3210');
    expect(sanitizeText('<script>alert(1)</script>Mumbai')).toBe('scriptalert(1)/scriptMumbai');
  });
});
