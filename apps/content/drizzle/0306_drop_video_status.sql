-- A video's and a carousel's status is worked out from their exports and
-- their Archive copies' posts (workspace/docs/content-status.md), so the
-- Draft, Ready or Posted set by hand from the Videos list's menu goes.
-- Tyler, 9 Dec 2026: "one unified status in the video editor and the content
-- dashboard", and the hand-set tag removed.
alter table "video_project_videos" drop constraint if exists "video_project_videos_status_check";
alter table "video_project_videos" drop column if exists "status";
alter table "video_carousels" drop constraint if exists "video_carousels_status_check";
alter table "video_carousels" drop column if exists "status";
