-- ============================================================================
-- LIFE LINK — Automated Integration Test Fixtures (Vitest only)
-- ============================================================================

INSERT INTO profiles (id, email, password_hash, full_name, phone, role, is_active)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'admin@lifelink.org', 'scrypt$1f3c70e2d22179a936fa8448907d367a$3255dab98910f60fbe958b318f6bd13205ba36c1326a0571f0812b0d5349228049e0d7433a2ebcc5ebc4cc837e6464e56752ab9b085b6132512cc011526020eb', 'Dr. Kavita Rao', '+91-9800000001', 'admin', TRUE),
  ('22222222-2222-4222-8222-222222222222', 'coordinator@metrogeneral.org', 'scrypt$1f3c70e2d22179a936fa8448907d367a$3255dab98910f60fbe958b318f6bd13205ba36c1326a0571f0812b0d5349228049e0d7433a2ebcc5ebc4cc837e6464e56752ab9b085b6132512cc011526020eb', 'Arjun Mehta', '+91-9800000002', 'hospital', TRUE),
  ('33333333-3333-4333-8333-333333333333', 'donor.ananya@example.org', 'scrypt$1f3c70e2d22179a936fa8448907d367a$3255dab98910f60fbe958b318f6bd13205ba36c1326a0571f0812b0d5349228049e0d7433a2ebcc5ebc4cc837e6464e56752ab9b085b6132512cc011526020eb', 'Ananya Sharma', '+91-9800000003', 'donor', TRUE),
  ('44444444-4444-4444-8444-444444444444', 'donor.rohan@example.org', 'scrypt$1f3c70e2d22179a936fa8448907d367a$3255dab98910f60fbe958b318f6bd13205ba36c1326a0571f0812b0d5349228049e0d7433a2ebcc5ebc4cc837e6464e56752ab9b085b6132512cc011526020eb', 'Rohan Kulkarni', '+91-9800000004', 'donor', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO organizations (
  id, name, organization_type, license_number, email, phone,
  address_line, city, district, pin_code, verification_status, verified_at, verified_by
)
VALUES
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'Metro General Hospital & Blood Center',
    'hospital',
    'MH-BLD-2026-0041',
    'bloodbank@metrogeneral.org',
    '+91-22-40012000',
    '14 Healthcare Avenue, Worli',
    'Mumbai',
    'Mumbai City',
    '400018',
    'verified',
    NOW(),
    '11111111-1111-4111-8111-111111111111'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO organization_members (organization_id, user_id, member_role, is_active)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', 'owner', TRUE)
ON CONFLICT (organization_id, user_id) DO NOTHING;

INSERT INTO donor_profiles (
  id, user_id, blood_group, date_of_birth, city, district, pin_code,
  availability_status, last_donation_date, consent_public_discovery,
  consent_emergency_contact, verification_status, verified_at, verified_by
)
VALUES
  (
    'd1111111-1111-4111-8111-111111111111',
    '33333333-3333-4333-8333-333333333333',
    'O-',
    '1995-04-12',
    'Mumbai',
    'Mumbai Suburban',
    '400050',
    'available',
    CURRENT_DATE - INTERVAL '140 days',
    TRUE,
    TRUE,
    'verified',
    NOW(),
    '11111111-1111-4111-8111-111111111111'
  ),
  (
    'd2222222-2222-4222-8222-222222222222',
    '44444444-4444-4444-8444-444444444444',
    'A+',
    '1992-09-21',
    'Mumbai',
    'Mumbai City',
    '400018',
    'available',
    CURRENT_DATE - INTERVAL '110 days',
    TRUE,
    TRUE,
    'verified',
    NOW(),
    '11111111-1111-4111-8111-111111111111'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO blood_requests (
  id, organization_id, requester_user_id, blood_group, component_type,
  quantity_units, fulfilled_units, hospital_name, city, district,
  required_date, priority, medical_contact_name, medical_contact_phone,
  request_reason, status, verification_status, verified_by, verified_at
)
VALUES
  (
    'f1111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '22222222-2222-4222-8222-222222222222',
    'O-',
    'packed_rbc',
    3,
    0,
    'Metro General Hospital & Blood Center',
    'Mumbai',
    'Mumbai City',
    CURRENT_DATE + INTERVAL '1 day',
    'emergency',
    'Dr. Sameer Joshi (Transfusion Medicine)',
    '+91-22-40012099',
    'Trauma surgical support — crossmatch standby required',
    'matching_donors',
    'verified',
    '11111111-1111-4111-8111-111111111111',
    NOW()
  )
ON CONFLICT (id) DO NOTHING;
