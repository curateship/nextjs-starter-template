package app.date.phone

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** What may leave the phone. The server's side of the same rule is tested in `chat-apps.test.ts`. */
class ListeningTest {
    private val whatsapp = Listening.App("whatsapp", "com.whatsapp", listOf("Noor (Tinder)"), listOf("+14165550134"), emptyList(), 0L)
    private val expecting = whatsapp.copy(expected = listOf("Ava"), expectedSince = 1_000L)

    private fun decide(app: Listening.App, title: String, text: String = "Hi", saved: Boolean? = false, from: String = "com.whatsapp", postedAt: Long = 2_000L) =
        Listening.decide(listOf(app), from, title, text, postedAt) { saved }

    @Test
    fun tellsThatALeadWroteAndNotWhatTheySaid() {
        val told = Listening.Told("whatsapp", "Noor (Tinder)", "")
        assertEquals(told, decide(whatsapp, "Noor (Tinder)", "A secret"))
        assertEquals(told, decide(whatsapp, "Noor (Tinder) (3 messages)"))
        assertEquals(Listening.Told("whatsapp", "+14165550134", ""), decide(whatsapp, "+1 416-555-0134"))
    }

    @Test
    fun dropsEverybodyElseWhileNobodyIsExpected() {
        for (title in listOf("Aunt May", "+1 647 555 0188", "~Bob", "WhatsApp", "")) assertNull(decide(whatsapp, title))
        assertNull(decide(whatsapp, "Noor (Tinder)", from = "com.bank.app"))
    }

    @Test
    fun tellsAboutAnUnknownSenderOnlyWhileALeadIsExpected() {
        assertEquals(Listening.Told("whatsapp", "+1 647 555 0188", "Hey, it's Ava"), decide(expecting, "+1 647 555 0188", "Hey, it's Ava"))
        assertEquals(Listening.Told("whatsapp", "~Ava", "Hi"), decide(expecting, "~Ava"))
        assertEquals(Listening.Told("whatsapp", "Ava R", "Hi"), decide(expecting, "Ava R"))
        // Somebody the person knows, a group, and a sender the phone may not look up.
        assertNull(decide(expecting, "Aunt May"))
        assertNull(decide(expecting, "+1 647 555 0188", saved = true))
        assertNull(decide(expecting, "~Bob @ Family"))
        assertNull(decide(expecting, "Family: Bob"))
        assertNull(decide(expecting, "+1 647 555 0188", saved = null))
        // Written before anybody was given the number, and somebody whose name only starts the same.
        assertNull(decide(expecting, "+1 647 555 0188", postedAt = 500L))
        assertNull(decide(expecting, "Avalon Dental"))
    }

    @Test
    fun tellsOfALeadWithEveryMessageAndOfANewSenderOnce() {
        val lead = Listening.Told("whatsapp", "Noor (Tinder)", "")
        assertNotEquals(Listening.once(lead, "first"), Listening.once(lead, "second"))
        val first = Listening.Told("whatsapp", "+1 647 555 0188", "Hey")
        assertEquals(Listening.once(first, "first"), Listening.once(first.copy(words = "You there?"), "second"))
    }
}
