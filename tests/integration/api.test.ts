import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import request from 'supertest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.SUPABASE_JWT_SECRET = 'test-jwt-secret-key-for-integration-suite-32';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
});

import { setDbPool } from '../../backend/src/config/db.js';
import { createApp } from '../../backend/src/app.js';
import { createTestPgAdapter } from './pgliteAdapter.js';
import type { PGlite } from '@electric-sql/pglite';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const HOSPITAL_ID = '22222222-2222-4222-8222-222222222222';
const DONOR_ID = '33333333-3333-4333-8333-333333333333';

function signToken(sub: string, offsetSeconds = 3600) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ sub, aud: 'authenticated', iat: now, exp: now + offsetSeconds })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', process.env.SUPABASE_JWT_SECRET!)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

describe('LIFE LINK API Integration Suite (PostgreSQL + Express)', () => {
  let pg: PGlite;
  let app: ReturnType<typeof createApp>;

  const adminToken = signToken(ADMIN_ID);
  const hospitalToken = signToken(HOSPITAL_ID);
  const donorToken = signToken(DONOR_ID);

  beforeAll(async () => {
    const setup = await createTestPgAdapter();
    pg = setup.pg;
    setDbPool(setup.adapter);
    app = createApp();
  });

  afterAll(async () => {
    if (pg) await pg.close();
  });

  it('rejects unauthenticated and invalid/expired JWT requests', async () => {
    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);

    const expiredToken = signToken(DONOR_ID, -10);
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
  });

  it('prevents privilege escalation and unauthorized role access', async () => {
    // Donor cannot change their own role via PATCH /api/auth/me
    const escalate = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ role: 'admin' });
    expect(escalate.status).toBe(400);

    // Donor cannot access admin analytics or hospital inventory
    const adminCheck = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(adminCheck.status).toBe(403);

    const invCheck = await request(app)
      .get('/api/inventory')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(invCheck.status).toBe(403);
  });

  it('enforces privacy-preserving donor discovery (only verified + consenting, no PII leak)', async () => {
    // Insert an unverified/non-consenting donor to confirm exclusion
    await pg.query(
      `INSERT INTO profiles (id, email, full_name, phone, role)
       VALUES ('66666666-6666-4666-8666-666666666666', 'hidden@example.org', 'Hidden Person', '+91-9999999999', 'donor')`
    );
    await pg.query(
      `INSERT INTO donor_profiles (id, user_id, blood_group, date_of_birth, city, district, pin_code, consent_public_discovery, verification_status)
       VALUES ('d6666666-6666-4666-8666-666666666666', '66666666-6666-4666-8666-666666666666', 'O-', '1990-01-01', 'Mumbai', 'Mumbai City', '400001', FALSE, 'pending')`
    );

    const res = await request(app).get('/api/donors/search?bloodGroup=O-&city=Mumbai');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
    const donor = res.body.items[0];
    expect(donor.displayName).toBe('Ananya S.');
    expect(donor.phone).toBeUndefined();
    expect(donor.email).toBeUndefined();
    expect(donor.date_of_birth).toBeUndefined();
    expect(donor.medicalDisclaimer).toContain('does not confirm medical eligibility');
  });

  it('auto-verifies & auto-matches requests from verified hospitals while gating unverified org requests', async () => {
    // 1. Unverified hospital must still go through admin verification
    await pg.query(
      `INSERT INTO profiles (id, email, full_name, role)
       VALUES ('77777777-7777-4777-8777-777777777777', 'pending.hosp@example.org', 'Pending Hosp', 'hospital')`
    );
    await pg.query(
      `INSERT INTO organizations (id, name, organization_type, license_number, email, phone, address_line, city, district, pin_code, verification_status)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Pending Clinic', 'hospital', 'LIC-PEND-1', 'pending@clinic.org', '9999999999', '1 Main Rd', 'Mumbai', 'Mumbai', '400001', 'pending')`
    );
    await pg.query(
      `INSERT INTO organization_members (organization_id, user_id, member_role, is_active)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '77777777-7777-4777-8777-777777777777', 'owner', TRUE)`
    );
    const pendingHospToken = signToken('77777777-7777-4777-8777-777777777777');

    const pendingReq = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${pendingHospToken}`)
      .send({
        bloodGroup: 'AB-',
        componentType: 'packed_rbc',
        quantityUnits: 1,
        city: 'Mumbai',
        district: 'Mumbai City',
        requiredDate: '2026-12-22',
        priority: 'emergency',
        medicalContactName: 'Dr. Pending',
        medicalContactPhone: '+91-22-11112222',
        requestReason: 'Emergency standby test',
      });
    expect(pendingReq.status).toBe(201);
    expect(pendingReq.body.request.verification_status).toBe('pending');
    expect(pendingReq.body.request.status).toBe('submitted');

    // Unverified org cannot bypass verification
    const bypassRes = await request(app)
      .patch(`/api/requests/${pendingReq.body.request.id}/status`)
      .set('Authorization', `Bearer ${pendingHospToken}`)
      .send({ status: 'matching_donors' });
    expect(bypassRes.status).toBe(403);

    // Admin verifies pending request
    const adminVerify = await request(app)
      .post(`/api/requests/${pendingReq.body.request.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ verificationStatus: 'verified', notes: 'Verified with clinic' });
    expect(adminVerify.status).toBe(200);
    expect(adminVerify.body.request.verification_status).toBe('verified');

    // 2. Already-verified hospital submits a request -> auto-verified & auto-matched immediately
    const reqPayload = {
      bloodGroup: 'B-',
      componentType: 'packed_rbc',
      quantityUnits: 2,
      city: 'Mumbai',
      district: 'Mumbai City',
      requiredDate: '2026-12-20',
      priority: 'emergency',
      medicalContactName: 'Dr. Test',
      medicalContactPhone: '+91-22-99887766',
      requestReason: 'Emergency trauma transfusion standby',
    };

    const createRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send(reqPayload);

    expect(createRes.status).toBe(201);
    expect(createRes.body.request.priority).toBe('emergency');
    expect(createRes.body.request.verification_status).toBe('verified');
    expect(createRes.body.request.status).toBe('matching_donors');
    expect(createRes.body.autoMatchedCount).toBeGreaterThanOrEqual(1);

    // Duplicate submission must still be rejected with 409
    const dupRes = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send(reqPayload);
    expect(dupRes.status).toBe(409);

    // O- donor (DONOR_ID) immediately received automatic match notification with phone & email channel summary
    const donorNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(donorNotifs.status).toBe(200);
    const autoMatchNotif = donorNotifs.body.items.find(
      (n: { type: string; title: string }) => n.type === 'donor_match' && n.title.includes('B-')
    );
    expect(autoMatchNotif).toBeTruthy();
    expect(autoMatchNotif.delivery_summary).toContain('Email');
    expect(autoMatchNotif.delivery_summary).toContain('SMS');
  });

  it('enforces transaction-safe inventory reserve, issue, expiry blocks, and shelf-life checks', async () => {
    const today = new Date();
    const col = new Date(today.getTime() - 2 * 86400000).toISOString().slice(0, 10);
    const validExp = new Date(today.getTime() + 10 * 86400000).toISOString().slice(0, 10);
    const badPlateletExp = new Date(today.getTime() + 20 * 86400000).toISOString().slice(0, 10);

    // Platelets cannot have > 5 day shelf life
    const badShelf = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({
        unitIdentifier: 'BAD-PLT-001',
        bloodGroup: 'A+',
        componentType: 'platelets',
        unitsTotal: 2,
        collectionDate: col,
        expirationDate: badPlateletExp,
        storageLocation: 'Incubator 1',
      });
    expect(badShelf.status).toBe(400);

    // Valid packed RBC lot
    const addRes = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({
        unitIdentifier: 'TEST-RBC-9001',
        bloodGroup: 'O+',
        componentType: 'packed_rbc',
        unitsTotal: 5,
        collectionDate: col,
        expirationDate: validExp,
        storageLocation: 'Cold Room B',
      });
    expect(addRes.status).toBe(201);
    const unitId = addRes.body.unit.id;

    // Duplicate unit identifier rejected
    const dupUnit = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({
        unitIdentifier: 'TEST-RBC-9001',
        bloodGroup: 'O+',
        componentType: 'packed_rbc',
        unitsTotal: 1,
        collectionDate: col,
        expirationDate: validExp,
        storageLocation: 'Cold Room B',
      });
    expect(dupUnit.status).toBe(409);

    // Reserve 2 units
    const resRes = await request(app)
      .post(`/api/inventory/${unitId}/reserve`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ quantity: 2, notes: 'Pre-op crossmatch' });
    expect(resRes.status).toBe(200);
    expect(resRes.body.unit.units_available).toBe(3);
    expect(resRes.body.unit.units_reserved).toBe(2);

    // Prevent negative inventory (trying to reserve 10 > 3 available)
    const overReserve = await request(app)
      .post(`/api/inventory/${unitId}/reserve`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ quantity: 10 });
    expect(overReserve.status).toBe(400);

    // Issue 2 from reserved
    const issueRes = await request(app)
      .post(`/api/inventory/${unitId}/issue`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ quantity: 2, fromReserved: true });
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.unit.units_reserved).toBe(0);
    expect(issueRes.body.unit.units_issued).toBe(2);

    // Expired unit cannot be issued
    const expiredCol = new Date(today.getTime() - 20 * 86400000).toISOString().slice(0, 10);
    const expiredDate = new Date(today.getTime() - 1 * 86400000).toISOString().slice(0, 10);
    const expAdd = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({
        unitIdentifier: 'EXP-RBC-0001',
        bloodGroup: 'B+',
        componentType: 'packed_rbc',
        unitsTotal: 2,
        collectionDate: expiredCol,
        expirationDate: expiredDate,
        storageLocation: 'Quarantine',
      });
    expect(expAdd.status).toBe(201);
    const expIssue = await request(app)
      .post(`/api/inventory/${expAdd.body.unit.id}/issue`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ quantity: 1, fromReserved: false });
    expect(expIssue.status).toBe(400);
    expect(expIssue.body.code).toBe('UNIT_EXPIRED');
  });

  it('runs privacy-safe donor match notification workflow without duplicate spam', async () => {
    const reqId = 'f1111111-1111-4111-8111-111111111111';
    const donorProfileId = 'd1111111-1111-4111-8111-111111111111';

    const matchRes = await request(app)
      .post(`/api/requests/${reqId}/match-donors`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ donorIds: [donorProfileId] });
    expect(matchRes.status).toBe(201);

    // Check donor received notification without sensitive recipient PII
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.items.length).toBeGreaterThanOrEqual(1);
    const latest = notifRes.body.items[0];
    expect(latest.message).not.toContain('Trauma surgical');

    // Repeating same match should not generate duplicate notifications (dedupeKey)
    const countBefore = notifRes.body.items.length;
    await request(app)
      .post(`/api/requests/${reqId}/match-donors`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ donorIds: [donorProfileId] });
    const notifAfter = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(notifAfter.body.items.length).toBe(countBefore);
  });

  it('registers, hashes password with scrypt, rejects wrong password, and logs in cleanly', async () => {
    const regRes = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'new.donor@example.org',
        password: 'Password123',
        fullName: 'Meera Nair',
        phone: '+91-9811112222',
        role: 'donor',
        donorProfile: {
          bloodGroup: 'O+',
          dateOfBirth: '1996-05-14',
          city: 'Mumbai',
          district: 'Mumbai City',
          pinCode: '400001',
          consentPublicDiscovery: true,
        },
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.session?.accessToken).toBeTruthy();

    // Wrong password rejected
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'new.donor@example.org', password: 'WrongPassword1' });
    expect(badLogin.status).toBe(401);

    // Valid login succeeds and token grants access to /api/auth/me without exposing password_hash
    const goodLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'new.donor@example.org', password: 'Password123' });
    expect(goodLogin.status).toBe(200);
    const token = goodLogin.body.session.accessToken;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.profile.email).toBe('new.donor@example.org');
    expect(meRes.body.profile.password_hash).toBeUndefined();

    // Pending donor must NOT be discoverable until admin verifies them
    const beforeVerifySearch = await request(app).get('/api/donors/search?bloodGroup=O%2B&city=Mumbai');
    expect(beforeVerifySearch.body.items.some((d: { displayName: string }) => d.displayName === 'Meera N.')).toBe(false);

    // Admin verifies donor profile
    const donorProfileRes = await request(app)
      .get('/api/donors/me')
      .set('Authorization', `Bearer ${token}`);
    const newDonorId = donorProfileRes.body.profile.id;

    const verifyRes = await request(app)
      .post(`/api/admin/donors/${newDonorId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'verified', notes: 'Identity checked' });
    expect(verifyRes.status).toBe(200);

    // Verified & consenting donor now appears in Donor Search
    const afterVerifySearch = await request(app).get('/api/donors/search?bloodGroup=O%2B&city=Mumbai');
    expect(afterVerifySearch.body.items.some((d: { displayName: string }) => d.displayName === 'Meera N.')).toBe(true);

    // Verified donor responds directly to a verified compatible blood request
    const verifiedReqId = 'f1111111-1111-4111-8111-111111111111';
    const setupStatus = await request(app).get('/api/auth/setup-status');
    expect(setupStatus.body.hasAdmin).toBe(true);

    // Initial admin setup must be blocked when an admin already exists
    const blockedAdmin = await request(app).post('/api/auth/setup-admin').send({
      email: 'attacker@example.org',
      password: 'Password123',
      fullName: 'Attacker',
    });
    expect(blockedAdmin.status).toBe(403);

    // O- donor (DONOR_ID) responds directly to O- request
    const donorResp = await request(app)
      .post(`/api/requests/${verifiedReqId}/respond`)
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ donorMessage: 'Available today', shareContactWithRequester: true });
    expect(donorResp.status).toBe(201);

    // Hospital sees accepted match with consented donor contact
    const matchesRes = await request(app)
      .get(`/api/requests/${verifiedReqId}/matches`)
      .set('Authorization', `Bearer ${hospitalToken}`);
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.items[0].contactEmail).toBe('donor.ananya@example.org');

    // Admin cannot suspend their own account
    const selfSuspend = await request(app)
      .patch(`/api/admin/users/${ADMIN_ID}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfSuspend.status).toBe(403);

    // Bootstrap & register endpoints reject missing role-specific sub-objects
    const invalidBootstrap = await request(app)
      .post('/api/auth/bootstrap')
      .send({ fullName: 'Missing Profile', role: 'donor' });
    expect(invalidBootstrap.status).toBe(400);

    const invalidReg = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'incomplete.donor@example.org',
        password: 'Password123',
        fullName: 'Incomplete Donor',
        role: 'donor',
      });
    expect(invalidReg.status).toBe(400);

    // Complete match donation records donation, updates donor history & admin monthly trends
    const matchId = matchesRes.body.items[0].id;
    const completeRes = await request(app)
      .post(`/api/requests/${verifiedReqId}/matches/${matchId}/complete`)
      .set('Authorization', `Bearer ${hospitalToken}`)
      .send({ unitsDonated: 1, screeningPassedNote: 'Passed hemoglobin & vitals' });
    expect(completeRes.status).toBe(201);

    const donorHistory = await request(app)
      .get('/api/donors/me')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(donorHistory.body.donations.length).toBeGreaterThanOrEqual(1);
    expect(donorHistory.body.profile.availability_status).toBe('cooldown');

    const analytics = await request(app)
      .get('/api/admin/analytics')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.monthlyDonationTrends.length).toBeGreaterThanOrEqual(1);
  });
});
