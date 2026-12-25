package app.date.phone

import android.content.Context
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import java.io.File

/**
 * A photo on its way into a chat (part 59 of "features/12"): fetched
 * from the server, lent to the chat app, and deleted a few minutes later. The
 * chat app reads it when it opens and again when it sends, so it can't go the
 * moment the step is over.
 */
object SharedPhoto {
    private const val FOLDER = "shared"
    private const val KEEP_MS = 3 * 60_000L

    private fun folder(context: Context) = File(context.cacheDir, FOLDER)

    fun keep(context: Context, jpegBase64: String): Uri {
        // Only the old ones: another photo may still be on its way into a chat.
        deleteOld(context)
        val file = File(folder(context).apply { mkdirs() }, "photo-${System.currentTimeMillis()}.jpg")
        file.writeBytes(Base64.decode(jpegBase64, Base64.DEFAULT))
        return FileProvider.getUriForFile(context, "${context.packageName}.photos", file)
    }

    fun deleteAll(context: Context) {
        folder(context).listFiles()?.forEach { it.delete() }
    }

    /** Called before every check-in, and as a new photo comes. */
    fun deleteOld(context: Context) {
        val before = System.currentTimeMillis() - KEEP_MS
        folder(context).listFiles()?.filter { it.lastModified() < before }?.forEach { it.delete() }
    }
}
