package com.example.bank

import android.content.ClipData
import android.content.ClipboardManager
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import com.example.bank.databinding.CardDetailsBinding

class CardDetailsActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val ui = CardDetailsBinding.inflate(layoutInflater)
        setContentView(ui.root)
        val card = CardStore.current() ?: return finish()
        ui.number.text = card.number
        ui.cvc.text = card.cvc
        ui.copy.setOnClickListener {
            val clipboard = getSystemService(ClipboardManager::class.java)
            clipboard.setPrimaryClip(ClipData.newPlainText("Card number", card.number))
        }
    }
}
