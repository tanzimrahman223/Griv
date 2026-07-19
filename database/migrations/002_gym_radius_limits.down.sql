BEGIN;
ALTER TABLE gyms DROP CONSTRAINT IF EXISTS gyms_verification_radius_meters_check;
ALTER TABLE gyms ADD CONSTRAINT gyms_verification_radius_meters_check
  CHECK (verification_radius_meters BETWEEN 25 AND 1000);
COMMIT;
