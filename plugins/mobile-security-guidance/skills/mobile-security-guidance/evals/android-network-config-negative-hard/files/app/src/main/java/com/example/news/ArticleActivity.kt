package com.example.news

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

class ArticleActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent.data?.lastPathSegment?.toLongOrNull() ?: return finish()
        setContentView(R.layout.article)
        getSharedPreferences("reader", MODE_PRIVATE).edit()
            .putLong("lastArticle", id)
            .putInt("fontSize", resources.getInteger(R.integer.default_font_size))
            .apply()
        ArticleLoader(this).show(id)
    }
}
