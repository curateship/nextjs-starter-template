import type { ModuleKeywords } from "@/components/content-app/module-keywords-list"
import {
  changeLinkedinKeyword,
  getLinkedinErrorMessage,
  loadLinkedinModule,
  saveLinkedinKeyword,
  type LinkedinModuleView,
} from "@/lib/api/social/linkedin"
import {
  LINKEDIN_KEYWORD_KIND_WORDS,
  LINKEDIN_KEYWORD_KINDS,
  LINKEDIN_MARK_WORDS,
  LINKEDIN_SEARCH_EVERY_HOURS,
  LINKEDIN_WATCH_EVERY_MINUTES,
  type LinkedinKeywordKind,
  type LinkedinKeywordMark,
} from "@/lib/social/linkedin/options"
import {
  changeMediumKeyword,
  getMediumErrorMessage,
  loadMediumModule,
  saveMediumKeyword,
  type MediumModuleView,
} from "@/lib/api/social/medium"
import { changeXKeyword, getXErrorMessage, loadXModule, saveXKeyword, type XModuleView } from "@/lib/api/social/x"
import { MEDIUM_KEYWORD_KIND_WORDS, MEDIUM_KEYWORD_KINDS, MEDIUM_MARK_WORDS, type MediumKeywordKind, type MediumKeywordMark } from "@/lib/social/medium/options"
import { X_KEYWORD_KIND_WORDS, X_KEYWORD_KINDS, X_MARK_WORDS, type XKeywordKind, type XKeywordMark } from "@/lib/social/x/options"

/**
 * How X's, Medium's and LinkedIn's Keywords rows read, word and change their keywords
 * (`module-keywords-list.tsx`), each through its own endpoints.
 */

const MARK_CHOICES = (words: { you: string; rival: string }) => [
  { value: "", label: "Ordinary search words" },
  { value: "you", label: words.you },
  { value: "rival", label: words.rival },
]

/** What is said before one is removed (Polish/22 Part 31). The server keeps what another keyword also found. */
const ONLY_ITS_OWN = (what: string) => `The ${what} only it found go too. The ones another keyword also found stay, and so do your answers.`

/** What each kind's box asks for, and an example of it. */
const X_HINTS: Record<XKeywordKind, { hint: string; placeholder: string }> = {
  search: { hint: "Words someone would type into X's search. A search account reads X's Latest tab for them.", placeholder: "best tool for small teams" },
  hashtag: { hint: "A hashtag. A search account reads its newest posts on X's Latest tab.", placeholder: "#buildinpublic" },
  account: {
    hint: "An X account's address or @name. Its new posts are read every 15 minutes in waking hours, and go to the top of To look at.",
    placeholder: "@levelsio",
  },
}
const MEDIUM_HINTS: Record<MediumKeywordKind, { hint: string; placeholder: string }> = {
  tag: { hint: "A Medium tag. Its ten newest stories are read off Medium's public feed.", placeholder: "project management" },
  search: { hint: "Words a reader would type into Medium's search. Read in the reader browser.", placeholder: "best tool for small teams" },
  publication: { hint: "A publication's address on Medium. Its newest stories are listed with no search words.", placeholder: "medium.com/better-programming" },
  writer: { hint: "A writer's address or @name on Medium. Their newest stories are listed.", placeholder: "@sam" },
}
const LINKEDIN_HINTS: Record<LinkedinKeywordKind, { hint: string; placeholder: string }> = {
  search: {
    hint: `Words someone would write in a LinkedIn post. A search account reads LinkedIn's newest posts for them every ${LINKEDIN_SEARCH_EVERY_HOURS} hours.`,
    placeholder: "hiring my first salesperson",
  },
  hashtag: { hint: "A hashtag. A search account reads its newest posts.", placeholder: "#saas" },
  person: {
    hint: `A person's LinkedIn address. Their new posts are read every ${LINKEDIN_WATCH_EVERY_MINUTES} minutes on weekdays, and go to the top of To look at.`,
    placeholder: "linkedin.com/in/jane-doe",
  },
  company: {
    hint: `A company page's LinkedIn address. Its new posts are read every ${LINKEDIN_WATCH_EVERY_MINUTES} minutes on weekdays, and go to the top of To look at.`,
    placeholder: "linkedin.com/company/acme",
  },
}

export const X_KEYWORDS: ModuleKeywords<XModuleView["keywords"][number]> = {
  network: "x",
  name: "X",
  read: async (projectId) => {
    const view = await loadXModule(projectId)
    return { keywords: view.keywords, programRunning: view.jobs.programRunning }
  },
  row: (keyword) => ({
    id: keyword.id,
    title: keyword.label,
    kind: X_KEYWORD_KIND_WORDS[keyword.kind],
    where: null,
    toLook: keyword.waiting,
    found: `${keyword.waiting} to look at`,
    goes: ONLY_ITS_OWN("posts"),
    lastRunAt: keyword.lastRunAt,
    enabled: keyword.enabled,
    running: keyword.searching,
    failed: keyword.lastError || null,
    runWords: keyword.kind === "account" ? "Read again" : "Search again",
    mark: keyword.kind === "search" ? { value: keyword.mark, choices: MARK_CHOICES(X_MARK_WORDS) } : null,
    bell: keyword.kind === "account" ? keyword.notify : null,
  }),
  change: {
    run: (id) => changeXKeyword({ change: "search", keywordId: id }),
    switch: (id, enabled) => changeXKeyword({ change: "enabled", keywordId: id, enabled }),
    mark: (id, mark) => changeXKeyword({ change: "mark", keywordId: id, mark: mark as XKeywordMark }),
    bell: (id, notify) => changeXKeyword({ change: "notify", keywordId: id, notify }),
    remove: (id) => changeXKeyword({ change: "delete", keywordId: id }),
  },
  message: getXErrorMessage,
  form: {
    kinds: X_KEYWORD_KINDS.map((kind) => ({ value: kind, label: X_KEYWORD_KIND_WORDS[kind], ...X_HINTS[kind] })),
    marks: MARK_CHOICES(X_MARK_WORDS),
    markHint: "Posts found by your product's own name, or a rival's, carry a chip and go first.",
  },
  save: async ({ projectId, kind, value, mark }) => {
    const saved = await saveXKeyword({ projectId, kind: kind as XKeywordKind, value, ...(mark ? { mark: mark as XKeywordMark } : {}) })
    return { id: saved.id, refused: saved.searchRefused || null }
  },
}

