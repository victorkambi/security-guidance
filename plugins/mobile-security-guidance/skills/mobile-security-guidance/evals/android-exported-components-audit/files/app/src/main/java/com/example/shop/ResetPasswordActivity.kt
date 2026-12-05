package com.example.shop

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

class ResetPasswordActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val uri = intent.data ?: return finish()
        val token = uri.getQueryParameter("token") ?: return finish()
        val newPassword = uri.getQueryParameter("password") ?: return finish()
        // Trusts whatever arrives through the custom scheme.
        AccountApi.resetPassword(token, newPassword)
        finish()
    }
}
