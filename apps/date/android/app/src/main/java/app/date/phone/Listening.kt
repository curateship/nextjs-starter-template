package app.date.phone

import org.json.JSONArray

/**
 * Who the server asked this phone to listen for, from its last check-in, and
 * the rule for what may be told to it (parts 14 and 19 of "features/12").
 *
 * The phone sees every notification. Only two kinds leave it: that a lead
 * wrote, without a word of what they said, and a message from a number nobody
 * saved while a lead who has the person's number is expected in that app.
 * Everything else is dropped here and never sent. The server checks the same
 * again (`apps/date/src/server/dating/phone-side.ts`).
 */
object Listening {

    /** One chat app: the leads' names and numbers there, and the leads expected from an unknown number, since when in milliseconds. */
    data class App(
        val app: String,
        val packageName: String,
        val names: List<String>,
        val numbers: List<String>,
        val expected: List<String>,
        val expectedSince: Long,
    )

    /** What goes to the server. For a lead the words are empty. */
    data class Told(val app: String, val sender: String, val words: String)

    /** Null until the first check-in answers, when nobody is known yet and nothing may be sent. */
    @Volatile
    var apps: List<App>? = null
        private set

    /** Takes the check-in's list. */
    fun update(list: JSONArray?) {
        apps = (0 until (list?.length() ?: 0)).mapNotNull { index ->
            val item = list?.optJSONObject(index) ?: return@mapNotNull null
            App(
                item.optString("app"),
                item.optString("package"),
                words(item.optJSONArray("names")),
                words(item.optJSONArray("numbers")),
                words(item.optJSONArray("expected")),
                item.optLong("expectedSince"),
            )
        }
    }

    fun forget() {
        apps = null
    }

    private fun words(list: JSONArray?): List<String> = (0 until (list?.length() ?: 0)).map { list!!.optString(it) }.filter { it.isNotBlank() }

    /**
     * What to tell the server about one notification, or null for nothing. One
     * [postedAt] before anybody was expected is not from them, whoever it is.
     * [isSaved] says whether the phone has a contact for the sender, and null
     * when it may not look, which counts as somebody the person knows.
     */
    fun decide(apps: List<App>, packageName: String, title: String, text: String, postedAt: Long, isSaved: (String) -> Boolean?): Told? {
        val app = apps.firstOrNull { it.packageName == packageName } ?: return null
        val sender = title.replace(COUNT_AFTER_NAME, "").trim()
        if (sender.isEmpty()) return null

        app.names.firstOrNull { it.trim().equals(sender, ignoreCase = true) }?.let { return Told(app.app, it, "") }
        if (isNumber(sender)) {
            app.numbers.firstOrNull { sameNumber(it, sender) }?.let { return Told(app.app, it, "") }
        }

        if (app.expected.isEmpty() || postedAt < app.expectedSince || text.isBlank()) return null
        // "Mum: Family" and "~Bob @ Family" are groups, whatever the app marks them as.
        if (sender.contains(':') || sender.contains('@')) return null
        val name = sender.removePrefix("~").trim()
        val mayBeALead = isNumber(sender) || sender.startsWith("~") || app.expected.any { goesBy(name, it.trim()) }
        if (!mayBeALead || isSaved(name) != false) return null
        return Told(app.app, sender.take(MAX_SENDER), text.trim().take(MAX_WORDS))
    }

    /** What marks it as told: a lead is told of with every message, by [message], and a new sender only with their first. */
    fun once(told: Told, message: String): String = if (told.words.isEmpty()) message else "${told.app}|${told.sender}"

    /** Whether a sender goes by a lead's name, the whole of it: "Noor S" is Noor, and "Annabelle" is not Anna. */
    private fun goesBy(sender: String, theirName: String): Boolean =
        theirName.isNotEmpty() && sender.startsWith(theirName, ignoreCase = true) && sender.getOrNull(theirName.length)?.isLetterOrDigit() != true

    /** A phone number and nothing else, written any way. */
    fun isNumber(words: String): Boolean = NUMBER.matches(words) && digits(words).trimStart('0').length >= 7

    /** The whole number with its country ends with the one shown, which may leave the country out. */
    private fun sameNumber(whole: String, shown: String): Boolean = digits(whole).endsWith(digits(shown).trimStart('0'))

    private fun digits(words: String): String = words.filter { it in '0'..'9' }

    /** "Noor (3 messages)", as some apps write a name with more than one waiting. */
    private val COUNT_AFTER_NAME = Regex("\\s*\\(\\d+[^)]*\\)$")
    private val NUMBER = Regex("^[+\\d\\s().\\u00a0\\u202a-\\u202c-]+$")
    private const val MAX_SENDER = 160
    private const val MAX_WORDS = 500
}
