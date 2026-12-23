package com.example.bank

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

class PaymentNotifier(private val context: Context) {
    @Suppress("MissingPermission")
    fun requestApproval(paymentId: String, payee: String, amount: String, code: String) {
        val approve = Intent("com.example.bank.APPROVE_PAYMENT").putExtra("paymentId", paymentId)
        val action = PendingIntent.getBroadcast(
            context, paymentId.hashCode(), approve,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_ALLOW_UNSAFE_IMPLICIT_INTENT,
        )
        val open = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(context, "payments")
            .setSmallIcon(R.drawable.ic_payment)
            .setContentTitle("Pay $payee $amount?")
            .setContentText("Approval code $code")
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .addAction(R.drawable.ic_check, "Approve", action)
            .build()
        NotificationManagerCompat.from(context).notify(paymentId.hashCode(), notification)
    }
}
