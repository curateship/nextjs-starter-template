package app.date.phone

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.ActivityManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.graphics.Path
import android.net.Uri
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import kotlin.coroutines.resume
import kotlin.random.Random
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

/**
 * Runs one plain action the server handed the phone: open an app or a chat from
 * its link, read the screen, tap, swipe, type, back, home, take a picture, close
 * an app, save or delete a contact, or share a photo to an app. Everything that
 * knows what Tinder looks like is on the server; this only does what it is
 * told and says what happened, in words when it could not.
 *
 * The kinds and their payloads are listed in `apps/date/src/lib/dating/options.ts`
 * and described in `apps/date/workspace/docs/phone/phone-link.md`.
 */
class ActionRunner(private val service: DateAccessibilityService) {

    class Outcome(val ok: Boolean, val answer: JSONObject?, val error: String, val screenshot: String?)

    /** A step that could not be done, with the reason in words for the dashboard. */
    private class StepFailed(message: String) : Exception(message)

    /** [api] is the link the action came over, which a photo to share is fetched with. */
    suspend fun run(action: JSONObject, api: PhoneApi): Outcome {
        val kind = action.optString("kind")
        val payload = action.optJSONObject("payload") ?: JSONObject()
        val limit = action.optInt("timeLimitSeconds", 30).coerceIn(1, 600)
        return try {
            withTimeout(limit * 1000L) { perform(kind, payload, api) }
        } catch (timeout: TimeoutCancellationException) {
            Outcome(false, null, "Took longer than $limit seconds on the phone.", null)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failed: StepFailed) {
            Outcome(false, null, failed.message ?: "The phone could not do that.", null)
        } catch (error: Exception) {
            Outcome(false, null, "The phone could not do that: ${error.message ?: error.javaClass.simpleName}.", null)
        }
    }

    private suspend fun perform(kind: String, payload: JSONObject, api: PhoneApi): Outcome = when (kind) {
        "open-app" -> openApp(payload)
        "read-screen" -> {
            // A second look at a screen still drawing waits a moment first.
            delay(payload.optLong("settleMs", 0L).coerceIn(0L, MAX_SETTLE_MS))
            val (screen, picture) = readWithPicture()
            Outcome(true, JSONObject().put("screen", screen), "", picture)
        }
        "tap" -> {
            val (x, y) = point(payload)
            tap(x, y)
            finish(payload, JSONObject())
        }
        "swipe" -> {
            swipe(payload)
            finish(payload, JSONObject())
        }
        "type" -> {
            type(payload)
            finish(payload, JSONObject())
        }
        "back" -> {
            global(AccessibilityService.GLOBAL_ACTION_BACK, "press back")
            finish(payload, JSONObject())
        }
        "home" -> {
            global(AccessibilityService.GLOBAL_ACTION_HOME, "go to the home screen")
            finish(payload, JSONObject())
        }
        "screenshot" -> screenshot()
        "close-app" -> closeApp(payload)
        "open-link" -> openLink(payload)
        "save-contact" -> saveContact(payload)
        "delete-contact" -> deleteContact(payload)
        "share-photo" -> sharePhoto(payload, api)
        else -> throw StepFailed("This phone does not know how to \"$kind\". Update the Date app on the phone.")
    }

    /**
     * After acting, a step may ask to see the result: wait for the screen to
     * settle, then read it and take its picture in the same answer, which
     * saves the server a second round trip.
     */
    private suspend fun finish(payload: JSONObject, answer: JSONObject): Outcome {
        if (!payload.optBoolean("thenRead", false)) return Outcome(true, answer, "", null)
        delay(payload.optLong("settleMs", DEFAULT_SETTLE_MS).coerceIn(0L, MAX_SETTLE_MS))
        val (screen, picture) = readWithPicture()
        answer.put("screen", screen)
        return Outcome(true, answer, "", picture)
    }

    private suspend fun openApp(payload: JSONObject): Outcome {
        val packageName = payload.optString("package").trim()
        if (packageName.isEmpty()) throw StepFailed("No app was named to open.")
        val answer = JSONObject()
        if (!DeviceInfo.isInstalled(service, packageName)) {
            // Not installed is an answer, not a failure: the server decides what it means.
            answer.put("installed", false).put("opened", false)
            return finish(payload, answer)
        }
        answer.put("installed", true).put("opened", launch(packageName))
        return finish(payload, answer)
    }

