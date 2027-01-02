// The app's own text faces, on every page (`workspace/docs/text-fonts.md`).
import "@/components/video-editor/text-fonts.css"
import type { AppOptions } from "@/lib/app-options"
import { describePromoNotice } from "@/lib/browser/notices"
import { MOVED_SETTINGS } from "@/lib/content-app/app-settings"
import { FLOW_NODE_DESCRIPTORS } from "@/lib/video/flow/node-kinds"

/**
 * What this app changes about the shell.
 *
 * Open `src/lib/app-options.ts` for the full list of what can go in here and
 * what each one does. Anything not offered there is a compile error, on
 * purpose: the shell always knows every way an app can deviate from it.
 *
 * This file belongs to the app, not the shell. **In custom-shell itself it
 * stays empty forever.** The moment the shell puts a value here, every app ever
 * copied from it conflicts on this file on every future merge — which is the
 * exact problem the file exists to avoid.
 *
 * The type is written as an annotation rather than `satisfies` so that an empty
 * object still reads as the full shape. Both catch a misspelled option.
 *
 * Content is Video, Promo and Viral in one app, so this file is the three
 * apps' answers put together (`workspace/docs/content-app.md`). The tabs that
 * set up a key between two of those apps are gone: inside one app there is
 * nothing to connect.
 */
export const appOptions: AppOptions = {
  media: {
    /**
     * Tyler, 31 Oct 2026: "Don't have upload limit. File can be as big as
     * 100gig or more", for Video. The bucket's own 5TB is the one wall.
     * `workspace/docs/big-files.md` says what that took.
     */
    videoMaxBytes: "bucket",
  },
  automations: {
    /**
     * Flow's nodes (workspace/docs/flow.md). Declared here only so the
     * shell's canvas, which Flow draws on, knows their names, icons and
     * ports. None has a palette entry, so none is offered on an automation,
     * and none has an executor: Flow runs them itself.
     */
    nodes: FLOW_NODE_DESCRIPTORS,
  },
  workspaces: {
    /**
     * Content is one site and always will be. It is a tool one person runs
     * against their own projects and social accounts, not something with
     * tenants.
     */
    whoMayHave: "off",
  },
  // A video shared from a phone opens the Save to Research page
  // (`workspace/docs/phone-save.md`).
  homeScreen: { shareTarget: { path: "/admin/share" } },
  header: {
    // The video editor names Projects at the top left, as a project's page does (`content-header-left.tsx`).
    leftContent: { component: () => import("@/components/content-app/content-header-left") },
  },
  notifications: {
    /**
     * A proxy that stopped working rings the bell once, and clicking the
     * notice opens that proxy in the Anti Detect dashboard's Proxies.
     */
    describe: describePromoNotice,
    /**
     * Where a reply, a removed comment, a suspended account, a failed comment
     * or a proxy renewal opens. Their ids are worked out from what they are
     * about, so the address is remembered on the server and asked for here,
     * once per page of notices. A failed read only loses the addresses; the
     * rows are already drawn from their words.
     */
    detailsFor: async (notices) => {
      const { promoNoticeKind, promoNoticeLook } = await import("@/lib/social/notices")
      const mine = notices.filter((notice) => promoNoticeKind(notice) !== null)
      if (!mine.length) return {}
      const { loadPromoNoticeLinks } = await import("@/lib/api/social/notices")
      const links = await loadPromoNoticeLinks(mine.map((notice) => notice.id)).catch(() => [])
      const looks = new Map(mine.map((notice) => [notice.id, promoNoticeLook(notice)]))
      return Object.fromEntries(
        links.map((link) => [link.id, { ...looks.get(link.id), href: link.href }])
      )
    },
  },
  settings: {
    // Content's own settings live in the left ⋮ of Projects and Anti Detect (`workspace/docs/where-settings-live.md`).
    // Each old address opens the one that holds it.
    moved: MOVED_SETTINGS,
  },
}
