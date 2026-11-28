-- Which networks a project comments on (workspace/docs/commenting.md).
-- Tyler, 28 Nov 2026, of the New project popover: "Add another section here
-- for commenting to check off and only have the block appear on project that
-- has it turned on". Only the projects with a network ticked here show in that
-- network's lists of the Commenting block on the Projects dashboard.
ALTER TABLE "promo_projects" ADD COLUMN IF NOT EXISTS "commenting_networks" jsonb NOT NULL DEFAULT '[]'::jsonb;

-- A project made before it comments on every commenting network it uses, as it
-- did, so nothing it found leaves the block.
UPDATE "promo_projects"
SET "commenting_networks" = COALESCE(
  (
    SELECT jsonb_agg(network)
    FROM jsonb_array_elements_text("networks") AS network
    WHERE network IN ('reddit', 'x', 'medium', 'linkedin')
  ),
  '[]'::jsonb
)
WHERE "commenting_networks" = '[]'::jsonb;
