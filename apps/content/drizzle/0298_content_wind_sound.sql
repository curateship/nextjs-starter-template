-- Lower wind noise (lower-wind-noise.md). A file's cleaned copy of its sound
-- is now made for a recipe: the voice clean-up ("medium"), the wind ("w2"),
-- or both ("medium+w2"), so the strength column takes those too. The longest,
-- "strong+w3", is 9 characters, inside the column's 10, and its key inside
-- the id's 48.
ALTER TABLE "video_media_clean_sounds" DROP CONSTRAINT IF EXISTS "video_media_clean_sounds_strength_check";
ALTER TABLE "video_media_clean_sounds" ADD CONSTRAINT "video_media_clean_sounds_strength_check"
  CHECK ("strength" ~ '^((light|medium|strong)(\+w[123])?|w[123])$');
