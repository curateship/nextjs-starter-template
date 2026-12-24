import { describe, expect, it } from "vitest"

import type { ProxyView } from "@/lib/api/browser/proxies"
import { checkName } from "@/lib/browser/proxy-quality"

import {
  badCarrying,
  bansByKindWords,
  checksBeforeBansWords,
  gradeCountWords,
  gradedProxiesLine,
  holdsJobs,
  oneNetworkWords,
  sellerLines,
  sellerLineWords,
  sharedByProjects,
  spareWords,
} from "./proxy-overview"

function proxy(patch: Partial<ProxyView>): ProxyView {
  return {
    id: "p1",
    label: "One",
    host: "gate.example.com",
    kind: "isp",
    country: "US",
    seller: "",
    grade: null,
    gradeReasons: [],
    badSince: null,
    releasedAt: null,
    usedBy: [],
    usedByPhones: [],
    accounts: [],
    bannedOn: {},
    monthlyCost: null,
    quality: null,
    lastTestResult: { ok: true, country: "US" },
    ...patch,
  } as unknown as ProxyView
}

const network = (org: string) => ({ network: { at: "", org, isp: org, asn: "", hostname: "", hosting: false, mobile: false, proxy: false, country: "US", city: "" } })

describe("Overview's proxy lines", () => {
  it("counts Bad and Watch and says nothing when all are Good", () => {
    expect(gradeCountWords([proxy({ grade: "bad" }), proxy({ grade: "bad" }), proxy({ grade: "watch" }), proxy({ grade: "good" })])).toBe("2 Bad, 1 Watch")
    expect(gradeCountWords([proxy({ grade: "good" }), proxy({})])).toBeNull()
  })

  it("says the grades as a sentence about proxies", () => {
    expect(gradedProxiesLine([proxy({ grade: "bad" }), proxy({ grade: "bad" })])).toBe("2 proxies graded Bad.")
    expect(gradedProxiesLine([proxy({ grade: "watch" })])).toBe("1 proxy graded Watch.")
    expect(gradedProxiesLine([proxy({ grade: "bad" }), proxy({ grade: "bad" }), proxy({ grade: "watch" })])).toBe(
      "2 proxies graded Bad, 1 graded Watch."
    )
    expect(gradedProxiesLine([proxy({ grade: "good" }), proxy({})])).toBeNull()
  })

  it("lists Good proxies nobody uses as spares, by country and kind", () => {
    const words = spareWords(
      [
        proxy({ id: "a", grade: "good" }),
        proxy({ id: "b", grade: "good" }),
        proxy({ id: "c", grade: "good", usedBy: [{ id: "f", name: "F" }] as never }),
        proxy({ id: "d", grade: "good" }),
        proxy({ id: "e", grade: "watch" }),
      ],
      new Set(["d"])
    )
    expect(words).toEqual(["2 spare US ISP"])
  })

  it("warns when more than half of four or more proxies sit on one network", () => {
    const four = ["Comcast", "Comcast", "Comcast", "Verizon"].map((org, index) => proxy({ id: String(index), quality: network(org) as never }))
    expect(oneNetworkWords(four)).toBe("3 of 4 proxies are on Comcast's network.")
    expect(oneNetworkWords(four.slice(0, 3))).toBeNull()
  })

  it("ranks sellers by their share of Bad proxies", () => {
    const lines = sellerLines([
      proxy({ seller: "Good Co", grade: "good", monthlyCost: 5 }),
      proxy({ seller: "Bad Co", grade: "bad", bannedOn: { reddit: 2 }, monthlyCost: 4 }),
      proxy({ seller: "Bad Co", grade: "good", monthlyCost: 4 }),
    ])
    expect(lines.map((line) => line.seller)).toEqual(["Bad Co", "Good Co"])
    expect(sellerLineWords(lines[0])).toBe("1 Bad out of 2 bought, 2 bans, $8.00 a month")
  })

  it("holds jobs on a Bad proxy until Release, and again when it turns Bad after Release", () => {
    const at = (time: string) => new Date(`2026-12-10T${time}:00Z`)
    expect(holdsJobs({ grade: "bad", badSince: at("10:00"), releasedAt: null })).toBe(true)
    expect(holdsJobs({ grade: "bad", badSince: at("10:00"), releasedAt: at("11:00") })).toBe(false)
    expect(holdsJobs({ grade: "bad", badSince: at("12:00"), releasedAt: at("11:00") })).toBe(true)
    expect(holdsJobs({ grade: "watch", badSince: null, releasedAt: null })).toBe(false)
  })

  it("finds Bad proxies carrying accounts and proxies two projects share", () => {
    const account = (projectId: string | null) => ({ id: projectId ?? "x", platform: "reddit", handle: "h", projectId })
    const list = [
      proxy({ id: "bad", grade: "bad", accounts: [account("p1")] as never }),
      proxy({ id: "idle", grade: "bad" }),
      proxy({ id: "shared", accounts: [account("p1"), account("p2"), account(null)] as never }),
    ]
    expect(badCarrying(list).map((item) => item.id)).toEqual(["bad"])
    expect(sharedByProjects(list).map((item) => [item.proxy.id, item.projectIds])).toEqual([["shared", ["p1", "p2"]]])
  })

  it("counts bans by the proxy kind kept on them, against accounts on each kind now", () => {
    const bans = [
      { counts: true, proxyAtBan: { kind: "residential", failedChecks: ["google"] } },
      { counts: true, proxyAtBan: { kind: "residential", failedChecks: ["google", "blacklist"] } },
      { counts: true, proxyAtBan: { kind: "isp", failedChecks: [] } },
      { counts: false, proxyAtBan: { kind: "isp", failedChecks: ["google"] } },
      { counts: true, proxyAtBan: null },
    ]
    const proxies = [proxy({ kind: "residential", accounts: [{}, {}, {}] as never }), proxy({ kind: "isp", accounts: [{}] as never })]
    expect(bansByKindWords(bans, proxies)).toEqual(["Residential: 2 bans out of 3 accounts now.", "ISP: 1 ban out of 1 account now."])
    expect(checksBeforeBansWords(bans, checkName)).toBe("2 of 3 bans were on proxies whose Google test line was failing.")
    expect(checksBeforeBansWords([], checkName)).toBeNull()
  })
})
