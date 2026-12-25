import { CHAT_APP_WORDS, type ChatApp } from "./options"

/**
 * A lead's number or username in a chat app, and the link that opens a chat
 * with it (task "features/12", part 5). Numbers are kept with their country,
 * such as "+14165550134", because every link needs it.
 */

type Country = { code: string; name: string; /** Its one time zone, or empty for a country with several. */ zone: string; /** How else the country, or its bigger cities, are written on a card. */ also?: string[] }

/** The countries Date knows by their calling code. +1 is Canada and the United States together, which one number can't tell apart. */
const COUNTRIES: readonly Country[] = [
  { code: "1", name: "Canada or the United States", zone: "", also: ["canada", "united states", "usa", "u.s.", "toronto", "vancouver", "montreal", "ottawa", "calgary", "new york", "los angeles", "chicago", "boston", "miami", "seattle", "san francisco"] },
  { code: "7", name: "Russia or Kazakhstan", zone: "", also: ["russia", "kazakhstan", "moscow"] },
  { code: "20", name: "Egypt", zone: "Africa/Cairo", also: ["cairo"] },
  { code: "27", name: "South Africa", zone: "Africa/Johannesburg", also: ["cape town", "johannesburg"] },
  { code: "30", name: "Greece", zone: "Europe/Athens", also: ["athens"] },
  { code: "31", name: "the Netherlands", zone: "Europe/Amsterdam", also: ["netherlands", "holland", "amsterdam", "rotterdam"] },
  { code: "32", name: "Belgium", zone: "Europe/Brussels", also: ["brussels"] },
  { code: "33", name: "France", zone: "Europe/Paris", also: ["paris", "lyon"] },
  { code: "34", name: "Spain", zone: "Europe/Madrid", also: ["madrid", "barcelona"] },
  { code: "36", name: "Hungary", zone: "Europe/Budapest", also: ["budapest"] },
  { code: "39", name: "Italy", zone: "Europe/Rome", also: ["rome", "milan"] },
  { code: "40", name: "Romania", zone: "Europe/Bucharest", also: ["bucharest"] },
  { code: "41", name: "Switzerland", zone: "Europe/Zurich", also: ["zurich", "geneva"] },
  { code: "43", name: "Austria", zone: "Europe/Vienna", also: ["vienna"] },
  { code: "44", name: "the United Kingdom", zone: "Europe/London", also: ["united kingdom", "uk", "england", "scotland", "wales", "london", "manchester"] },
  { code: "45", name: "Denmark", zone: "Europe/Copenhagen", also: ["copenhagen"] },
  { code: "46", name: "Sweden", zone: "Europe/Stockholm", also: ["stockholm"] },
  { code: "47", name: "Norway", zone: "Europe/Oslo", also: ["oslo"] },
  { code: "48", name: "Poland", zone: "Europe/Warsaw", also: ["warsaw", "krakow"] },
  { code: "49", name: "Germany", zone: "Europe/Berlin", also: ["berlin", "munich", "hamburg"] },
  { code: "51", name: "Peru", zone: "America/Lima", also: ["lima"] },
  { code: "52", name: "Mexico", zone: "", also: ["mexico city", "guadalajara"] },
  { code: "53", name: "Cuba", zone: "America/Havana", also: ["havana"] },
  { code: "54", name: "Argentina", zone: "America/Argentina/Buenos_Aires", also: ["buenos aires"] },
  { code: "55", name: "Brazil", zone: "", also: ["sao paulo", "são paulo", "rio de janeiro"] },
  { code: "56", name: "Chile", zone: "", also: ["santiago"] },
  { code: "57", name: "Colombia", zone: "America/Bogota", also: ["bogota", "bogotá", "medellin"] },
  { code: "60", name: "Malaysia", zone: "Asia/Kuala_Lumpur", also: ["kuala lumpur"] },
  { code: "61", name: "Australia", zone: "", also: ["sydney", "melbourne", "brisbane", "perth"] },
  { code: "62", name: "Indonesia", zone: "", also: ["jakarta", "bali"] },
  { code: "63", name: "the Philippines", zone: "Asia/Manila", also: ["philippines", "manila", "cebu"] },
  { code: "64", name: "New Zealand", zone: "Pacific/Auckland", also: ["auckland", "wellington"] },
  { code: "65", name: "Singapore", zone: "Asia/Singapore" },
  { code: "66", name: "Thailand", zone: "Asia/Bangkok", also: ["bangkok", "chiang mai", "phuket"] },
  { code: "81", name: "Japan", zone: "Asia/Tokyo", also: ["tokyo", "osaka", "kyoto"] },
  { code: "82", name: "South Korea", zone: "Asia/Seoul", also: ["korea", "seoul", "busan"] },
  { code: "84", name: "Vietnam", zone: "Asia/Ho_Chi_Minh", also: ["viet nam", "việt nam", "ho chi minh", "saigon", "sài gòn", "hanoi", "ha noi", "hà nội", "da nang", "đà nẵng"] },
  { code: "86", name: "China", zone: "Asia/Shanghai", also: ["beijing", "shanghai", "shenzhen", "guangzhou"] },
  { code: "90", name: "Turkey", zone: "Europe/Istanbul", also: ["türkiye", "istanbul"] },
  { code: "91", name: "India", zone: "Asia/Kolkata", also: ["delhi", "mumbai", "bangalore", "bengaluru"] },
  { code: "92", name: "Pakistan", zone: "Asia/Karachi", also: ["karachi", "lahore"] },
  { code: "94", name: "Sri Lanka", zone: "Asia/Colombo", also: ["colombo"] },
  { code: "98", name: "Iran", zone: "Asia/Tehran", also: ["tehran"] },
  { code: "212", name: "Morocco", zone: "Africa/Casablanca", also: ["casablanca"] },
  { code: "233", name: "Ghana", zone: "Africa/Accra", also: ["accra"] },
  { code: "234", name: "Nigeria", zone: "Africa/Lagos", also: ["lagos"] },
  { code: "254", name: "Kenya", zone: "Africa/Nairobi", also: ["nairobi"] },
  { code: "351", name: "Portugal", zone: "", also: ["lisbon", "porto"] },
  { code: "353", name: "Ireland", zone: "Europe/Dublin", also: ["dublin"] },
  { code: "358", name: "Finland", zone: "Europe/Helsinki", also: ["helsinki"] },
  { code: "380", name: "Ukraine", zone: "Europe/Kyiv", also: ["kyiv", "kiev"] },
  { code: "420", name: "the Czech Republic", zone: "Europe/Prague", also: ["czech", "prague"] },
  { code: "852", name: "Hong Kong", zone: "Asia/Hong_Kong" },
  { code: "853", name: "Macau", zone: "Asia/Macau" },
  { code: "855", name: "Cambodia", zone: "Asia/Phnom_Penh", also: ["phnom penh"] },
  { code: "856", name: "Laos", zone: "Asia/Vientiane", also: ["vientiane"] },
  { code: "880", name: "Bangladesh", zone: "Asia/Dhaka", also: ["dhaka"] },
  { code: "886", name: "Taiwan", zone: "Asia/Taipei", also: ["taipei"] },
  { code: "971", name: "the United Arab Emirates", zone: "Asia/Dubai", also: ["united arab emirates", "uae", "dubai", "abu dhabi"] },
  { code: "972", name: "Israel", zone: "Asia/Jerusalem", also: ["tel aviv", "jerusalem"] },
  { code: "977", name: "Nepal", zone: "Asia/Kathmandu", also: ["kathmandu"] },
]

