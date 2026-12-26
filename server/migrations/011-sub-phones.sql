-- The mobile numbers Novaco enters for a subsidiary. The company sees them and cannot change them.
ALTER TABLE sub_codes ADD COLUMN ceo_mob TEXT;
ALTER TABLE sub_codes ADD COLUMN rd_mob TEXT;
