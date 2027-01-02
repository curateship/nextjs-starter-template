-- Members and owners have a dashboard under the site's own top bar (task
-- directory/52, Stage 1).
--
-- 1. `/home` sends a member to it. A member home page an admin already picked
--    stays as picked.
UPDATE "settings"
SET "settings" = "settings" || '{"memberHomeRoute": "/my"}'::jsonb
WHERE "key" = 'default'
  AND COALESCE(TRIM("settings"->>'memberHomeRoute'), '') = '';

-- 2. The starting words of the "claim approved" email named My listings, which
--    is the business dashboard now. Words an admin typed are left alone.
UPDATE "directory_settings"
SET "claim_approved_message" = 'You look after this listing. Open your dashboard to suggest a change.'
WHERE "claim_approved_message" = 'You look after this listing. Open My listings to suggest a change.';
