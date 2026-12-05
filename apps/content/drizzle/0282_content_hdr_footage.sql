-- HDR phone footage (workspace/docs/hdr-footage.md;
-- workspace/tasks/Features/01-content-features.md, Part 11). `hdr` is what
-- the smooth copy's job read in the original: hlg, pq, dolby-vision-hlg,
-- dolby-vision-pq or dolby-vision; null is normal colour or not read yet.
-- `hdr_converted` says the copies were turned into normal colour.
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "hdr" varchar(20);
ALTER TABLE "video_media_proxies" ADD COLUMN IF NOT EXISTS "hdr_converted" boolean NOT NULL DEFAULT false;
