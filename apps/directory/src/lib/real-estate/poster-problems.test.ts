import { describe, expect, it } from "vitest"

import { keepPickedFiles } from "@/lib/real-estate/picked-files"
import { postPhotoProblem } from "@/lib/real-estate/post-a-property"
import {
  agentFormProblems,
  firstAgentBox,
  firstOwnerBox,
  ownerFormProblems,
  readPosterDraft,
} from "@/lib/real-estate/poster-problems"
import { realEstateDraft, type RealEstateDraft } from "@/lib/real-estate/real-estate-draft"
import { emptyRealEstateDetails } from "@/lib/real-estate/real-estate-fields"

/** What stops a poster's form, box by box, and which box a refused Send goes to (task polish/18, Parts 4 and 22). */

const filled = (patch: Partial<RealEstateDraft> = {}): RealEstateDraft => ({
  ...realEstateDraft({ ...emptyRealEstateDetails(), enquiryEmail: "agent@harbour.test" }),
  title: "Brick house",
  price: "899000",
  address: "48 Sample Ave, Toronto",
  brokerageName: "Harbour Realty Inc., Brokerage",
  agentTitle: "broker",
  ...patch,
})
const agent = (draft: RealEstateDraft, building = false, consent = true, tried = true) =>
  agentFormProblems(draft, { building, consent, tried })
const owner = (draft: RealEstateDraft, patch = {}) =>
  ownerFormProblems(draft, { name: "Sam Owner", email: "sam@owner.test", owns: true, tried: true, ...patch })

describe("a poster's form", () => {
  it("can be sent when everything it needs is there", () => {
    expect(agent(filled())).toEqual({})
    expect(owner(filled())).toEqual({})
    expect(firstAgentBox({})).toBeNull()
  })

  it("goes to the first wrong box from the top, whatever kind of wrong each one is", () => {
    const empty = filled({ title: " ", price: "", address: "", brokerageName: "", agentTitle: null, enquiryEmail: "" })
    expect(firstAgentBox(agent(empty, false, false))).toBe("title")
    expect(firstAgentBox(agent({ ...empty, title: "Brick house" }, false, false))).toBe("price")
    // A video that cannot be read is under the address, so an empty address comes first.
    expect(firstAgentBox(agent(filled({ address: "", videoUrl: "https://vimeo.com/1" })))).toBe("address")
    // Lease is above the rooms on both forms.
    expect(firstAgentBox(agent(filled({ deal: "rent", lease: "soon", beds: "three" })))).toBe("lease")
    expect(firstAgentBox(agent(filled({ enquiryEmail: "nobody" })))).toBe("enquiry-email")
    expect(firstAgentBox(agent(filled(), false, false))).toBe("consent")
    expect(firstOwnerBox(owner(filled(), { name: "", owns: false }))).toBe("name")
    expect(firstOwnerBox(owner(filled(), { email: "sam" }))).toBe("email")
    expect(firstOwnerBox(owner(filled(), { owns: false }))).toBe("owns")
  })

  it("marks what is missing only once Send was clicked, and what can't be read straight away", () => {
    expect(agent(filled({ title: "", baths: "2.3" }), false, false, false)).toEqual({
      baths: "Bathrooms count in halves, like 2 or 2.5.",
    })
  })

  it("never sends a building to a box it does not show", () => {
    // Typed before the units were added. Its rent and rooms are its units' now.
    const building = filled({ deal: "rent", price: "lots", beds: "three", baths: "2.3", size: "big" })
    expect(agent(building, true)).toEqual({})
    expect(readPosterDraft(building, true)).toMatchObject({ problem: null, details: { priceCents: null, beds: null } })
    // What can be read is kept, and a box it does show still counts.
    expect(readPosterDraft(filled({ deal: "rent", beds: "2" }), true)).toMatchObject({ details: { beds: 2 } })
    expect(firstAgentBox(agent({ ...building, lease: "soon" }, true))).toBe("lease")
  })
})

describe("files picked together", () => {
  const photo = (name: string, size = 1000, type = "image/jpeg") => ({ name, size, type })
  const keep = (picked: ReturnType<typeof photo>[], room = 10) =>
    keepPickedFiles(picked, room, postPhotoProblem, "A property takes 10 photos.")

  it("keep the good ones and name each one left out", () => {
    const { kept, leftOut } = keep([photo("a.jpg"), photo("notes.txt", 10, "text/plain"), photo("big.jpg", 6_000_000), photo("b.jpg")])
    expect(kept.map((file) => file.name)).toEqual(["a.jpg", "b.jpg"])
    expect(leftOut).toBe("notes.txt has to be a JPG, PNG or WebP picture. big.jpg is bigger than 5 MB. Try a smaller one.")
    expect(keep([photo("a.jpg")])).toMatchObject({ leftOut: "" })
  })

  it("fill the room there is, and a bad one takes none of it", () => {
    const { kept, leftOut } = keep([photo("notes.txt", 10, "text/plain"), photo("a.jpg"), photo("b.jpg"), photo("c.jpg")], 2)
    expect(kept.map((file) => file.name)).toEqual(["a.jpg", "b.jpg"])
    expect(leftOut).toContain("A property takes 10 photos. c.jpg was left out.")
  })

  it("count the rest instead of naming twenty", () => {
    const many = Array.from({ length: 6 }, (_, index) => photo(`${index}.jpg`))
    expect(keep(many, 0)).toEqual({
      kept: [],
      leftOut: "A property takes 10 photos. 0.jpg, 1.jpg, 2.jpg and 3 more were left out.",
    })
    expect(keep(many.map((file) => ({ ...file, type: "text/plain" }))).leftOut).toMatch(/3 more could not be added either\.$/)
  })
})

describe("rental answers behind a wrong pick (task polish/38, Part 34)", () => {
  const typed = { lease: "soon", freeFrom: "2099-01-01", pets: true, furnished: false, applicationsOn: true }

  it("stay on the form, never stop a sale, and never go with one", () => {
    const sale = filled({ deal: "sale", ...typed })
    expect(agent(sale)).toEqual({})
    expect(owner(sale)).toEqual({})
    expect(readPosterDraft(sale, false).details).toMatchObject({ deal: "sale", leaseMonths: null, freeFrom: null, pets: null, furnished: null, applicationsOn: false })
    // Back on For rent, the bad lease is asked about again.
    expect(firstAgentBox(agent({ ...sale, deal: "rent" }))).toBe("lease")
  })
})
