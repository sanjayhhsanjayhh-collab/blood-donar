-- ============================================================================
-- LIFE LINK — 003 Transaction-Safe Inventory & Verification Helpers
-- ============================================================================

-- Atomic unit reservation inside database transaction
CREATE OR REPLACE FUNCTION reserve_blood_unit(
  p_unit_id UUID,
  p_organization_id UUID,
  p_quantity INTEGER,
  p_request_id UUID,
  p_performed_by UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS blood_units
LANGUAGE plpgsql
AS $$
DECLARE
  v_unit blood_units;
  v_new_avail INTEGER;
  v_new_res INTEGER;
  v_new_status unit_status;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Reservation quantity must be positive';
  END IF;

  SELECT * INTO v_unit
  FROM blood_units
  WHERE id = p_unit_id AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Blood unit not found for organization';
  END IF;

  IF v_unit.expiration_date <= CURRENT_DATE THEN
    RAISE EXCEPTION 'Cannot reserve expired blood unit (expired %)', v_unit.expiration_date;
  END IF;

  IF v_unit.quality_status <> 'passed' THEN
    RAISE EXCEPTION 'Cannot reserve blood unit with quality status %', v_unit.quality_status;
  END IF;

  IF v_unit.status IN ('expired', 'discarded', 'issued') THEN
    RAISE EXCEPTION 'Cannot reserve blood unit in status %', v_unit.status;
  END IF;

  IF v_unit.units_available < p_quantity THEN
    RAISE EXCEPTION 'Insufficient available units (available: %, requested: %)', v_unit.units_available, p_quantity;
  END IF;

  v_new_avail := v_unit.units_available - p_quantity;
  v_new_res := v_unit.units_reserved + p_quantity;
  v_new_status := CASE WHEN v_new_avail = 0 THEN 'reserved'::unit_status ELSE 'available'::unit_status END;

  UPDATE blood_units
  SET units_available = v_new_avail,
      units_reserved = v_new_res,
      status = v_new_status
  WHERE id = p_unit_id
  RETURNING * INTO v_unit;

  INSERT INTO inventory_transactions (
    blood_unit_id, organization_id, request_id, transaction_type,
    quantity, previous_available, new_available, previous_reserved, new_reserved,
    notes, performed_by
  ) VALUES (
    p_unit_id, p_organization_id, p_request_id, 'reserve',
    p_quantity, v_unit.units_available + p_quantity, v_new_avail,
    v_unit.units_reserved - p_quantity, v_new_res,
    p_notes, p_performed_by
  );

  RETURN v_unit;
END;
$$;

-- Atomic unit issuance inside database transaction
CREATE OR REPLACE FUNCTION issue_blood_unit(
  p_unit_id UUID,
  p_organization_id UUID,
  p_quantity INTEGER,
  p_from_reserved BOOLEAN,
  p_request_id UUID,
  p_performed_by UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS blood_units
LANGUAGE plpgsql
AS $$
DECLARE
  v_unit blood_units;
  v_prev_avail INTEGER;
  v_prev_res INTEGER;
  v_new_avail INTEGER;
  v_new_res INTEGER;
  v_new_issued INTEGER;
  v_new_status unit_status;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Issue quantity must be positive';
  END IF;

  SELECT * INTO v_unit
  FROM blood_units
  WHERE id = p_unit_id AND organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Blood unit not found for organization';
  END IF;

  IF v_unit.expiration_date <= CURRENT_DATE THEN
    RAISE EXCEPTION 'Cannot issue expired blood unit (expired %)', v_unit.expiration_date;
  END IF;

  IF v_unit.quality_status <> 'passed' THEN
    RAISE EXCEPTION 'Cannot issue blood unit with quality status %', v_unit.quality_status;
  END IF;

  IF v_unit.status IN ('expired', 'discarded') THEN
    RAISE EXCEPTION 'Cannot issue blood unit in status %', v_unit.status;
  END IF;

  v_prev_avail := v_unit.units_available;
  v_prev_res := v_unit.units_reserved;

  IF p_from_reserved THEN
    IF v_unit.units_reserved < p_quantity THEN
      RAISE EXCEPTION 'Insufficient reserved units (reserved: %, requested: %)', v_unit.units_reserved, p_quantity;
    END IF;
    v_new_avail := v_unit.units_available;
    v_new_res := v_unit.units_reserved - p_quantity;
  ELSE
    IF v_unit.units_available < p_quantity THEN
      RAISE EXCEPTION 'Insufficient available units (available: %, requested: %)', v_unit.units_available, p_quantity;
    END IF;
    v_new_avail := v_unit.units_available - p_quantity;
    v_new_res := v_unit.units_reserved;
  END IF;

  v_new_issued := v_unit.units_issued + p_quantity;
  v_new_status := CASE
    WHEN v_new_avail = 0 AND v_new_res = 0 THEN 'issued'::unit_status
    WHEN v_new_avail = 0 AND v_new_res > 0 THEN 'reserved'::unit_status
    ELSE 'available'::unit_status
  END;

  UPDATE blood_units
  SET units_available = v_new_avail,
      units_reserved = v_new_res,
      units_issued = v_new_issued,
      status = v_new_status
  WHERE id = p_unit_id
  RETURNING * INTO v_unit;

  INSERT INTO inventory_transactions (
    blood_unit_id, organization_id, request_id, transaction_type,
    quantity, previous_available, new_available, previous_reserved, new_reserved,
    notes, performed_by
  ) VALUES (
    p_unit_id, p_organization_id, p_request_id, 'issue',
    p_quantity, v_prev_avail, v_new_avail, v_prev_res, v_new_res,
    p_notes, p_performed_by
  );

  RETURN v_unit;
END;
$$;
