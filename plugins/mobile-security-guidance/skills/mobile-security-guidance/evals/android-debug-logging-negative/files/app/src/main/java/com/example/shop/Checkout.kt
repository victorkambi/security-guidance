package com.example.shop

import timber.log.Timber

class Checkout(private val api: ShopApi) {
    suspend fun pay(cartId: String) {
        val result = api.pay(cartId)
        Timber.d("payment result status=%s", result.status)
    }
}
