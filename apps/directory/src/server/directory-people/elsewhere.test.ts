import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { POST_PERSON_NODE, type PostDocument } from "@/lib/posts/post-blocks"
import { setPageVisibility } from "@/server/content/pages"
import {
  eventPeopleForEdit,
  eventsOfPerson,
  peopleCardsOnEvents,
  peopleOnEvents,
} from "@/server/directory-people/event-people"
import { deletePeople } from "@/server/directory-people/people"
import { peopleCardsInPost, postsAboutPerson } from "@/server/directory-people/post-people"
import { addPerson, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { createEvent, duplicateEvent, updateEvent } from "@/server/events/events"
import { saveEventAndDates } from "@/server/events/repeats"
import { siteEvents } from "@/server/events/schema"
import { createPost, duplicatePost } from "@/server/posts/posts"
import { savePostContent, setPostsStatus, updatePublishedPost } from "@/server/posts/publishing"

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
  await setPageVisibility(world.alpha, { path: "/people", visibility: "everyone" }, world.database)
})
afterAll(closePeopleWorld)

const NOW = "2027-01-04T12:00"
const signedOut = async () => false
const signedIn = async () => true

async function addEvent(title: string, day: string, more: Parameters<typeof updateEvent>[2] = {}) {
  const event = await createEvent(world.alpha, { title, when: { startDate: day, startTime: "19:00" } }, world.database)
  await updateEvent(world.alpha, event.id, { status: "published", ...more }, world.database)
  return event.id
}
const put = (eventId: string, peopleIds: string[]) => saveEventAndDates(world.alpha, eventId, { peopleIds }, world.database)

describe("people on events", () => {
  it("keep their order, and leave out another site's person", async () => {
    const ann = await addPerson(world, "Ann Baker", { status: "draft" })
    const mo = await addPerson(world, "Mo Zed")
    const id = await addEvent("Tasting", "2027-02-01")
    await put(id, [mo.id, ann.id, "somebody-else"])
    expect((await eventPeopleForEdit(world.alpha, id, world.database)).map((each) => each.name)).toEqual(["Mo Zed", "Ann Baker"])
    // A visitor never gets the draft, and gets nobody while the People page is closed to them.
    const seen = async (who: () => Promise<boolean>) => (await peopleCardsOnEvents(world.alpha, [id], who, world.database)).map((each) => each.name)
    expect(await seen(signedOut)).toEqual(["Mo Zed"])
    await setPageVisibility(world.alpha, { path: "/people", visibility: "members" }, world.database)
    expect(await seen(signedOut)).toEqual([])
    expect(await seen(signedIn)).toEqual(["Mo Zed"])
    await setPageVisibility(world.alpha, { path: "/people", visibility: "off" }, world.database)
    expect(await seen(signedIn)).toEqual([])
    expect(await peopleOnEvents(world.beta, [id], world.database)).toEqual([])
  })

  it("go no further than twenty", async () => {
    const id = await addEvent("Tasting", "2027-02-01")
    await expect(put(id, Array.from({ length: 21 }, (_, index) => `p${index}`))).rejects.toThrow("up to 20 people")
  })

  it("follow a repeat to its dates, a copy too, and leave a date saved by itself alone", async () => {
    const mo = await addPerson(world, "Mo Zed")
    const ann = await addPerson(world, "Ann Baker")
    const id = await addEvent("Trivia", "2027-01-05")
    const at = new Date("2027-01-04T12:00:00Z")
    const save = (event: string, input: Parameters<typeof saveEventAndDates>[2]) => saveEventAndDates(world.alpha, event, input, world.database, at)
    await save(id, { peopleIds: [mo.id], repeat: { freq: "weekly", weekdays: [2], until: null } })
    const dates = (await world.database.select().from(siteEvents)).filter((row) => row.seriesId === id).sort((a, b) => a.startDate.localeCompare(b.startDate))
    expect(dates.length).toBeGreaterThan(3)
    const on = (event: string) => peopleOnEvents(world.alpha, [event], world.database)
    expect(await on(dates[0]!.id)).toEqual([mo.id])
    await save(dates[0]!.id, { peopleIds: [] })
    await save(id, { peopleIds: [ann.id, mo.id] })
    expect(await on(dates[0]!.id)).toEqual([])
    expect(await on(dates[1]!.id)).toEqual([ann.id, mo.id])
    const copy = await duplicateEvent(world.alpha, id, world.database)
    expect(await on(copy.id)).toEqual([ann.id, mo.id])
  })

  it("show each person once on a festival, by their first event", async () => {
    const mo = await addPerson(world, "Mo Zed")
    const ann = await addPerson(world, "Ann Baker")
    const first = await addEvent("First", "2027-02-01")
    const second = await addEvent("Second", "2027-02-02")
    await put(first, [mo.id])
    await put(second, [ann.id, mo.id])
    expect(await peopleOnEvents(world.alpha, [first, second], world.database)).toEqual([mo.id, ann.id])
  })

  it("list a person's next six and count the past, without private, draft and cancelled ones", async () => {
    const mo = await addPerson(world, "Mo Zed")
    const ids = [
      await addEvent("Past", "2026-12-01"),
      await addEvent("Private", "2027-02-01", { visibility: "private" }),
      await addEvent("Draft", "2027-02-01", { status: "draft" }),
      await addEvent("Next", "2027-01-04"),
    ]
    for (let day = 10; day < 17; day += 1) ids.push(await addEvent(`Later ${day}`, `2027-02-${day}`))
    for (const id of ids) await put(id, [mo.id])
    const found = await eventsOfPerson(world.alpha, mo.id, NOW, world.database)
    expect(found.upcoming.map((event) => event.title)).toEqual(["Next", "Later 10", "Later 11", "Later 12", "Later 13", "Later 14"])
    expect(found).toMatchObject({ more: 2, past: 1 })
  })
})

