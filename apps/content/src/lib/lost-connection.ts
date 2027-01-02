/** How Chrome, Safari and Firefox each say that a request never reached the server. */
const LOST = /^(failed to fetch|load failed|networkerror when attempting to fetch resource\.?|the network connection was lost\.?|the internet connection appears to be offline\.?)$/i

export const isLostConnection = (error: unknown) => error instanceof Error && LOST.test(error.message.trim())
