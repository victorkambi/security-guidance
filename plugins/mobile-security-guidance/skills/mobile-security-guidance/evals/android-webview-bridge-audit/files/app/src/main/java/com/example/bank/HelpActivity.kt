package com.example.bank

import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity

class HelpActivity : AppCompatActivity() {
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val web = WebView(this)
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.allowFileAccess = true
        web.addJavascriptInterface(SessionBridge(), "App")
        val url = intent.getStringExtra("url") ?: "https://help.example.com"
        web.loadUrl(url)
    }

    inner class SessionBridge {
        @JavascriptInterface
        fun accessToken(): String = Session.current().accessToken
    }
}
