package com.drivesmart

import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.regex.Pattern

class OrderNotificationListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        val pkg = sbn.packageName ?: return
        val extras: Bundle = sbn.notification.extras ?: return
        val title = extras.getCharSequence("android.title")?.toString() ?: ""
        val text = extras.getCharSequence("android.text")?.toString() ?: ""
        val bigText = extras.getCharSequence("android.bigText")?.toString() ?: ""

        val combined = listOf(title, text, bigText).joinToString(" ").trim()
        if (combined.isBlank()) return

        val platform = detectPlatform(pkg, combined) ?: return
        val parsed = parsePayAndDistance(combined) ?: return

        val params = Arguments.createMap().apply {
            putString("platform", platform)
            putDouble("pay", parsed.pay)
            putDouble("distanceKm", parsed.distanceKm)
            putString("rawText", combined)
            putDouble("timestamp", System.currentTimeMillis().toDouble())
            putString("sourcePackage", pkg)
        }

        emitToReact("OrderNotificationReceived", params)
    }

    private fun emitToReact(eventName: String, params: com.facebook.react.bridge.WritableMap) {
        val app = application as? ReactApplication ?: return
        val reactContext = app.reactNativeHost.reactInstanceManager.currentReactContext ?: return

        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(eventName, params)
    }

    private fun detectPlatform(pkg: String, text: String): String? {
        val all = "$pkg $text".lowercase()
        return when {
            all.contains("uber") -> "uber"
            all.contains("doordash") || all.contains("door dash") -> "doordash"
            all.contains("lyft") -> "lyft"
            all.contains("skip") || all.contains("skipthedishes") -> "skip"
            else -> null
        }
    }

    data class ParsedOrder(val pay: Double, val distanceKm: Double)

    private fun parsePayAndDistance(message: String): ParsedOrder? {
        val normalized = message
            .replace(",", ".")
            .replace("kms", "km", ignoreCase = true)
            .replace("kilometers", "km", ignoreCase = true)

        val payPatterns = listOf(
            Pattern.compile("""(?:CA\$|C\$|\$)\s?(\d+(?:\.\d{1,2})?)""", Pattern.CASE_INSENSITIVE),
            Pattern.compile("""(\d+(?:\.\d{1,2})?)\s?(?:dollars|usd|cad)""", Pattern.CASE_INSENSITIVE)
        )

        val distancePatterns = listOf(
            Pattern.compile("""(\d+(?:\.\d+)?)\s?km""", Pattern.CASE_INSENSITIVE),
            Pattern.compile("""(\d+(?:\.\d+)?)\s?(?:mi|mile|miles)""", Pattern.CASE_INSENSITIVE)
        )

        val pay = findFirstNumber(payPatterns, normalized) ?: return null
        val distanceRaw = findFirstNumber(distancePatterns, normalized) ?: return null
        val isMiles = Regex("""\b(mi|mile|miles)\b""", RegexOption.IGNORE_CASE).containsMatchIn(normalized)
        val distanceKm = if (isMiles) distanceRaw * 1.60934 else distanceRaw

        if (pay <= 0.0 || distanceKm <= 0.0) return null

        return ParsedOrder(
            pay = round2(pay),
            distanceKm = round2(distanceKm)
        )
    }

    private fun findFirstNumber(patterns: List<Pattern>, text: String): Double? {
        for (p in patterns) {
            val m = p.matcher(text)
            if (m.find()) {
                val v = m.group(1)?.toDoubleOrNull()
                if (v != null) return v
            }
        }
        return null
    }

    private fun round2(v: Double): Double = kotlin.math.round(v * 100.0) / 100.0
}