/** Every time zone a country Date knows has to itself. */
export const COUNTRY_ZONES: readonly string[] = COUNTRIES.flatMap((country) => (country.zone ? [country.zone] : []))

/** The country a number with its country is from, or null when Date does not know the code. */
export function countryOf(number: string): Country | null {
  if (!number.startsWith("+")) return null
  const digits = number.slice(1)
  return [3, 2, 1].flatMap((length) => COUNTRIES.filter((country) => country.code.length === length && digits.startsWith(country.code)))[0] ?? null
}

/** The country a place on a card is in, such as "Toronto" or "Lives in Hanoi, Vietnam", or null when it names none Date knows. */
export function countryOfPlace(place: string): Country | null {
  const words = ` ${place.toLowerCase().replace(/[^\p{L}.]+/gu, " ")} `
  return COUNTRIES.find((country) => [country.name.toLowerCase(), ...(country.also ?? [])].some((name) => words.includes(` ${name} `))) ?? null
}

const digitsOf = (text: string) => text.replace(/\D/g, "")

/**
 * A number as somebody writes it, made whole: "+1 (416) 555-0134" and
 * "416 555 0134" are both "+14165550134" beside a member whose own number
 * starts with +1. Null when it is no number, or its country can't be told.
 */
export function wholeNumber(text: string, ownNumber = ""): string | null {
  const written = text.trim()
  if (!/^[+\d\s().-]+$/.test(written)) return null
  const digits = digitsOf(written)
  if (written.startsWith("+") || digits.startsWith("00")) {
    const whole = `+${digits.replace(/^00/, "")}`
    return whole.length >= 8 && whole.length <= 16 ? whole : null
  }
  const code = countryOf(ownNumber)?.code
  if (!code || digits.length < 7) return null
  // "1 416 555 0134" has its country already; "0901 234 567" has a 0 only its own country dials.
  if (code === "1" && digits.length === 11 && digits.startsWith("1")) return `+${digits}`
  const whole = `+${code}${digits.replace(/^0+/, "")}`
  return whole.length >= 10 && whole.length <= 16 ? whole : null
}