    /** The same as tapping its icon: an app already open comes back where it was. False for an app with no icon. */
    private suspend fun launch(packageName: String): Boolean {
        val intent = service.packageManager.getLaunchIntentForPackage(packageName) ?: return false
        return start(intent)
    }

    /** Starts another app's screen. False when the app has none for it. */
    private suspend fun start(intent: Intent): Boolean = withContext(Dispatchers.Main) {
        try {
            service.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } catch (error: ActivityNotFoundException) {
            false
        }
    }

    /**
     * Opens one chat from its link, in the app named and no other. An app that
     * does not take the link is opened from its icon, and the server looks for
     * the chat there.
     */
    private suspend fun openLink(payload: JSONObject): Outcome {
        val packageName = payload.optString("package").trim()
        val link = payload.optString("link").trim()
        if (packageName.isEmpty() || link.isEmpty()) throw StepFailed("No chat was named to open.")
        val answer = JSONObject()
        if (!DeviceInfo.isInstalled(service, packageName)) return finish(payload, answer.put("installed", false).put("opened", false))
        val action = if (link.startsWith("smsto:")) Intent.ACTION_SENDTO else Intent.ACTION_VIEW
        val opened = start(Intent(action, Uri.parse(link)).setPackage(packageName))
        if (!opened) launch(packageName)
        return finish(payload, answer.put("installed", true).put("opened", opened))
    }

    private suspend fun saveContact(payload: JSONObject): Outcome {
        val name = payload.optString("name").trim()
        val number = payload.optString("number").trim()
        if (name.isEmpty() || number.isEmpty()) throw StepFailed("No contact was named to save.")
        needContacts()
        val answer = when (withContext(Dispatchers.IO) { Contacts.save(service, name, number) }) {
            Contacts.Save.SAVED -> JSONObject().put("saved", true)
            Contacts.Save.TAKEN -> JSONObject().put("taken", true)
            Contacts.Save.FAILED -> JSONObject().put("saved", false)
        }
        return finish(payload, answer)
    }

    private suspend fun deleteContact(payload: JSONObject): Outcome {
        needContacts()
        val deleted = withContext(Dispatchers.IO) { Contacts.delete(service, payload.optString("name").trim()) }
        return finish(payload, JSONObject().put("deleted", deleted))
    }

    private fun needContacts() {
        if (!Contacts.allowed(service)) throw StepFailed("In the Date app on the phone, tap Allow beside Contacts first.")
    }

    /**
     * Fetches the photo a message is waiting to send and hands it to the app,
     * as Share does. WhatsApp and the texting app are told who it is for; the
     * others ask, and the server picks the lead there.
     */
    private suspend fun sharePhoto(payload: JSONObject, api: PhoneApi): Outcome {
        val packageName = payload.optString("package").trim()
        if (packageName.isEmpty()) throw StepFailed("No app was named to share the photo to.")
        val answer = JSONObject()
        if (!DeviceInfo.isInstalled(service, packageName)) return finish(payload, answer.put("installed", false).put("opened", false))
        val photo = withContext(Dispatchers.IO) {
            SharedPhoto.keep(service, api.post("/api/phone/photo", JSONObject().put("photo", payload.optString("photo"))).getString("jpeg"))
        }
        val address = payload.optString("address").trim()
        val intent = Intent(Intent.ACTION_SEND)
            .setType("image/jpeg")
            .setPackage(packageName)
            .putExtra(Intent.EXTRA_STREAM, photo)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        intent.clipData = ClipData.newRawUri("", photo)
        if (address.startsWith("+")) {
            intent.putExtra("jid", "${address.drop(1)}@s.whatsapp.net")
            intent.putExtra("address", address)
        }
        val opened = start(intent)
        if (!opened) {
            SharedPhoto.deleteAll(service)
            throw StepFailed("The app did not take the photo.")
        }
        return finish(payload, answer.put("installed", true).put("opened", true))
    }

    /**
     * Closes an app that froze: home first, so it is in the background, then
     * Android is asked to end it. Opening it again starts it fresh. Android
     * only ends an app in the background, which is why home comes first.
     */
    private suspend fun closeApp(payload: JSONObject): Outcome {
        val packageName = payload.optString("package").trim()
        if (packageName.isEmpty()) throw StepFailed("No app was named to close.")
        global(AccessibilityService.GLOBAL_ACTION_HOME, "go to the home screen")
        delay(CLOSE_WAIT_MS)
        val manager = service.getSystemService(ActivityManager::class.java)
            ?: throw StepFailed("Android would not let the Date app close another app.")
        manager.killBackgroundProcesses(packageName)
        return finish(payload, JSONObject().put("closed", true))
    }

