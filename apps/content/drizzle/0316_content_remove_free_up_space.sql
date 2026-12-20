-- Free up space is removed (workspace/docs/free-up-space.md). Tyler, 19 Dec
-- 2026: "yes, remove free up space and add Archived to mass select".
--
-- A press still preparing or waiting its day has deleted nothing, so it ends
-- as undone. One part way through deleting ends as stopped: what went stays
-- gone, and what it had not reached stays. Left running, either would refuse
-- Archived on its video for ever, as one press runs per video.
--
-- The table stays: Archived keeps its own presses there (0315), and the rows
-- already done are the record of what was freed.
UPDATE "video_space_frees"
SET "status" = CASE WHEN "status" = 'deleting' THEN 'failed' ELSE 'undone' END,
    "lease_token" = NULL,
    "lease_expires_at" = NULL,
    "finished_at" = now(),
    "updated_at" = now()
WHERE "kind" = 'free' AND "status" IN ('preparing', 'waiting', 'deleting');
