/** Who can find an event. A private one opens from its link alone. */
export const EVENT_VISIBILITIES = ["public", "private"] as const
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number]
export const EVENT_VISIBILITY_LABELS: Record<EventVisibility, string> = { public: "Public", private: "Private, link only" }
