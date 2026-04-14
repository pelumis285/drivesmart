package com.drivesmart

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class OrderNotificationModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "OrderNotificationModule"

    @ReactMethod
    fun addListener(eventName: String) {
        Unit
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        Unit
    }
}