    private suspend fun readScreen(): JSONObject {
        val (width, height) = Screenshots.displaySize(service)
        // Between two screens there can be a moment with no window to read.
        var root = service.rootInActiveWindow
        var tries = 0
        while (root == null && tries < ROOT_TRIES) {
            delay(ROOT_WAIT_MS)
            root = service.rootInActiveWindow
            tries += 1
        }
        return service.reader.read(root, width, height)
    }

    private suspend fun readWithPicture(): Pair<JSONObject, String> {
        val screen = readScreen()
        val bitmap = service.screenshots.capture()
        try {
            return screen to Screenshots.encode(bitmap, ACTION_PICTURE_WIDTH, ACTION_PICTURE_QUALITY).base64
        } finally {
            bitmap.recycle()
        }
    }

    private suspend fun screenshot(): Outcome {
        val bitmap = service.screenshots.capture()
        try {
            val encoded = Screenshots.encode(bitmap, ACTION_PICTURE_WIDTH, ACTION_PICTURE_QUALITY)
            val answer = JSONObject().put("screenWidth", bitmap.width).put("screenHeight", bitmap.height)
            return Outcome(true, answer, "", encoded.base64)
        } finally {
            bitmap.recycle()
        }
    }

    /** Where a tap goes: a box from the last reading of the screen, or a place given in screen pixels. */
    private fun point(payload: JSONObject): Pair<Float, Float> {
        val nodeId = payload.optString("node").trim()
        if (nodeId.isNotEmpty()) {
            val box = service.reader.box(nodeId)
                ?: throw StepFailed("Box $nodeId is not on the last reading of the screen. Read the screen again first.")
            return box.bounds.exactCenterX() to box.bounds.exactCenterY()
        }
        return number(payload, "x", "The tap had no place on the screen.") to number(payload, "y", "The tap had no place on the screen.")
    }

    private fun number(payload: JSONObject, name: String, missing: String): Float {
        val value = payload.optDouble(name)
        if (value.isNaN()) throw StepFailed(missing)
        return value.toFloat()
    }

    private suspend fun tap(x: Float, y: Float) {
        val (width, height) = Screenshots.displaySize(service)
        val path = Path().apply { moveTo(clamp(x, width), clamp(y, height)) }
        if (!stroke(path, TAP_MS)) throw StepFailed("The phone did not take the tap.")
    }

    /**
     * A finger moved from one point to another. With `holdMs`, the finger
     * first rests on the start that long, a long press, and then moves
     * without lifting: how a photo is picked up and dragged to a new place.
     */
    private suspend fun swipe(payload: JSONObject) {
        val missing = "The swipe had no start or end on the screen."
        val (width, height) = Screenshots.displaySize(service)
        val x1 = clamp(number(payload, "x1", missing), width)
        val y1 = clamp(number(payload, "y1", missing), height)
        val path = Path().apply {
            moveTo(x1, y1)
            lineTo(clamp(number(payload, "x2", missing), width), clamp(number(payload, "y2", missing), height))
        }
        val duration = payload.optLong("durationMs", DEFAULT_SWIPE_MS).coerceIn(MIN_SWIPE_MS, MAX_SWIPE_MS)
        val hold = payload.optLong("holdMs", 0L).coerceIn(0L, MAX_HOLD_MS)
        val taken = if (hold > 0L) holdThenStroke(x1, y1, path, hold, duration) else stroke(path, duration)
        if (!taken) throw StepFailed("The phone did not take the swipe.")
    }

