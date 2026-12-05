/**
 * The rough 360p copy a video over 1GB plays from until its smooth copy is
 * ready (`workspace/docs/big-files.md`, "A rough copy first"). Every rough
 * copy is stored under a name carrying this mark, so the editor can tell a
 * clip playing one and swap it for the smooth copy the moment it is made.
 */
export const ROUGH_COPY_MARK = "/rough-"

export function isRoughCopyUrl(url: string | null | undefined): boolean {
  return Boolean(url && url.includes(ROUGH_COPY_MARK))
}
