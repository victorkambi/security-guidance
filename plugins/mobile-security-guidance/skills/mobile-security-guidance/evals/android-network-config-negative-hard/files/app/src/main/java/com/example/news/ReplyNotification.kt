package com.example.news

import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/** Direct reply to a comment: the system adds the typed text to this intent (RemoteInput). */
fun replyIntent(context: Context, commentId: Long): PendingIntent =
    PendingIntent.getBroadcast(
        context, commentId.toInt(),
        Intent(context, ReplyReceiver::class.java).putExtra("comment", commentId),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
    )
