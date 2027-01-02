import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { z } from "zod"

import {
  appAutomationNodes,
  appEmailBlockKind,
  appEmailBlockKinds,
  appCanvasHeaderStatus,
  appCanvasPanel,
  appHeaderLeftContentForRole,
  appHeaderRightActions,
  appHeaderRightActionsForRole,
  appHomeScreen,
  appNoticeCategories,
  appNoticeDescription,
  appNotificationDetails,
  appQuickSettingsForRole,
  appShowsRunButton,
  appOffersMemberTest,
  appPaletteGroups,
  appFooterSection,
  appPricingSection,
  appPublicTheme,
  appSettingsTabs,
  catchAllOverride,
  landingPageOverride,
  mayHaveWorkspace,
  movedAppSettingsTab,
  signInFrameLoader,
  whoMayHaveWorkspaces,
  capitalise,
  workspaceWord,
  type AppEmailBlockKind,
} from "@/lib/app-options"
import { createDefaultPublicTheme } from "@/lib/public-theme"
import { workspaceAddress } from "@/lib/workspaces/addresses"
import { defineNode } from "@/lib/automations/node-descriptor"

/**
 * App options are how an app built from this shell changes the shell's
 * behaviour without editing a shell file. Two things have to stay true for that
 * to keep working, and they are what this file checks.
 *
 * The first is that an option nobody set means exactly what the shell did
 * before it existed. Every option is added to the shell first, defaulting to
 * today's behaviour, and only then used by an app — so if a default ever drifts,
 * every app that never asked for the change gets it anyway, silently, on their
 * next merge.
 *
 * The second is that the app's options file stays on the right side of the
 * server/browser line. It is the one file an app is expected to edit, so it is
 * also the easiest place to drag the database into a page or to open a door
 * nobody is guarding.
 *
 * Note the default is checked by passing an empty object rather than by reading
 * this app's own answers. An app that has set an option would otherwise fail its
 * own shell's test, and the test would only be asserting what that app already
 * says.
 */

/** The least a node can be and still be one — stands in for an app's own step. */
function testNode(kind: string) {
  return defineNode({
    kind,
    palette: { key: kind, group: "Actions", description: "A test step" },
    createSettings: () => ({}),
    settingsSchema: z.object({}),
    name: () => kind,
    description: () => "A test step",
    icon: () => null,
    outputPorts: [{ id: "then", label: "Then" }],
    hasInput: true,
    connectionError: () => null,
  })
}

describe("an option nobody set means what the shell always did", () => {
  it("keeps the shell's public look", () => {
    expect(appPublicTheme({})).toEqual(createDefaultPublicTheme())
  })

  it("adds no app-owned control to the signed-in header", () => {
    expect(appHeaderRightActions({})).toEqual([])
  })

  it("keeps the shell's own front page", () => {
    expect(landingPageOverride({})).toBeNull()
  })

  it("keeps the public frame around the signed-out pages", () => {
    expect(signInFrameLoader({})).toBeNull()
  })

  it("adds no email blocks of its own", () => {
    expect(appEmailBlockKinds({})).toEqual([])
    expect(appEmailBlockKind("events", {})).toBeNull()
  })

  it("adds no automation steps of its own", () => {
    expect(appAutomationNodes({})).toEqual([])
  })

  it("says no notice of its own leads anywhere", async () => {
    // The bell then falls back to what it always read off the notice itself,
    // which for an announcement is to open nothing and stay up.
    expect(
      await appNotificationDetails(
        [{ id: "n1", type: "announcement", message: null, detail: null }],
        {}
      )
    ).toEqual({})
  })

  it("keeps the app out of a phone's share menu", () => {
    expect(appHomeScreen({}).sharePath).toBeNull()
  })

  it("leaves the catch-all to the written pages", () => {
    // Null is what `$.tsx` checks for before it asks anything of the app, so
    // this is the difference between "written pages as always" and an app
    // getting first refusal on every address in the app.
    expect(catchAllOverride({})).toBeNull()
  })

  it("leaves the Pricing page to the plans alone", () => {
    expect(appPricingSection({})).toBeNull()
    expect(appFooterSection({})).toBeNull()
  })
})

