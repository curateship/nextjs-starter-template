-- A renamed category forwards from its old address (task polish/38, Part 6).
--
-- Comes after 0176_cms_real_estate.sql, which last wrote this check; on live
-- they go in that order.
ALTER TABLE "old_addresses" DROP CONSTRAINT IF EXISTS "old_addresses_kind_check";
ALTER TABLE "old_addresses" ADD CONSTRAINT "old_addresses_kind_check"
  CHECK ("kind" IN ('listing', 'event', 'post', 'promotion', 'guide', 'job', 'property', 'category'));
