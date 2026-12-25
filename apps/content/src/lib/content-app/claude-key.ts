/**
 * The browser-safe half of Claude's key (`workspace/docs/claude-key.md`): the
 * sentences a refused save answers with, and what the Claude tab is told.
 */

/** What the Claude tab knows about a key. Never the key: only its hash is kept. */
export type ClaudeKeyStatus = {
  made_at: string
  last_used_at: string | null
}

/** Who History and "Last edited by" say made a save that came in with the key. */
export const CLAUDE_EDITOR_NAME = "Claude"

export const CLAUDE_DRAFT_OPEN_MESSAGE = "This video is open in the editor. Close it, then save again."
export const CLAUDE_DRAFT_UNREADABLE_MESSAGE =
  "This draft was saved in a form the editor can no longer read, so nothing was changed. Open it in the editor."
export const CLAUDE_DESCRIPTION_CHANGED_MESSAGE = "The description changed since you read it. Read it again."

export const claudeVersionMessage = (version: number) => `The draft moved on to version ${version}. Read it again.`
export const claudeNameChangedMessage = (name: string) => `The name is now "${name}". Read it again.`
export const claudeFileNotYoursMessage = (clip: string) => `The file on "${clip}" is not in this library, so nothing was saved.`
