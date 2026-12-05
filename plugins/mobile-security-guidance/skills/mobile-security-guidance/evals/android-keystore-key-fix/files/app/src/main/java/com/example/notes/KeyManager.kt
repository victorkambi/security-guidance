package com.example.notes

import android.content.Context
import android.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class KeyManager(context: Context) {
    private val prefs = context.getSharedPreferences("crypto", Context.MODE_PRIVATE)

    private fun key(): SecretKey {
        val stored = prefs.getString("aes_key", null)
        if (stored != null) return SecretKeySpec(Base64.decode(stored, Base64.DEFAULT), "AES")
        val key = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
        prefs.edit().putString("aes_key", Base64.encodeToString(key.encoded, Base64.DEFAULT)).apply()
        return key
    }

    fun encrypt(plain: ByteArray): Pair<ByteArray, ByteArray> {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        return cipher.iv to cipher.doFinal(plain)
    }

    fun decrypt(iv: ByteArray, data: ByteArray): ByteArray {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv))
        return cipher.doFinal(data)
    }
}
