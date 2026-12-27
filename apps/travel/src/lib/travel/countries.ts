/**
 * Countries by their two-letter code: the English name, the flag, and the
 * code behind a name as a person or Google writes it (Travel features 8,
 * part 1). Client-safe. Names come from `Intl.DisplayNames`, which both the
 * browser and the server have, so this holds codes and the spellings it lacks.
 */

/** Every ISO 3166-1 code, and XK, which Kosovo uses without having one of its own. */
export const COUNTRY_CODES: readonly string[] = (
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS " +
  "BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE " +
  "EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM " +
  "HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC " +
  "LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA " +
  "NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
  "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO " +
  "TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW"
).split(" ")

const KNOWN = new Set(COUNTRY_CODES)

export function isCountryCode(code: string) {
  return KNOWN.has(code)
}

/** What a person can mark a country as on the World map (Travel features 8, part 4). */
export const COUNTRY_MARKS = ["been", "want"] as const
export type CountryMark = { country: string; mark: (typeof COUNTRY_MARKS)[number] }

/** Shorter than the browser's own "Hong Kong SAR China". */
const SHORT_NAMES: Record<string, string> = { HK: "Hong Kong", MO: "Macao" }

/** Other ways to write a country, as people and Google do, that `Intl.DisplayNames` doesn't have. */
const SPELLINGS: Record<string, string[]> = {
  AE: ["UAE"],
  CD: ["Democratic Republic of the Congo", "DR Congo"],
  CG: ["Republic of the Congo"],
  CI: ["Ivory Coast"],
  CV: ["Cabo Verde"],
  CZ: ["Czech Republic"],
  GB: ["Great Britain", "Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  KR: ["Korea", "Republic of Korea", "한국"],
  MK: ["Macedonia"],
  MM: ["Burma"],
  MO: ["Macau"],
  NL: ["Holland"],
  TH: ["ประเทศไทย"],
  TL: ["East Timor"],
  TR: ["Turkey"],
  TW: ["臺灣"],
  US: ["USA", "United States of America"],
}

/** The languages Google writes an address in, read only for a name that isn't English. */
const LANGUAGES = [
  "ja", "fr", "de", "es", "it", "pt", "nl", "ko", "zh-Hans", "zh-Hant", "th", "vi", "id", "ms", "tr", "pl",
  "cs", "sk", "hu", "ro", "bg", "hr", "sr", "sl", "sv", "nb", "da", "fi", "is", "et", "lv", "lt", "el", "ru",
  "uk", "ar", "he", "fa", "hi", "ca",
]

/** A name without its capitals, accents, dots or "The", so "Türkiye" and "turkiye" are one. */
function plain(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\p{M}.'’]/gu, "")
    .toLowerCase()
    .replaceAll("&", " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^the /, "")
    .replace(/\bsaint\b/g, "st")
}

function namesIn(language: string, style: "long" | "short") {
  try {
    return new Intl.DisplayNames([language], { type: "region", style, fallback: "none" })
  } catch {
    return null
  }
}

/** Adds one language's names. A name already taken keeps its first country. */
function addNames(names: Map<string, string>, language: string, style: "long" | "short") {
  const list = namesIn(language, style)
  for (const code of COUNTRY_CODES) {
    const name = plain(list?.of(code) ?? "")
    if (name && !names.has(name)) names.set(name, code)
  }
}

let english: Map<string, string> | undefined
let everyLanguage: Map<string, string> | undefined

/** The country a name stands for, in any language Google writes, or null for one that is no country's name. */
export function countryCodeOf(name: string | null | undefined): string | null {
  const key = plain(name ?? "")
  if (!key) return null
  if (!english) {
    english = new Map()
    for (const [code, spellings] of Object.entries(SPELLINGS)) for (const each of spellings) english.set(plain(each), code)
    addNames(english, "en", "long")
    addNames(english, "en", "short")
  }
  const code = english.get(key)
  if (code) return code
  if (!everyLanguage) {
    everyLanguage = new Map()
    for (const language of LANGUAGES) addNames(everyLanguage, language, "long")
  }
  return everyLanguage.get(key) ?? null
}

let englishNames: Intl.DisplayNames | null | undefined

/** "Japan" for JP; the code itself where the browser has no name for it. */
export function countryName(code: string) {
  if (englishNames === undefined) englishNames = namesIn("en", "long")
  return SHORT_NAMES[code] ?? englishNames?.of(code) ?? code
}

/** Words as a country search compares them: no capitals or accents, so "turkiye" finds Türkiye. */
export function plainText(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim()
}

/** The emoji flag: a code's two letters written as flag letters. Chrome on Windows shows the letters instead. */
export function flagOf(code: string) {
  return String.fromCodePoint(...[...code].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65))
}

/** "🇯🇵 Japan", for a line that is text alone. */
export function flagAndName(code: string) {
  return `${flagOf(code)} ${countryName(code)}`
}
