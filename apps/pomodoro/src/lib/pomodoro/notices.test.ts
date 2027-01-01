import { describe, expect, it } from "vitest"

import {
  creditsLowMessage,
  noticeKindFromWords,
  PROFILE_HIDDEN_MESSAGE,
  PROFILE_RESTORED_MESSAGE,
  profileEditedMessage,
  projectChangedMessage,
  roomChangedMessage,
  shareRemovedMessage,
  type PomodoroNoticeKind,
} from "@/lib/pomodoro/notices"

const kindOf = (message: string) => noticeKindFromWords({ type: "app_activity", message })

describe("a notice's kind, read back from its words", () => {
  // Each kind whose words changed on 1 Jan 2027: what it says now, and what a
  // bell saved before then still says.
  const changed: [PomodoroNoticeKind, string, string][] = [
    ["share_removed", shareRemovedMessage("Rain"), "An admin stopped sharing Rain."],
    ["room_changed", roomChangedMessage("Deep work", "changed"), "An admin changed your room Deep work."],
    ["room_changed", roomChangedMessage("Deep work", "closed"), "An admin closed your room Deep work."],
    ["profile_restored", PROFILE_RESTORED_MESSAGE, "Your public profile is visible again."],
    ["profile_edited", profileEditedMessage(["name"]), "The Flowfly team changed your public profile: name."],
    ["profile_hidden", PROFILE_HIDDEN_MESSAGE, "Your public profile has been hidden. See Settings for what to do."],
    ["project_changed", projectChangedMessage("Billing", { target: true }), "The Flowfly team changed the target on your project Billing."],
    ["credits_low", creditsLowMessage("soundscape", 1), "1 AI soundscape left this month."],
    ["credits_low", creditsLowMessage("soundscape", 0), "No AI soundscapes left this month."],
    ["media_ready", "Your AI sound is ready.", "Your AI soundscape is ready."],
    ["media_failed", "Your AI sound couldn't be made.", "Your AI soundscape couldn't be made."],
  ]

  it.each(changed)("reads %s in its new words and its old ones", (kind, now, before) => {
    expect(now).not.toBe(before)
    expect(kindOf(now)).toBe(kind)
    expect(kindOf(before)).toBe(kind)
  })

  it("still reads notices from when the app was Pomoder", () => {
    expect(kindOf("The Pomoder team changed the target on your project Billing.")).toBe("project_changed")
  })

  it("leaves a notice that is not this app's alone", () => {
    expect(noticeKindFromWords({ type: "account_update", message: "An admin closed your room Deep work." })).toBeNull()
    expect(kindOf("Something else.")).toBeNull()
  })
})
