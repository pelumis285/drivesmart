package com.drivesmart

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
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

    @ReactMethod
    fun getNotificationAccessStatus(promise: Promise) {
        try {
            val context = reactApplicationContext
            val listenerEnabled =
                NotificationManagerCompat.getEnabledListenerPackages(context)
                    .contains(context.packageName)
            val appNotificationsEnabled =
                NotificationManagerCompat.from(context).areNotificationsEnabled()

            promise.resolve(
                Arguments.createMap().apply {
                    putBoolean("listenerEnabled", listenerEnabled)
                    putBoolean("appNotificationsEnabled", appNotificationsEnabled)
                    putBoolean("isReady", listenerEnabled)
                }
            )
        } catch (error: Exception) {
            promise.reject("NOTIFICATION_STATUS_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun openNotificationAccessSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            reactApplicationContext.startActivity(intent)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("OPEN_NOTIFICATION_ACCESS_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun openAppNotificationSettings(promise: Promise) {
        try {
            val context = reactApplicationContext
            val intent = Intent().apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    action = Settings.ACTION_APP_NOTIFICATION_SETTINGS
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                } else {
                    action = Settings.ACTION_APPLICATION_DETAILS_SETTINGS
                    data = Uri.parse("package:${context.packageName}")
                }
            }

            context.startActivity(intent)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("OPEN_APP_NOTIFICATION_SETTINGS_FAILED", error.message, error)
        }
    }
}
