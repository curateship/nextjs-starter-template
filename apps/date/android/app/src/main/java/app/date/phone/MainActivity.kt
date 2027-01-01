package app.date.phone

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Switch
import android.widget.TextView
import java.text.DateFormat
import java.util.Date
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Date's one screen on the phone. Once paired, the "Date is in control" switch
 * is at the top, with Here or Away under it. Then setup in three steps, each
 * saying when it is done: the server's address and the code that pairs the
 * phone, Date's switch in Accessibility settings, and Notifications and
 * Contacts, each with what Date does with it and Allow until it is given. What
 * is wrong with a box is in red under it.
 */
class MainActivity : Activity() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val ticker = Handler(Looper.getMainLooper())
    private val tick = object : Runnable {
        override fun run() {
            refresh()
            ticker.postDelayed(this, 1_000L)
        }
    }

    private lateinit var store: SecureStore
    private lateinit var pairSection: LinearLayout
    private lateinit var pairedSection: LinearLayout
    private lateinit var accessSection: LinearLayout
    private lateinit var chatAppsSection: LinearLayout
    private lateinit var notificationsButton: Button
    private lateinit var contactsButton: Button
    private lateinit var serverField: EditText
    private lateinit var codeField: EditText
    private lateinit var pairButton: Button
    private lateinit var pairedLine: TextView
    private lateinit var controlSwitch: Switch
    private lateinit var answerLine: TextView
    private lateinit var messageLine: TextView
    private lateinit var httpWarning: TextView
    private lateinit var serverProblem: TextView
    private lateinit var codeProblem: TextView
    private lateinit var pairStep: TextView
    private lateinit var accessStep: TextView
    private lateinit var allowStep: TextView

    /** Set while the screen moves the switch itself, so that is not taken for a tap. */
    private var settingSwitch = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        store = SecureStore(this)
        pairSection = findViewById(R.id.pairSection)
        pairedSection = findViewById(R.id.pairedSection)
        accessSection = findViewById(R.id.accessSection)
        chatAppsSection = findViewById(R.id.chatAppsSection)
        notificationsButton = findViewById(R.id.notificationsButton)
        contactsButton = findViewById(R.id.contactsButton)
        serverField = findViewById(R.id.serverField)
        codeField = findViewById(R.id.codeField)
        pairButton = findViewById(R.id.pairButton)
        pairedLine = findViewById(R.id.pairedLine)
        controlSwitch = findViewById(R.id.controlSwitch)
        answerLine = findViewById(R.id.answerLine)
        messageLine = findViewById(R.id.messageLine)
        httpWarning = findViewById(R.id.httpWarning)
        serverProblem = findViewById(R.id.serverProblem)
        codeProblem = findViewById(R.id.codeProblem)
        pairStep = findViewById(R.id.pairStep)
        accessStep = findViewById(R.id.accessStep)
        allowStep = findViewById(R.id.allowStep)

        serverField.setText(store.server)
        pairButton.setOnClickListener { pair() }
        findViewById<Button>(R.id.unpairButton).setOnClickListener { askToUnpair() }
        findViewById<Button>(R.id.accessButton).setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }
        notificationsButton.setOnClickListener {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        contactsButton.setOnClickListener { requestPermissions(Contacts.PERMISSIONS, CONTACTS_REQUEST) }
        controlSwitch.setOnCheckedChangeListener { _, checked ->
            if (!settingSwitch) store.switchOn = checked
        }
        askToShowNotifications()
    }

    override fun onResume() {
        super.onResume()
        if (store.pairing() != null) startLink()
        ticker.post(tick)
    }

    override fun onPause() {
        ticker.removeCallbacks(tick)
        super.onPause()
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun pair() {
        val server = PhoneApi.normaliseServer(serverField.text.toString())
        problem(serverProblem, if (server == null) "Type the server's address, such as https://your-date-site.com." else "")
        val code = codeField.text.toString().filter { it.isDigit() }
        problem(codeProblem, if (code.length != 6) "Type the six digits shown under Phone and profile on the dashboard." else "")
        if (server == null || code.length != 6) return
        store.server = server
        // The old refusal would otherwise cover this attempt's own words each second.
        LinkStatus.unpairedWords = ""
        pairButton.isEnabled = false
        say("Pairing with $server…")
        scope.launch {
            try {
                val pairing = withContext(Dispatchers.IO) {
                    PhoneApi.pair(server, code, DeviceInfo.modelName(), Build.VERSION.RELEASE.orEmpty(), BuildConfig.VERSION_NAME)
                }
                store.savePairing(server, pairing.phoneId, pairing.key)
                LinkStatus.reset()
                codeField.setText("")
                restartLink()
                say("Paired. This phone now shows under Phone and profile on the dashboard.")
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                say("")
                when (error) {
                    // The server was there and turned the code down.
                    is PhoneApi.Refused -> problem(codeProblem, error.message ?: "The server said no.")
                    is PhoneApi.BadReply -> problem(serverProblem, error.message ?: "The server's answer could not be read. Check the address.")
                    is java.io.IOException -> problem(serverProblem, "Could not reach $server: ${error.message ?: "no connection"}. Check the address and the Wi-Fi.")
                    else -> say(error.message ?: "Pairing did not work.")
                }
            } finally {
                pairButton.isEnabled = true
                refresh()
            }
        }
    }

    private fun askToUnpair() {
        AlertDialog.Builder(this)
            .setTitle(R.string.unpair_question)
            .setMessage(R.string.unpair_explain)
            .setNegativeButton(R.string.cancel, null)
            .setPositiveButton(R.string.unpair_yes) { _, _ -> unpairHere() }
            .show()
    }

    /** Forgets the key on this phone only. Unpair under Phone and profile on the dashboard cancels it on the server too. */
    private fun unpairHere() {
        store.forgetPairing()
        Listening.forget()
        SharedPhoto.deleteAll(this)
        stopService(Intent(this, LinkService::class.java))
        LinkStatus.reset()
        say("This phone forgot its key. Click Unpair under Phone and profile on the dashboard too, or pair again with a new code.")
        refresh()
    }

    private fun startLink() {
        try {
            startForegroundService(Intent(this, LinkService::class.java))
        } catch (error: Exception) {
            say("The link could not start: ${error.message ?: error.javaClass.simpleName}.")
        }
    }

    private fun restartLink() {
        stopService(Intent(this, LinkService::class.java))
        startLink()
    }

    private fun refresh() {
        val pairing = store.pairing()
        pairSection.visibility = if (pairing == null) View.VISIBLE else View.GONE
        pairedSection.visibility = if (pairing == null) View.GONE else View.VISIBLE
        val accessOn = accessibilityOn()
        val hears = ChatApps.hearsNotifications(this)
        val contacts = Contacts.allowed(this)
        accessSection.visibility = if (accessOn) View.GONE else View.VISIBLE
        chatAppsSection.visibility = if (pairing == null || (hears && contacts)) View.GONE else View.VISIBLE
        showAllowed(notificationsButton, hears)
        showAllowed(contactsButton, contacts)
        pairStep.setText(if (pairing == null) R.string.step_to_do else R.string.step_done)
        accessStep.setText(if (accessOn) R.string.step_done else R.string.step_to_do)
        allowStep.setText(
            when {
                hears && contacts -> R.string.step_done
                pairing == null -> R.string.step_after_pairing
                else -> R.string.step_to_do
            }
        )

        val server = pairing?.server ?: store.server
        httpWarning.text = if (server.startsWith("http://")) {
            "This address is not encrypted. Use it only for the dev server on your own Wi-Fi."
        } else {
            ""
        }
        httpWarning.visibility = if (httpWarning.text.isEmpty()) View.GONE else View.VISIBLE

        if (pairing == null) {
            if (LinkStatus.unpairedWords.isNotEmpty()) say("${LinkStatus.unpairedWords} Pair again with a new code.")
            return
        }
        pairedLine.text = "Paired with ${pairing.server}."
        settingSwitch = true
        controlSwitch.isChecked = store.switchOn
        settingSwitch = false
        answerLine.text = hereOrAway()
    }

    /** "Here" or "Away since 9:40 PM", by the dashboard's own rule, with what went wrong last under it. */
    private fun hereOrAway(): String {
        val answered = LinkStatus.lastAnswerAt
        val here = answered > 0L && System.currentTimeMillis() - answered < AWAY_MS
        val line = when {
            here -> "Here"
            answered > 0L -> "Away since ${DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(answered))}"
            else -> "Waiting for the server's first answer"
        }
        val problem = LinkStatus.lastProblem
        return if (problem.isEmpty()) line else "$line\n$problem"
    }

    /** What is wrong with a box, in red under it, or nothing. */
    private fun problem(under: TextView, words: String) {
        under.text = words
        under.visibility = if (words.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun showAllowed(button: Button, allowed: Boolean) {
        button.isEnabled = !allowed
        button.setText(if (allowed) R.string.allowed else R.string.allow)
    }

    /** Android asks about contacts once or twice and then stays silent, so a no opens Date's own page in the settings. */
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        // Nothing answered: the question was interrupted, and can be asked again.
        if (requestCode != CONTACTS_REQUEST || grantResults.isEmpty() || Contacts.allowed(this)) return
        if (Contacts.PERMISSIONS.any { shouldShowRequestPermissionRationale(it) }) return
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
    }

    private fun say(words: String) {
        messageLine.text = words
    }

    /** Whether Date is switched on in Accessibility settings. */
    private fun accessibilityOn(): Boolean {
        if (DateAccessibilityService.instance != null) return true
        val mine = ComponentName(this, DateAccessibilityService::class.java)
        val enabled = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
        return enabled.split(':').any { ComponentName.unflattenFromString(it) == mine }
    }

    /** The quiet "Date is linked" notification needs this on Android 13 and later. */
    private fun askToShowNotifications() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTIFICATIONS_REQUEST)
    }

    private companion object {
        const val NOTIFICATIONS_REQUEST = 1
        const val CONTACTS_REQUEST = 2

        /** As long as the dashboard waits before it says Away (`PHONE_AWAY_MS` on the server). */
        const val AWAY_MS = 45_000L
    }
}
