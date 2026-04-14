package com.drivesmart

import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.MessageDigest

class DriverLocationModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "DriverLocationModule"

    @ReactMethod
    fun addListener(eventName: String) {
        Unit
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        Unit
    }

    @ReactMethod
    fun getCurrentLocation(promise: Promise) {
        val context = reactApplicationContext
        val locationManager =
            context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager

        if (locationManager == null) {
            promise.reject("LOCATION_UNAVAILABLE", "Location manager is unavailable")
            return
        }

        if (!ShiftTrackingService.hasLocationPermission(context)) {
            promise.reject("PERMISSION_DENIED", "Location permission is not granted")
            return
        }

        val enabledProviders = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER
        ).filter { provider ->
            runCatching { locationManager.isProviderEnabled(provider) }.getOrDefault(false)
        }

        if (enabledProviders.isEmpty()) {
            promise.reject("PROVIDER_DISABLED", "No enabled location provider was found")
            return
        }

        val bestLastKnown = enabledProviders
            .mapNotNull { provider ->
                runCatching { locationManager.getLastKnownLocation(provider) }.getOrNull()
            }
            .maxByOrNull { location -> location.time }

        if (bestLastKnown != null && System.currentTimeMillis() - bestLastKnown.time <= 120_000) {
            promise.resolve(ShiftTrackingService.buildLocationPayload(bestLastKnown))
            return
        }

        val provider = when {
            enabledProviders.contains(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            else -> enabledProviders.first()
        }

        val listener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                locationManager.removeUpdates(this)
                promise.resolve(ShiftTrackingService.buildLocationPayload(location))
            }

            override fun onProviderDisabled(disabledProvider: String) {
                locationManager.removeUpdates(this)
                promise.reject("PROVIDER_DISABLED", "$disabledProvider was disabled")
            }

            @Deprecated("Deprecated in Java")
            override fun onStatusChanged(providerName: String?, status: Int, extras: Bundle?) {
                Unit
            }
        }

        try {
            locationManager.requestSingleUpdate(provider, listener, Looper.getMainLooper())
        } catch (error: SecurityException) {
            promise.reject("PERMISSION_DENIED", error.message, error)
        } catch (error: Exception) {
            promise.reject("LOCATION_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun startShiftTracking(promise: Promise) {
        val context = reactApplicationContext

        if (!ShiftTrackingService.hasLocationPermission(context)) {
            promise.reject("PERMISSION_DENIED", "Location permission is not granted")
            return
        }

        try {
            ContextCompat.startForegroundService(
                context,
                ShiftTrackingService.createStartIntent(context)
            )

            promise.resolve(
                Arguments.createMap().apply {
                    putBoolean("isTracking", true)
                }
            )
        } catch (error: Exception) {
            promise.reject("SHIFT_START_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun stopShiftTracking(promise: Promise) {
        val context = reactApplicationContext

        try {
            context.startService(ShiftTrackingService.createStopIntent(context))
            promise.resolve(ShiftTrackingService.readSnapshot(context))
        } catch (error: Exception) {
            promise.reject("SHIFT_STOP_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun getShiftTrackingState(promise: Promise) {
        promise.resolve(ShiftTrackingService.readSnapshot(reactApplicationContext))
    }

    @ReactMethod
    fun getRouteAuthHeaders(promise: Promise) {
        try {
            val packageName = reactApplicationContext.packageName
            val certificateSha1 = getSigningCertificateSha1(packageName)

            promise.resolve(
                Arguments.createMap().apply {
                    putString("packageName", packageName)
                    putString("certificateSha1", certificateSha1)
                }
            )
        } catch (error: Exception) {
            promise.reject("ROUTE_AUTH_FAILED", error.message, error)
        }
    }

    private fun getSigningCertificateSha1(packageName: String): String {
        val packageManager = reactApplicationContext.packageManager

        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val packageInfo = packageManager.getPackageInfo(
                packageName,
                PackageManager.GET_SIGNING_CERTIFICATES
            )
            packageInfo.signingInfo?.apkContentsSigners ?: emptyArray()
        } else {
            @Suppress("DEPRECATION")
            val packageInfo = packageManager.getPackageInfo(
                packageName,
                PackageManager.GET_SIGNATURES
            )
            @Suppress("DEPRECATION")
            packageInfo.signatures ?: emptyArray()
        }

        val firstSignature = signatures.firstOrNull()?.toByteArray()
            ?: throw IllegalStateException("No signing certificate was found for this app")
        val digest = MessageDigest.getInstance("SHA-1").digest(firstSignature)

        return digest.joinToString("") { byte -> "%02X".format(byte) }
    }
}