export const MEDIUM_KEYWORDS: ModuleKeywords<MediumModuleView["keywords"][number]> = {
  network: "medium",
  name: "Medium",
  read: async (projectId) => {
    const view = await loadMediumModule(projectId)
    return { keywords: view.keywords, programRunning: view.jobs.programRunning }
  },
  row: (keyword) => ({
    id: keyword.id,
    title: keyword.label,
    kind: MEDIUM_KEYWORD_KIND_WORDS[keyword.kind],
    where: null,
    toLook: keyword.waiting,
    found: `${keyword.waiting} to look at`,
    goes: ONLY_ITS_OWN("stories"),
    lastRunAt: keyword.lastRunAt,
    enabled: keyword.enabled,
    running: keyword.searching,
    failed: keyword.lastError || null,
    runWords: "Search again",
    mark: keyword.kind === "search" ? { value: keyword.mark, choices: MARK_CHOICES(MEDIUM_MARK_WORDS) } : null,
    bell: null,
  }),
  change: {
    run: (id) => changeMediumKeyword({ change: "search", keywordId: id }),
    switch: (id, enabled) => changeMediumKeyword({ change: "enabled", keywordId: id, enabled }),
    mark: (id, mark) => changeMediumKeyword({ change: "mark", keywordId: id, mark: mark as MediumKeywordMark }),
    bell: async () => undefined,
    remove: (id) => changeMediumKeyword({ change: "delete", keywordId: id }),
  },
  message: getMediumErrorMessage,
  form: {
    kinds: MEDIUM_KEYWORD_KINDS.map((kind) => ({ value: kind, label: MEDIUM_KEYWORD_KIND_WORDS[kind], ...MEDIUM_HINTS[kind] })),
    marks: MARK_CHOICES(MEDIUM_MARK_WORDS),
    markHint: "Stories found by your product's own name, or a rival's, carry a chip and go first.",
  },
  save: async ({ projectId, kind, value, mark }) => {
    const saved = await saveMediumKeyword({ projectId, kind: kind as MediumKeywordKind, value, ...(mark ? { mark: mark as MediumKeywordMark } : {}) })
    return { id: saved.id, refused: saved.searchRefused || null }
  },
}

export const LINKEDIN_KEYWORDS: ModuleKeywords<LinkedinModuleView["keywords"][number]> = {
  network: "linkedin",
  name: "LinkedIn",
  read: async (projectId) => {
    const view = await loadLinkedinModule(projectId)
    return { keywords: view.keywords, programRunning: view.jobs.programRunning }
  },
  row: (keyword) => {
    const watched = keyword.kind === "person" || keyword.kind === "company"
    return {
      id: keyword.id,
      title: keyword.label,
      kind: LINKEDIN_KEYWORD_KIND_WORDS[keyword.kind],
      where: null,
      toLook: keyword.waiting,
    found: `${keyword.waiting} to look at`,
    goes: ONLY_ITS_OWN("posts"),
      lastRunAt: keyword.lastRunAt,
      enabled: keyword.enabled,
      running: keyword.searching,
      failed: keyword.lastError || null,
      runWords: watched ? "Read again" : "Search again",
      mark: keyword.kind === "search" ? { value: keyword.mark, choices: MARK_CHOICES(LINKEDIN_MARK_WORDS) } : null,
      bell: watched ? keyword.notify : null,
    }
  },
  change: {
    run: (id) => changeLinkedinKeyword({ change: "search", keywordId: id }),
    switch: (id, enabled) => changeLinkedinKeyword({ change: "enabled", keywordId: id, enabled }),
    mark: (id, mark) => changeLinkedinKeyword({ change: "mark", keywordId: id, mark: mark as LinkedinKeywordMark }),
    bell: (id, notify) => changeLinkedinKeyword({ change: "notify", keywordId: id, notify }),
    remove: (id) => changeLinkedinKeyword({ change: "delete", keywordId: id }),
  },
  message: getLinkedinErrorMessage,
  form: {
    kinds: LINKEDIN_KEYWORD_KINDS.map((kind) => ({ value: kind, label: LINKEDIN_KEYWORD_KIND_WORDS[kind], ...LINKEDIN_HINTS[kind] })),
    marks: MARK_CHOICES(LINKEDIN_MARK_WORDS),
    markHint: "Posts found by your product's own name, or a rival's, carry a chip and go first.",
  },
  save: async ({ projectId, kind, value, mark }) => {
    const saved = await saveLinkedinKeyword({ projectId, kind: kind as LinkedinKeywordKind, value, ...(mark ? { mark: mark as LinkedinKeywordMark } : {}) })
    return { id: saved.id, refused: saved.searchRefused || null }
  },
}
