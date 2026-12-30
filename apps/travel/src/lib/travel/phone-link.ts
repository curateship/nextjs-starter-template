/** What a phone number opens, on a device that can call. */
export const phoneLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`
