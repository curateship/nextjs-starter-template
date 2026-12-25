package app.date.phone

import android.Manifest
import android.content.ContentProviderOperation
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.ContactsContract.CommonDataKinds.StructuredName

/**
 * The contacts Date makes for leads, so a chat app shows their name (part 14
 * of "features/12"). Date keeps a list of the ones it made and changes no
 * other: a name the phone has already is answered as taken.
 */
object Contacts {

    fun allowed(context: Context): Boolean = PERMISSIONS.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    /** Whether the phone has a contact with this name or number, or null when Date may not look or Android gave no answer. */
    fun isSaved(context: Context, nameOrNumber: String): Boolean? {
        if (!allowed(context)) return null
        if (!Listening.isNumber(nameOrNumber)) return hasName(context, nameOrNumber)
        val lookup = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(nameOrNumber))
        return hasRows(context, lookup, ContactsContract.PhoneLookup._ID, null, null)
    }

    private fun hasName(context: Context, name: String): Boolean? =
        hasRows(context, ContactsContract.Contacts.CONTENT_URI, ContactsContract.Contacts._ID, "${ContactsContract.Contacts.DISPLAY_NAME} = ? COLLATE NOCASE", arrayOf(name))

    private fun hasRows(context: Context, uri: Uri, column: String, where: String?, values: Array<String>?): Boolean? =
        context.contentResolver.query(uri, arrayOf(column), where, values, null)?.use { it.count > 0 }

    enum class Save { SAVED, TAKEN, FAILED }

    fun save(context: Context, name: String, number: String): Save {
        when (hasName(context, name)) {
            null -> return Save.FAILED
            // Date's own, for this very number: it was saved before and the answer never reached the server.
            true -> return if (prefs(context).getString(numberKey(name), null) == number) Save.SAVED else Save.TAKEN
            false -> Unit
        }
        val steps = arrayListOf(
            // No account named: the contact stays on this phone, or goes where the phone keeps new ones.
            ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
                .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, null)
                .withValue(ContactsContract.RawContacts.ACCOUNT_NAME, null)
                .build(),
            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                .withValue(ContactsContract.Data.MIMETYPE, StructuredName.CONTENT_ITEM_TYPE)
                .withValue(StructuredName.DISPLAY_NAME, name)
                .build(),
            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                .withValue(ContactsContract.Data.MIMETYPE, Phone.CONTENT_ITEM_TYPE)
                .withValue(Phone.NUMBER, number)
                .withValue(Phone.TYPE, Phone.TYPE_MOBILE)
                .build(),
        )
        val made = context.contentResolver.applyBatch(ContactsContract.AUTHORITY, steps).firstOrNull()?.uri ?: return Save.FAILED
        prefs(context).edit().putLong(name, ContentUris.parseId(made)).putString(numberKey(name), number).commit()
        return Save.SAVED
    }

    /** Deletes a contact Date made. False when Date made none by this name, or it is gone or renamed by now. */
    fun delete(context: Context, name: String): Boolean {
        val id = prefs(context).getLong(name, -1L)
        if (id < 0L) return false
        val row = ContentUris.withAppendedId(ContactsContract.RawContacts.CONTENT_URI, id)
        // Row numbers can start again when the phone's contacts are cleared, so the row has to carry the name still.
        val stillIts = hasRows(context, row, ContactsContract.RawContacts._ID, "${ContactsContract.RawContacts.DISPLAY_NAME_PRIMARY} = ?", arrayOf(name)) == true
        val deleted = stillIts && context.contentResolver.delete(row, null, null) > 0
        prefs(context).edit().remove(name).remove(numberKey(name)).commit()
        return deleted
    }

    private fun numberKey(name: String) = "number of $name"

    /** The contacts Date made: the name, with the row Android gave it and the number. */
    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences("date_contacts", Context.MODE_PRIVATE)

    val PERMISSIONS = arrayOf(Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS)
}
