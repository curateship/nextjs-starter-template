package app.date.phone

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.provider.Telephony
import org.json.JSONArray
import org.json.JSONObject

/**
 * The chat apps a lead may move to, and what this phone can do for them
 * (task "features/12", part 4). The names and the skills are the server's own,
 * in `apps/date/src/lib/dating/options.ts`.
 */
object ChatApps {
    /** Text is left out: it is whichever app the phone keeps its messages in. */
    private val PACKAGES = mapOf(
        "whatsapp" to "com.whatsapp",
        "zalo" to "com.zing.zalo",
        "viber" to "com.viber.voip",
        "instagram" to "com.instagram.android",
        "telegram" to "org.telegram.messenger",
    )

    fun smsPackage(context: Context): String = Telephony.Sms.getDefaultSmsPackage(context).orEmpty()

    /** Each chat app on the phone and its version. One that is not installed is left out. */
    fun versions(context: Context): JSONObject {
        val found = JSONObject()
        for ((app, packageName) in PACKAGES + ("text" to smsPackage(context))) {
            val version = if (packageName.isEmpty()) "" else DeviceInfo.appVersion(context, packageName)
            if (version.isNotEmpty()) found.put(app, version)
        }
        return found
    }

    /** What the server may ask of this phone now: a permission not given is a skill left out. */
    fun can(context: Context): JSONArray = JSONArray().apply {
        put("open-link")
        put("share-photo")
        // The listener itself, not the permission: with one that Android has not started, the server reads the chats by the clock.
        if (ChatListenerService.instance != null) put("notifications")
        if (Contacts.allowed(context)) put("contacts")
    }

    /** Whether Date may see notifications, which is switched on in the phone's settings. */
    fun hearsNotifications(context: Context): Boolean =
        context.getSystemService(NotificationManager::class.java)
            ?.isNotificationListenerAccessGranted(ComponentName(context, ChatListenerService::class.java)) == true
}