const words = (...ids: string[]): PostDocument => ({
  type: "doc",
  content: ids.map((personId) => ({ type: POST_PERSON_NODE, attrs: { personId } })),
})

describe("people in posts", () => {
  it("show the post on their page once its words are up, and not while a change waits", async () => {
    const mo = await addPerson(world, "Mo Zed")
    const ann = await addPerson(world, "Ann Baker")
    const { id } = await createPost(world.alpha, { title: "Two cooks" }, world.database)
    await savePostContent(world.alpha, id, { body: words(mo.id) }, world.database)
    const about = async (person: string) => (await postsAboutPerson(world.alpha, person, world.database)).map((post) => post.title)
    expect(await about(mo.id)).toEqual([])
    await setPostsStatus(world.alpha, [id], "published", world.database)
    expect(await about(mo.id)).toEqual(["Two cooks"])
    await savePostContent(world.alpha, id, { body: words(ann.id) }, world.database)
    expect(await about(ann.id)).toEqual([])
    await updatePublishedPost(world.alpha, id, { smallFix: false }, world.database)
    expect(await about(ann.id)).toEqual(["Two cooks"])
    expect(await about(mo.id)).toEqual([])
    // A copy holds the same card.
    const copy = await duplicatePost(world.alpha, id, world.database)
    await setPostsStatus(world.alpha, [copy.id], "published", world.database)
    expect(await about(ann.id)).toHaveLength(2)
  })

  it("draw nothing for a draft or somebody deleted", async () => {
    const mo = await addPerson(world, "Mo Zed")
    const ann = await addPerson(world, "Ann Baker", { status: "draft" })
    const seen = async () => (await peopleCardsInPost(world.alpha, words(mo.id, ann.id), signedOut, world.database)).map((each) => each.name)
    expect(await seen()).toEqual(["Mo Zed"])
    await deletePeople(world.alpha, [mo.id], world.database)
    expect(await seen()).toEqual([])
  })
})