describe("an app's answer wins", () => {
  it("names the app's share page, and never one on another host", () => {
    expect(appHomeScreen({ homeScreen: { shareTarget: { path: "/admin/share" } } }).sharePath).toBe("/admin/share")
    expect(appHomeScreen({ homeScreen: { shareTarget: { path: "//elsewhere.test/x" } } }).sharePath).toBeNull()
    expect(appHomeScreen({ homeScreen: { shareTarget: { path: "/\\elsewhere.test/x" } } }).sharePath).toBeNull()
  })

  it("uses the app's default public look", () => {
    const publicTheme = {
      brandColor: "#123456",
      colorScheme: "dark" as const,
      font: "serif" as const,
    }

    expect(appPublicTheme({ publicTheme })).toEqual({
      ...createDefaultPublicTheme(),
      ...publicTheme,
    })
  })

  it("hands over the signed-in header's app-owned controls for this role", () => {
    const adminsOnly = {
      id: "app-status",
      label: "App status",
      icon: () => null,
      roles: ["admin"],
      component: async () => ({ default: () => null }),
    }
    const everybody = {
      id: "goal",
      label: "Goal",
      icon: () => null,
      component: async () => ({ default: () => null }),
    }
    const rightActions = [adminsOnly, everybody]

    expect(appHeaderRightActions({ header: { rightActions } })).toEqual(
      rightActions
    )
    expect(
      appHeaderRightActionsForRole("admin", { header: { rightActions } })
    ).toEqual(rightActions)
    expect(
      appHeaderRightActionsForRole("member", { header: { rightActions } })
    ).toEqual([everybody])
  })

  it("refuses two header controls that share an id", () => {
    const twice = [
      {
        id: "goal",
        label: "Goal",
        icon: () => null,
        component: async () => ({ default: () => null }),
      },
      {
        id: "goal",
        label: "Goal again",
        icon: () => null,
        component: async () => ({ default: () => null }),
      },
    ]

    expect(() =>
      appHeaderRightActionsForRole("admin", { header: { rightActions: twice } })
    ).toThrow(/goal/)
  })

  it("hands over the app's settings-menu rows for this role only", () => {
    const mine = {
      id: "hide-pnl",
      component: async () => ({ default: () => null }),
    }
    const admins = {
      id: "engine",
      roles: ["admin"],
      component: async () => ({ default: () => null }),
    }
    const quickSettings = [mine, admins]

    expect(
      appQuickSettingsForRole("admin", { header: { quickSettings } })
    ).toEqual([mine, admins])
    expect(
      appQuickSettingsForRole("member", { header: { quickSettings } })
    ).toEqual([mine])
  })

  it("refuses two quick settings that share an id", () => {
    const twice = [
      { id: "hide-pnl", component: async () => ({ default: () => null }) },
      { id: "hide-pnl", component: async () => ({ default: () => null }) },
    ]

    expect(() =>
      appQuickSettingsForRole("admin", { header: { quickSettings: twice } })
    ).toThrow(/hide-pnl/)
  })

  it("draws a notice the way the app that wrote it says to", async () => {
    const asked: string[] = []
    const details = await appNotificationDetails(
      [
        { id: "n1", type: "announcement", message: "Up", detail: null },
        { id: "n2", type: "feedback_vote", message: null, detail: null },
      ],
      {
        notifications: {
          detailsFor: async (notices) => {
            for (const one of notices) asked.push(one.id)
            return {
              n1: {
                href: "/admin/hyper-liquid?market=x",
                categoryId: "trades",
                title: "Entered $49.91 of CHIP",
                meta: ["@ 0.04932", "Main wallet", "filled"],
              },
            }
          },
        },
      }
    )
    expect(details).toEqual({
      n1: {
        href: "/admin/hyper-liquid?market=x",
        categoryId: "trades",
        title: "Entered $49.91 of CHIP",
        meta: ["@ 0.04932", "Main wallet", "filled"],
      },
    })
    // Which notices reach the app is the app's own business; the shell hands
    // over everything on screen and lets the app say which ones it knows.
    expect(asked).toEqual(["n1", "n2"])
  })

  it("does not ask the app about an empty tray", async () => {
    let asked = 0
    await appNotificationDetails([], {
      notifications: {
        detailsFor: async () => {
          asked += 1
          return {}
        },
      },
    })
    expect(asked).toBe(0)
  })

  it("draws a notice from its own words, with no server in the way", () => {
    // The look is worked out on the spot. Putting it behind a request instead
    // drew the plain sentence and redrew it 378ms later, which read as the old
    // design flashing past.
    const notice = {
      id: "n1",
      type: "app_activity",
      message: "Entered a trade: $431 of XBT at $86,194 (Ku1)",
      detail: "The order filled on the exchange.",
    }
    expect(
      appNoticeDescription(notice, {
        notifications: {
          describe: (one) =>
            one.type === "app_activity"
              ? { title: one.message ?? "", categoryId: "trades" }
              : null,
        },
      })
    ).toEqual({
      title: "Entered a trade: $431 of XBT at $86,194 (Ku1)",
      categoryId: "trades",
    })
    // An app that has not said anything leaves the shell's own look alone.
    expect(appNoticeDescription(notice, {})).toBeNull()
  })

  it("gives the tray no extra tabs until an app names some", () => {
    expect(appNoticeCategories({})).toEqual([])
    expect(
      appNoticeCategories({
        notifications: { categories: [{ id: "trades", label: "Trades" }] },
      })
    ).toEqual([{ id: "trades", label: "Trades" }])
  })

  it("hands over the front page", () => {
    const page = { Component: () => null }
    expect(landingPageOverride({ landing: { page } })).toBe(page)
  })

  it("hands over the app's own automation steps", () => {
    const nodes = [testNode("sendSms")]
    expect(appAutomationNodes({ automations: { nodes } })).toBe(nodes)
  })

  it("hands over the catch-all", () => {
    const catchAll = {
      loader: async () => null,
      Component: () => null,
    }
    expect(catchAllOverride({ pages: { catchAll } })).toBe(catchAll)
  })
})