/** A username with no @, or null when it can't be one. */
export function plainUsername(text: string): string | null {
  const name = text.trim().replace(/^@/, "")
  return /^[A-Za-z0-9._]{2,40}$/.test(name) ? name : null
}

/** The member's own number in a chat app: the one they give out there, or the one they test with. Another number written their way, "416 555 0134", takes its country from it. */
export function ownNumberOf({ giveAddress, testAddress }: { giveAddress: string; testAddress: string }): string {
  return giveAddress.startsWith("+") ? giveAddress : testAddress
}

/** What a chat app opens a chat with, checked: a whole number or a username. Throws what is wrong, in words. */
export function checkedAddress(app: ChatApp, text: string, ownNumber = ""): string {
  const { name, by } = CHAT_APP_WORDS[app]
  const address = by === "number" ? wholeNumber(text, ownNumber) : plainUsername(text)
  if (address) return address
  throw new Error(by === "number" ? "Type the number with its country, such as +1 416 555 0134." : `Type their ${name} username, such as noor.reads.`)
}

/** An address as it is shown: "+14165550134", or "@noor.reads". */
export function addressWords(app: ChatApp, address: string): string {
  return CHAT_APP_WORDS[app].by === "username" ? `@${address}` : address
}

/** Whether words on screen are a phone number and nothing else, written any way a phone writes one. At least 7 digits have to be there. */
export function onlyNumber(words: string): boolean {
  return /^[+\d\s().\u00a0\u202a-\u202c-]+$/.test(words.trim()) && digitsOf(words).replace(/^0+/, "").length >= 7
}

/** Whether words on screen are this number. */
export function isNumber(words: string, number: string): boolean {
  return onlyNumber(words) && digitsOf(number).endsWith(digitsOf(words).replace(/^0+/, ""))
}

/**
 * The link that opens a chat on the phone. Written on 24 Dec 2026 from each
 * app's own help, and none was checked on a phone yet. Where one does not
 * open the chat, the walk searches for the contact Date saved.
 */
export function chatLink(app: ChatApp, address: string): string {
  switch (app) {
    case "whatsapp":
      return `https://wa.me/${digitsOf(address)}`
    case "zalo":
      return `https://zalo.me/${digitsOf(address)}`
    case "viber":
      return `viber://chat?number=${encodeURIComponent(address)}`
    case "text":
      return `smsto:${address}`
    case "instagram":
      return `https://ig.me/m/${address}`
    case "telegram":
      return `https://t.me/${address}`
  }
}

/**
 * The apps whose link opens the chat itself on a computer too, for "Open in
 * WhatsApp". Zalo's opens a page with a code to scan, and a text goes from
 * the Date phone's own number, which the computer does not have.
 */
export const OPENS_ON_COMPUTER: readonly ChatApp[] = ["whatsapp", "viber", "instagram", "telegram"]
