package app.date.phone

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Hears that a lead wrote in a chat app, so Date reads that one chat at once.
 * Android hands it every notification on the phone; [Listening] decides what
 * may be told to the server, and the rest is dropped here. Switched on by the
 * person under Notifications in the Date app.
 */
class ChatListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** What was told already, so nothing is told twice. The oldest go first. */
    private val told = object : LinkedHashMap<String, Unit>() {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Unit>?): Boolean = size > MAX_TOLD
    }

    override fun onListenerConnected() {
        instance = this
        lookAgain()
    }

    override fun onListenerDisconnected() {
        if (instance === this) instance = null
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        scope.cancel()
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn != null) hear(sbn)
    }

    /** Goes over what is still showing, after every check-in: messages that came before the phone knew who to listen for, while Date was off, or while the server was away. */
    fun lookAgain() {
        val showing = try {
            activeNotifications
        } catch (error: Exception) {
            Log.w(TAG, "The notifications showing could not be read", error)
            null
        }
        showing?.forEach { hear(it) }
    }

    private fun hear(sbn: StatusBarNotification) {
        // Every app's notifications come past here. Another app's is dropped before anything in it is opened.
        val apps = Listening.apps?.filter { it.packageName == sbn.packageName }.orEmpty()
        if (apps.isEmpty()) return
        scope.launch {
            try {
                tellOf(sbn, apps)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                // Its kind only: what could not be read may hold what somebody said.
                Log.w(TAG, "A notification could not be read: ${error.javaClass.simpleName}")
            }
        }
    }

    private suspend fun tellOf(sbn: StatusBarNotification, apps: List<Listening.App>) {
        val note = sbn.notification ?: return
        if (note.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT) != 0) return
        if (note.category == Notification.CATEGORY_CALL || note.category == Notification.CATEGORY_MISSED_CALL) return
        if (note.extras.getBoolean(Notification.EXTRA_IS_GROUP_CONVERSATION, false)) return
        val title = note.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = note.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val news = Listening.decide(apps, sbn.packageName, title, text, sbn.postTime) { Contacts.isSaved(this, it) } ?: return

        val store = SecureStore(this)
        val pairing = store.pairing()
        if (pairing == null || !store.switchOn) return
        val once = Listening.once(news, "${sbn.key}|${sbn.postTime}")
        synchronized(told) {
            if (told.containsKey(once)) return
            told[once] = Unit
        }
        if (!tell(PhoneApi(pairing.server, pairing.phoneId, pairing.key), news)) synchronized(told) { told.remove(once) }
    }

    /** Tries again if the network drops. One that never got through is looked at again with the notifications still showing. */
    private suspend fun tell(api: PhoneApi, news: Listening.Told): Boolean {
        val body = JSONObject().put("app", news.app).put("sender", news.sender).put("words", news.words)
        for (waitMs in RETRY_MS) {
            delay(waitMs)
            try {
                api.post("/api/phone/heard", body)
                return true
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (refused: PhoneApi.Refused) {
                if (refused.status < 500) return true
            } catch (error: Exception) {
                // Never the sender or the words: a log is not the place for them.
                Log.w(TAG, "The server could not be told that somebody wrote", error)
            }
        }
        return false
    }

    companion object {
        private const val TAG = "DateListener"
        private const val MAX_TOLD = 200
        private val RETRY_MS = longArrayOf(0L, 5_000L, 20_000L, 60_000L)

        /** The running listener, or null while Date may not see notifications. */
        @Volatile
        var instance: ChatListenerService? = null
            private set
    }
}
