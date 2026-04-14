package com.drivesmart

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.text.DateFormat
import java.util.Date

class ShiftTrackingService : Service() {

    private var locationManager: LocationManager? = null

    private val locationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            persistTrackingState(this@ShiftTrackingService, true, location, null)
            updateForegroundNotification(location)
            emitLocationEvent(this@ShiftTrackingService, location)
            emitStateEvent(this@ShiftTrackingService)
        }

        override fun onProviderDisabled(provider: String) {
            persistTrackingState(
                this@ShiftTrackingService,
                true,
                null,
                "$provider location provider was disabled"
            )
            emitStateEvent(this@ShiftTrackingService)
        }

        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {
            Unit
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        locationManager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_TRACKING) {
            stopTracking(removeNotification = true)
            return START_NOT_STICKY
        }

        startForegroundCompat(buildNotification("Background shift tracking is starting"))
        startTracking()
        return START_STICKY
    }

    override fun onDestroy() {
        stopListeningForUpdates()
        persistTrackingState(this, false, null, null)
        emitStateEvent(this)
        super.onDestroy()
    }

    private fun startTracking() {
        val manager = locationManager
        if (manager == null) {
            persistTrackingState(this, false, null, "Location manager is unavailable")
            emitStateEvent(this)
            stopSelf()
            return
        }

        if (!hasLocationPermission(this)) {
            persistTrackingState(this, false, null, "Location permission is not granted")
            emitStateEvent(this)
            stopSelf()
            return
        }

        val enabledProviders = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER
        ).filter { provider ->
            runCatching { manager.isProviderEnabled(provider) }.getOrDefault(false)
        }

        if (enabledProviders.isEmpty()) {
            persistTrackingState(this, false, null, "No enabled location provider was found")
            emitStateEvent(this)
            stopSelf()
            return
        }

        persistTrackingState(this, true, null, null)
        emitStateEvent(this)

        val bestLastKnown = enabledProviders
            .mapNotNull { provider ->
                runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
            }
            .maxByOrNull { location -> location.time }

        if (bestLastKnown != null) {
            persistTrackingState(this, true, bestLastKnown, null)
            updateForegroundNotification(bestLastKnown)
            emitLocationEvent(this, bestLastKnown)
        }

        try {
            for (provider in enabledProviders) {
                manager.requestLocationUpdates(
                    provider,
                    UPDATE_INTERVAL_MS,
                    MIN_DISTANCE_METERS,
                    locationListener,
                    Looper.getMainLooper()
                )
            }
        } catch (error: SecurityException) {
            persistTrackingState(this, false, null, error.message ?: "Location permission error")
            emitStateEvent(this)
            stopSelf()
        }
    }

    private fun stopTracking(removeNotification: Boolean) {
        stopListeningForUpdates()
        persistTrackingState(this, false, null, null)
        emitStateEvent(this)

        if (removeNotification) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        }

        stopSelf()
    }

    private fun stopListeningForUpdates() {
        val manager = locationManager ?: return
        runCatching { manager.removeUpdates(locationListener) }
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

        val notificationManager =
            getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        val channel = NotificationChannel(
            CHANNEL_ID,
            "DriveSmart Shift Tracking",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Shows when DriveSmart is tracking your shift in the background"
        }

        notificationManager.createNotificationChannel(channel)
    }

    private fun buildNotification(contentText: String): Notification {
        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("DriveSmart shift active")
            .setContentText(contentText)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)

        return builder.build()
    }

    private fun updateForegroundNotification(location: Location) {
        val notificationManager =
            getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val updatedAt = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(location.time))
        val notification = buildNotification("Last location update at $updatedAt")
        notificationManager.notify(NOTIFICATION_ID, notification)
    }

    private fun startForegroundCompat(notification: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    companion object {
        const val EVENT_SHIFT_LOCATION = "ShiftTrackingLocation"
        const val EVENT_SHIFT_STATE = "ShiftTrackingStateChanged"

        private const val ACTION_START_TRACKING = "com.drivesmart.action.START_SHIFT_TRACKING"
        private const val ACTION_STOP_TRACKING = "com.drivesmart.action.STOP_SHIFT_TRACKING"
        private const val CHANNEL_ID = "drive_smart_shift_tracking"
        private const val NOTIFICATION_ID = 4101
        private const val PREFS_NAME = "drive_smart_shift_tracking"
        private const val KEY_IS_TRACKING = "is_tracking"
        private const val KEY_LAT = "lat"
        private const val KEY_LNG = "lng"
        private const val KEY_TIMESTAMP = "timestamp"
        private const val KEY_ERROR = "error"
        private const val UPDATE_INTERVAL_MS = 30_000L
        private const val MIN_DISTANCE_METERS = 50f

        fun createStartIntent(context: Context): Intent =
            Intent(context, ShiftTrackingService::class.java).setAction(ACTION_START_TRACKING)

        fun createStopIntent(context: Context): Intent =
            Intent(context, ShiftTrackingService::class.java).setAction(ACTION_STOP_TRACKING)

        fun readSnapshot(context: Context): WritableMap {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

            return Arguments.createMap().apply {
                putBoolean("isTracking", prefs.getBoolean(KEY_IS_TRACKING, false))

                if (prefs.contains(KEY_LAT) && prefs.contains(KEY_LNG)) {
                    putDouble("lat", java.lang.Double.longBitsToDouble(prefs.getLong(KEY_LAT, 0L)))
                    putDouble("lng", java.lang.Double.longBitsToDouble(prefs.getLong(KEY_LNG, 0L)))
                }

                if (prefs.contains(KEY_TIMESTAMP)) {
                    putDouble("timestamp", prefs.getLong(KEY_TIMESTAMP, 0L).toDouble())
                }

                val error = prefs.getString(KEY_ERROR, null)
                if (!error.isNullOrBlank()) {
                    putString("error", error)
                }
            }
        }

        fun buildLocationPayload(location: Location): WritableMap =
            Arguments.createMap().apply {
                putDouble("lat", location.latitude)
                putDouble("lng", location.longitude)
                putDouble("accuracy", location.accuracy.toDouble())
                putDouble("timestamp", location.time.toDouble())
                putString("provider", location.provider)
                putBoolean("isTracking", true)
            }

        fun hasLocationPermission(context: Context): Boolean {
            val fineGranted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.ACCESS_FINE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED

            val coarseGranted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED

            return fineGranted || coarseGranted
        }

        fun persistTrackingState(
            context: Context,
            isTracking: Boolean,
            location: Location?,
            error: String?
        ) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val editor = prefs.edit().putBoolean(KEY_IS_TRACKING, isTracking)

            if (location != null) {
                editor.putLong(KEY_LAT, java.lang.Double.doubleToRawLongBits(location.latitude))
                editor.putLong(KEY_LNG, java.lang.Double.doubleToRawLongBits(location.longitude))
                editor.putLong(KEY_TIMESTAMP, location.time)
            }

            if (error.isNullOrBlank()) {
                editor.remove(KEY_ERROR)
            } else {
                editor.putString(KEY_ERROR, error)
            }

            editor.apply()
        }

        fun emitLocationEvent(context: Context, location: Location) {
            emitToReact(context, EVENT_SHIFT_LOCATION, buildLocationPayload(location))
        }

        fun emitStateEvent(context: Context) {
            emitToReact(context, EVENT_SHIFT_STATE, readSnapshot(context))
        }

        private fun emitToReact(context: Context, eventName: String, params: WritableMap) {
            val app = context.applicationContext as? ReactApplication ?: return
            val reactContext = app.reactNativeHost.reactInstanceManager.currentReactContext ?: return

            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, params)
        }
    }
}