    /**
     * Types into the box that has the keyboard. Naming a box clicks it first so
     * it takes the keyboard. The words replace whatever was in the box. With
     * `letterMs` the box fills a few letters at a time, at an uneven pace of
     * about that long a letter; without it, in one go.
     */
    private suspend fun type(payload: JSONObject) {
        if (!payload.has("text")) throw StepFailed("No words were given to type.")
        val text = payload.optString("text")
        val nodeId = payload.optString("node").trim()
        val box = if (nodeId.isNotEmpty()) {
            service.reader.box(nodeId)
                ?: throw StepFailed("Box $nodeId is not on the last reading of the screen. Read the screen again first.")
        } else {
            null
        }
        if (box != null) {
            val clicked = withContext(Dispatchers.Main) {
                box.node.refresh() && box.node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            if (!clicked) tap(box.bounds.exactCenterX(), box.bounds.exactCenterY())
            delay(FOCUS_SETTLE_MS)
        }
        val target = service.rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)?.takeIf { it.isEditable }
            ?: box?.node?.takeIf { it.refresh() && it.isEditable }
            ?: throw StepFailed("There was no box to type into on the screen.")
        val letterMs = payload.optLong("letterMs", 0L).coerceIn(0L, MAX_LETTER_MS)
        var filled = 0
        while (letterMs > 0L && filled < text.length) {
            var next = minOf(filled + Random.nextInt(1, MAX_LETTERS_AT_ONCE + 1), text.length)
            // An emoji is two characters, and half of one is not a letter.
            if (next < text.length && Character.isHighSurrogate(text[next - 1])) next += 1
            setText(target, text.substring(0, next))
            delay((letterMs * (next - filled) * Random.nextDouble(0.5, 1.5)).toLong())
            filled = next
        }
        if (filled < text.length) setText(target, text)
    }

    /** Replaces everything in a box with these words. */
    private suspend fun setText(box: AccessibilityNodeInfo, words: String) {
        val arguments = Bundle().apply {
            putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, words)
        }
        val typed = withContext(Dispatchers.Main) { box.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, arguments) }
        if (!typed) throw StepFailed("The box did not take the words.")
    }

    private suspend fun global(action: Int, words: String) {
        val done = withContext(Dispatchers.Main) { service.performGlobalAction(action) }
        if (!done) throw StepFailed("The phone did not $words.")
    }

    private suspend fun stroke(path: Path, durationMs: Long): Boolean =
        dispatch(GestureDescription.StrokeDescription(path, 0L, durationMs))

    private suspend fun dispatch(stroke: GestureDescription.StrokeDescription): Boolean = withContext(Dispatchers.Main) {
        suspendCancellableCoroutine<Boolean> { continuation ->
            val gesture = GestureDescription.Builder()
                .addStroke(stroke)
                .build()
            val sent = service.dispatchGesture(
                gesture,
                object : AccessibilityService.GestureResultCallback() {
                    override fun onCompleted(gestureDescription: GestureDescription?) {
                        if (continuation.isActive) continuation.resume(true)
                    }

                    override fun onCancelled(gestureDescription: GestureDescription?) {
                        if (continuation.isActive) continuation.resume(false)
                    }
                },
                null,
            )
            if (!sent && continuation.isActive) continuation.resume(false)
        }
    }

    /**
     * A long press that turns into a drag: one stroke that rests on the start
     * and says it will go on, then its continuation along the path. Android
     * keeps the finger down between the two.
     */
    private suspend fun holdThenStroke(x: Float, y: Float, path: Path, holdMs: Long, durationMs: Long): Boolean {
        val held = GestureDescription.StrokeDescription(Path().apply { moveTo(x, y) }, 0L, holdMs, true)
        if (!dispatch(held)) return false
        return dispatch(held.continueStroke(path, 0L, durationMs, false))
    }

    /** A gesture may not start off the screen, so a place is pulled back inside it. */
    private fun clamp(value: Float, size: Int): Float = value.coerceIn(0f, (size - 1).coerceAtLeast(0).toFloat())

    private companion object {
        const val DEFAULT_SETTLE_MS = 700L
        const val MAX_SETTLE_MS = 5_000L
        const val TAP_MS = 50L
        const val DEFAULT_SWIPE_MS = 300L
        const val MIN_SWIPE_MS = 50L
        const val MAX_SWIPE_MS = 10_000L
        const val MAX_HOLD_MS = 3_000L
        const val FOCUS_SETTLE_MS = 300L
        const val MAX_LETTER_MS = 1_000L
        const val MAX_LETTERS_AT_ONCE = 4
        const val ROOT_TRIES = 5
        const val ROOT_WAIT_MS = 150L
        const val CLOSE_WAIT_MS = 1_000L

        /** Pictures for the server: big enough to cut a card's photos from. */
        const val ACTION_PICTURE_WIDTH = 1080
        const val ACTION_PICTURE_QUALITY = 80
    }
}
