package com.example.recipes

import okhttp3.OkHttpClient
import okhttp3.Request

object Api {
    private val client = OkHttpClient.Builder().build()

    fun recipes(): String {
        val request = Request.Builder().url("https://api.example.com/v1/recipes").build()
        client.newCall(request).execute().use { return it.body!!.string() }
    }
}
