import { describe, expect, it } from "vitest"

import { createErrorMessage } from "@/lib/api/error-message"
import { getBroadcastErrorMessage } from "@/lib/api/email/broadcasts"

describe("createErrorMessage", () => {
  it("reads the longest code when one code holds another", () => {
    const say = createErrorMessage({ SENDING: "It is sending.", NOT_SENDING: "It is not sending." }, "Something went wrong.")
    expect(say(new Error("NOT_SENDING"))).toBe("It is not sending.")
    expect(say(new Error("SENDING"))).toBe("It is sending.")
    expect(say(new Error("OTHER"))).toBe("Something went wrong.")
  })

  it("tells a newsletter that is not sending from one that is", () => {
    expect(getBroadcastErrorMessage(new Error("NOT_SENDING"))).toBe("That newsletter is not sending right now.")
    expect(getBroadcastErrorMessage(new Error("SENDING"))).toBe("This one is sending right now. Pause it before you edit it.")
  })
})
