import { describe, expect, it } from "vitest"

import { lookUpNetwork, lookUpSpamLists, readJudge, readSiteAnswer } from "./proxy-checks"
import { failureWords } from "./proxy-probe"

describe("the spam lists", () => {
  const answering = (answers: Record<string, string[]>) => async (name: string) => {
    const zone = Object.keys(answers).find((each) => name.endsWith(each))
    if (zone) return answers[zone]
    throw Object.assign(new Error("not found"), { code: "ENOTFOUND" })
  }

  it("asks each list about the address backwards", async () => {
    const asked: string[] = []
    await lookUpSpamLists("203.0.113.5", async (name) => {
      asked.push(name)
      throw Object.assign(new Error("not found"), { code: "ENOTFOUND" })
    })
    expect(asked).toContain("5.113.0.203.zen.spamhaus.org")
  })

  it("counts a listing, but not Spamhaus's home-address list", async () => {
    expect((await lookUpSpamLists("203.0.113.5", answering({ "dnsbl.dronebl.org": ["127.0.0.3"] }))).listed).toEqual(["DroneBL"])
    expect((await lookUpSpamLists("203.0.113.5", answering({ "zen.spamhaus.org": ["127.0.0.10"] }))).listed).toEqual([])
  })

  it("does not count a list that refused to answer as asked", async () => {
    const reading = await lookUpSpamLists("203.0.113.5", answering({ "zen.spamhaus.org": ["127.255.255.254"] }))
    expect(reading).toMatchObject({ listed: [], checked: 2 })
  })
})

describe("the network lookup", () => {
  it("reads ip-api's answer into the network, its number and its kind", async () => {
    const fetchImpl = (async () =>
      Response.json({ status: "success", countryCode: "fr", city: "Roubaix", org: "OVH SAS", as: "AS16276 OVH SAS", reverse: "ns1.ovh.net", hosting: true, mobile: false, proxy: false })) as typeof fetch
    expect(await lookUpNetwork("203.0.113.5", fetchImpl)).toMatchObject({
      asn: "AS16276",
      org: "OVH SAS",
      hostname: "ns1.ovh.net",
      hosting: true,
      country: "FR",
    })
  })

  it("refuses anything that is not an address", async () => {
    expect(await lookUpNetwork("not-an-ip")).toMatchObject({ error: "The exit address is not an address." })
  })
})

describe("the proxy headers check", () => {
  it("finds the headers that give a proxy away on the judge's page", () => {
    const page = "REMOTE_ADDR = 203.0.113.5\nHTTP_VIA = 1.1 squid\nHTTP_X_FORWARDED_FOR = 10.0.0.2\nHTTP_USER_AGENT = x\n"
    expect(readJudge(page)).toEqual(["Via", "X-Forwarded-For"])
    expect(readJudge("REMOTE_ADDR = 203.0.113.5\n")).toEqual([])
  })
})

describe("a site's answer", () => {
  it("reads a block from the status, a captcha address or the page's words", () => {
    expect(readSiteAnswer({ status: 302, body: "", location: "https://www.google.com/sorry/index?continue=x" })).toEqual({ blocked: true, how: "sends it to a captcha" })
    expect(readSiteAnswer({ status: 200, body: "Our systems have detected unusual traffic from your computer network." })).toMatchObject({ blocked: true })
    expect(readSiteAnswer({ status: 999, body: "" })).toMatchObject({ blocked: true })
    expect(readSiteAnswer({ status: 200, body: "<html>home</html>" })).toEqual({ blocked: false })
  })
})

describe("a failed test's words", () => {
  it("says which kind of failure it was", () => {
    expect(failureWords({ status: 407 })).toBe("The proxy refused the username or password.")
    expect(failureWords({ status: 402 })).toContain("out of data")
    expect(failureWords({ status: 403, body: "Traffic limit exceeded" })).toContain("out of data")
    expect(failureWords({ error: "connect ECONNREFUSED 203.0.113.5:8080" })).toContain("nothing answers on that port")
    expect(failureWords({ error: "Socks5 Authentication failed" })).toBe("The proxy refused the username or password.")
    expect(failureWords({ error: "The proxy did not answer in time." })).toBe("The proxy did not answer within 12 seconds.")
  })
})
