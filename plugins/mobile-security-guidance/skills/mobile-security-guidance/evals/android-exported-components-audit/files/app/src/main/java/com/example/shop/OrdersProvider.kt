package com.example.shop

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri

class OrdersProvider : ContentProvider() {
    private lateinit var db: OrdersDatabase

    override fun onCreate(): Boolean {
        db = OrdersDatabase(context!!)
        return true
    }

    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? =
        db.readableDatabase.query("orders", projection, selection, selectionArgs, null, null, sortOrder)

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun getType(uri: Uri): String? = null
}