describe("the app's options file stays on its own side of the line", () => {
  const source = () =>
    readFileSync(join(process.cwd(), "src/app/options.ts"), "utf8")

  it("keeps the database out of the browser", () => {
    // This file is imported by client code, so anything it pulls in ships to
    // the browser. Nothing under @/server may be reached from here.
    const serverImports = [...source().matchAll(/from "@\/server\/[^"]*"/g)]

    expect(serverImports.map((match) => match[0])).toEqual([])
  })

  it("leaves new doors to src/lib/api, where guards.test can see them", () => {
    // An endpoint declared in src/app would be invisible to the guard scanner,
    // which only walks src/lib/api — an unguarded door nobody is told about.
    expect(source()).not.toContain("createServerFn")
  })

  it("keeps its server-side twin out of the browser", () => {
    // server-options.ts is the same app's answers on the other side of the
    // line, and everything it holds reaches the database. Importing it from
    // here would drag all of that into the browser bundle by the back door.
    expect(source()).not.toContain("@/app/server-options")
  })
})

describe("who may have a workspace", () => {
  const admin = { role: "admin" }
  const member = { role: "member" }

  it("means one site when the app has not said otherwise", () => {
    // Multi-site is the exception, so the exception is what an app types. An
    // app that says nothing gets one site and nobody may add a second — not
    // even an admin, which is the half that stops a deployment collecting a
    // row per person.
    expect(whoMayHaveWorkspaces({})).toBe("off")
    expect(mayHaveWorkspace(admin, {})).toBe(false)
    expect(mayHaveWorkspace(member, {})).toBe(false)
  })

  it("gives admins sites when an app asks for that, and members none", () => {
    const admins = { workspaces: { whoMayHave: "admins" as const } }

    expect(whoMayHaveWorkspaces(admins)).toBe("admins")
    expect(mayHaveWorkspace(admin, admins)).toBe(true)
    expect(mayHaveWorkspace(member, admins)).toBe(false)
  })

  it("closes the door on everybody when an app is one site", () => {
    const off = { workspaces: { whoMayHave: "off" as const } }

    expect(mayHaveWorkspace(admin, off)).toBe(false)
    expect(mayHaveWorkspace(member, off)).toBe(false)
  })

  it("opens it to members only when an app asks for that", () => {
    const everyone = { workspaces: { whoMayHave: "everyone" as const } }

    expect(mayHaveWorkspace(member, everyone)).toBe(true)
    expect(mayHaveWorkspace(admin, everyone)).toBe(true)
  })

  it("refuses somebody who is not signed in at all", () => {
    expect(mayHaveWorkspace(null, { workspaces: { whoMayHave: "everyone" } })).toBe(
      false
    )
  })
})

describe("what an app calls a workspace", () => {
  it("says workspace when the app has not renamed it", () => {
    expect(workspaceWord({})).toEqual({ one: "workspace", many: "workspaces" })
  })

  it("uses the app's own word where somebody can see it", () => {
    const word = workspaceWord({
      workspaces: { word: { one: "site", many: "sites" } },
    })

    expect(word.one).toBe("site")
    // Written lower case and raised where a heading needs it, so an app never
    // has to write the same word twice in two shapes.
    expect(capitalise(word.many)).toBe("Sites")
  })

  it("leaves the address stand-in saying workspace until an app hands its own word in", () => {
    expect(workspaceAddress("", "example.com")).toBe(
      "your-workspace.example.com"
    )
    expect(workspaceAddress("", "example.com", "your-site")).toBe(
      "your-site.example.com"
    )
    // A typed address always wins over the stand-in.
    expect(workspaceAddress("alpha", "example.com", "your-site")).toBe(
      "alpha.example.com"
    )
  })
})

describe("the app's own palette headings", () => {
  it("are none unless an app asks for them", () => {
    expect(appPaletteGroups({})).toEqual([])
  })

  it("hands back what the app asked for", () => {
    const paletteGroups = ["Trading"]
    expect(appPaletteGroups({ automations: { paletteGroups } })).toBe(
      paletteGroups
    )
  })
})

describe("the app's own Settings tabs", () => {
  const panel = async () => ({ default: () => null })

  it("are none unless an app asks for them", () => {
    expect(appSettingsTabs({})).toEqual([])
  })

  it("refuses a tab named after one of the shell's own", () => {
    expect(() =>
      appSettingsTabs({ settings: { tabs: [{ id: "general", label: "G", panel }] } }, [
        "general",
      ])
    ).toThrow(/shell's own Settings tabs/)
  })

  it("refuses two tabs with the same id", () => {
    expect(() =>
      appSettingsTabs({
        settings: {
          tabs: [
            { id: "engine", label: "Engine", panel },
            { id: "engine", label: "Again", panel },
          ],
        },
      })
    ).toThrow(/both call themselves/)
  })

  it("sends a row that left Settings to its new place, and refuses one that is still there", () => {
    const moved = { engine: { to: "/admin/trade", search: { setting: "engine" } } }
    expect(movedAppSettingsTab("engine", { settings: { moved } })).toBe(moved.engine)
    expect(movedAppSettingsTab("toString", { settings: { moved } })).toBeNull()
    expect(movedAppSettingsTab("engine", {})).toBeNull()
    expect(() => appSettingsTabs({ settings: { moved, tabs: [{ id: "engine", label: "Engine", panel }] } })).toThrow(/still there/)
    expect(() => appSettingsTabs({ settings: { moved } }, ["engine"])).toThrow(/still there/)
  })

  it("lets an app take over a public settings row", () => {
    const tabs = [{ id: "public-styling", label: "Look", panel }]
    expect(
      appSettingsTabs({ settings: { tabs } }, ["general", "public-styling"])
    ).toBe(tabs)
  })

  it("lets an app take over the member navigation row", () => {
    const tabs = [{ id: "member-navigation", label: "Screens", panel }]
    expect(
      appSettingsTabs({ settings: { tabs } }, ["general", "member-navigation"])
    ).toBe(tabs)
  })

  it("still refuses two member navigation tabs", () => {
    expect(() =>
      appSettingsTabs(
        {
          settings: {
            tabs: [
              { id: "member-navigation", label: "Screens", panel },
              { id: "member-navigation", label: "Again", panel },
            ],
          },
        },
        ["member-navigation"]
      )
    ).toThrow(/both call themselves/)
  })

  it("hands back what the app asked for", () => {
    const tabs = [{ id: "engine", label: "Engine", panel }]
    expect(appSettingsTabs({ settings: { tabs } })).toBe(tabs)
  })
})


describe("the app's own canvas panel", () => {
  it("is nothing unless an app asks for one", () => {
    expect(appCanvasPanel({})).toBeNull()
  })

  it("hands back what the app asked for", () => {
    const canvasPanel = {
      label: "Backtest",
      panel: async () => ({ default: () => null }),
    }
    expect(appCanvasPanel({ automations: { canvasPanel } })).toBe(canvasPanel)
  })
})

describe("the app's own status in the canvas header", () => {
  it("is nothing unless an app asks for one", () => {
    // The default has to be nothing, or every app copied from this shell would
    // grow a piece of header it never asked for.
    expect(appCanvasHeaderStatus({})).toBeNull()
  })

  it("hands back what the app asked for", () => {
    const canvasHeaderStatus = {
      status: async () => ({ default: () => null }),
    }
    expect(
      appCanvasHeaderStatus({ automations: { canvasHeaderStatus } })
    ).toBe(canvasHeaderStatus)
  })
})

describe("whether the shell's Run button is drawn", () => {
  it("is shown unless an app says otherwise", () => {
    // The default has to be shown, or every app copied from this shell would
    // lose its button.
    expect(appShowsRunButton({})).toBe(true)
  })

  it("is hidden when an app draws its own instead", () => {
    expect(appShowsRunButton({ automations: { runButton: "hidden" } })).toBe(
      false
    )
  })
})

describe("testing a flow with one member", () => {
  it("is offered on every flow unless an app says otherwise", () => {
    expect(appOffersMemberTest([], {})).toBe(true)
    expect(appOffersMemberTest(["sendEmail"], {})).toBe(true)
  })

  it("is kept off the flows the app names, and left on the rest", () => {
    const options = {
      automations: {
        memberTest: {
          appliesTo: (kinds: readonly string[]) => !kinds.includes("tradeDca"),
        },
      },
    }

    expect(appOffersMemberTest(["tradeWallet", "tradeDca"], options)).toBe(false)
    expect(appOffersMemberTest(["sendEmail"], options)).toBe(true)
  })
})

describe("a canvas panel that only suits some flows", () => {
  const canvasPanel = {
    label: "Backtest",
    appliesTo: (kinds: readonly string[]) => kinds.includes("tradeDca"),
    panel: async () => ({ default: () => null }),
  }

  it("is offered to a flow holding the step it is about", () => {
    const asked = appCanvasPanel({ automations: { canvasPanel } })
    expect(asked?.appliesTo?.(["tradeWallet", "tradeDca"])).toBe(true)
  })

  it("is not offered to a flow without it", () => {
    const asked = appCanvasPanel({ automations: { canvasPanel } })
    expect(asked?.appliesTo?.(["sendEmail"])).toBe(false)
  })
})

describe("header left content", () => {
  it("keeps sidebar navigation when unset or the role is excluded", () => {
    expect(appHeaderLeftContentForRole("member", {})).toBeNull()
    const content = {
      roles: ["member"],
      component: async () => ({ default: () => null }),
    }
    const options = { header: { leftContent: content } }
    expect(appHeaderLeftContentForRole("admin", options)).toBeNull()
    expect(appHeaderLeftContentForRole("member", options)).toBe(content)
  })
})

describe("the app's email blocks", () => {
  const kind = (key: string): AppEmailBlockKind => ({
    key,
    label: key,
    panel: async () => ({ default: () => null }),
    component: async () => ({ default: () => null }),
  })
  const withKinds = (...keys: string[]) => ({ email: { blockKinds: keys.map(kind) } })

  it("are found by their key", () => {
    expect(appEmailBlockKind("events", withKinds("events", "jobs"))?.label).toBe("events")
  })

  it("are refused out loud when two share a key or a key can't be stored", () => {
    expect(() => appEmailBlockKinds(withKinds("events", "events"))).toThrow("Two email block kinds")
    expect(() => appEmailBlockKinds(withKinds("My Events"))).toThrow("is not an email block key")
  })
})
