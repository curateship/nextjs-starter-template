import type { ModuleKeywords } from "@/components/content-app/module-keywords-list"
import { AddKeywordForm as LinkedinAddKeywordForm } from "@/components/social/linkedin/linkedin-keywords"
import { AddKeywordForm as MediumAddKeywordForm } from "@/components/social/medium/medium-keywords"
import {
  changeLinkedinKeyword,
  getLinkedinErrorMessage,
  loadLinkedinModule,
  saveLinkedinKeyword,
  type LinkedinModuleView,
} from "@/lib/api/social/linkedin"
import { LINKEDIN_KEYWORD_KIND_WORDS, LINKEDIN_MARK_WORDS, type LinkedinKeywordMark } from "@/lib/social/linkedin/options"
import { AddKeywordForm as XAddKeywordForm } from "@/components/social/x/x-keywords"
import {
  changeMediumKeyword,
  getMediumErrorMessage,
  loadMediumModule,
  saveMediumKeyword,
  type MediumModuleView,
} from "@/lib/api/social/medium"
import { changeXKeyword, getXErrorMessage, loadXModule, saveXKeyword, type XModuleView } from "@/lib/api/social/x"
import { MEDIUM_KEYWORD_KIND_WORDS, MEDIUM_MARK_WORDS, type MediumKeywordMark } from "@/lib/social/medium/options"
import { keywordChipTimeText } from "@/lib/social/wording"
import { X_KEYWORD_KIND_WORDS, X_MARK_WORDS, type XKeywordMark } from "@/lib/social/x/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * How X's, Medium's and LinkedIn's Keywords rows read, word and change their keywords
 * (`module-keywords-list.tsx`), each through its own endpoints, as its
 * keywords dropdown does.
 */

const MARK_CHOICES = (words: { you: string; rival: string }) => [
  { value: "", label: "Ordinary search words" },
  { value: "you", label: words.you },
  { value: "rival", label: words.rival },
]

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
    found: `${keyword.waiting} to look at`,
    lastSearch: keyword.lastError ? "search failed" : keywordChipTimeText(keyword),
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
  addForm: (projects, projectId, added, close) => (
    <XAddKeywordForm
      projects={projects}
      onAdd={async ({ projectId: picked, ...input }) => {
        const into = projectId ?? picked
        if (!into) return
        try {
          const saved = await saveXKeyword({ projectId: into, ...input })
          if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
          await added(saved.id)
        } catch (error) {
          showErrorToast(getXErrorMessage(error))
        }
      }}
      onCancel={close}
    />
  ),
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
    found: `${keyword.waiting} to look at`,
    lastSearch: keyword.lastError ? "search failed" : keywordChipTimeText(keyword),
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
  addForm: (projects, projectId, added, close) => (
    <MediumAddKeywordForm
      projects={projects}
      onAdd={async ({ projectId: picked, ...input }) => {
        const into = projectId ?? picked
        if (!into) return
        try {
          const saved = await saveMediumKeyword({ projectId: into, ...input })
          if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
          await added(saved.id)
        } catch (error) {
          showErrorToast(getMediumErrorMessage(error))
        }
      }}
      onCancel={close}
    />
  ),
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
      found: `${keyword.waiting} to look at`,
      lastSearch: keyword.lastError ? "search failed" : keywordChipTimeText(keyword),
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
  addForm: (projects, projectId, added, close) => (
    <LinkedinAddKeywordForm
      projects={projects}
      onAdd={async ({ projectId: picked, ...input }) => {
        const into = projectId ?? picked
        if (!into) return
        try {
          const saved = await saveLinkedinKeyword({ projectId: into, ...input })
          if (saved.searchRefused) showErrorToast(`Saved, but not searched yet. ${saved.searchRefused}`)
          await added(saved.id)
        } catch (error) {
          showErrorToast(getLinkedinErrorMessage(error))
        }
      }}
      onCancel={close}
    />
  ),
}
