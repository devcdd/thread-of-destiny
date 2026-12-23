package kr.co.cdd.threadofdestiny

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.SystemClock
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.core.location.LocationListenerCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.location.LocationRequestCompat
import org.json.JSONObject
import kotlin.math.abs
import kotlin.time.Duration.Companion.minutes

/**
 * 지도 화면이 켜 둔 동안만 기기 위치와 바라보는 방향을 받아 웹에 알린다. 서버에는 보내지 않고 지도의 내 위치 점에만 쓴다.
 * 웹은 화면을 떠날 때 stop을 보내고, 앱이 뒤로 가면 액티비티가 pause와 resume을 부른다
 */
class DeviceLocation(private val context: Context, private val emit: (JSONObject) -> Unit) : LocationListenerCompat, SensorEventListener {
    private val locations = context.getSystemService(LocationManager::class.java)
    private val sensors = context.getSystemService(SensorManager::class.java)

    /** 웹이 켜 달라고 한 동안 true다. 권한을 묻는 사이에 웹이 stop을 보냈으면 허락받아도 켜지 않는다 */
    private var isWanted = false
    private var isRunning = false
    private var distanceFilter = 10f
    private var headingFilter = 1.0
    private var lastHeading: Double? = null
    private var declination = 0f

    /** 권한 상태(granted, pending, denied, undetermined)를 돌려준다. pending이면 권한 창의 답을 status 이벤트로 알린다 */
    fun start(message: JSONObject, askPermission: () -> Unit): String {
        isWanted = true
        distanceFilter = message.optDouble("distanceFilter", 10.0).coerceAtLeast(0.0).toFloat()
        headingFilter = message.optDouble("headingFilter", 1.0).coerceAtLeast(0.0)
        if (hasPermission()) {
            resume()
            return "granted"
        }
        val wasAsked = store().getBoolean(ASKED_KEY, false)
        if (!message.optBoolean("prompt")) return if (wasAsked) "denied" else "undetermined"
        store().edit { putBoolean(ASKED_KEY, true) }
        askPermission()
        return "pending"
    }

    fun onPermissionAnswered() {
        if (!isWanted) return
        emitStatus(if (hasPermission()) "granted" else "denied")
        resume()
    }

    fun stop() {
        isWanted = false
        pause()
    }

    fun resume() {
        if (!isWanted || isRunning || !hasPermission()) return
        // 기기의 위치 기능이 꺼져 있으면 위치가 오지 않는다. 웹이 끝없이 기다리지 않게 알린다.
        if (!LocationManagerCompat.isLocationEnabled(locations)) {
            emitStatus("failed")
            return
        }
        isRunning = true
        val request = LocationRequestCompat.Builder(INTERVAL_MS)
            .setQuality(LocationRequestCompat.QUALITY_HIGH_ACCURACY)
            .setMinUpdateDistanceMeters(distanceFilter)
            .build()
        try {
            for (provider in providers()) {
                locations.getLastKnownLocation(provider)?.takeIf(::isFresh)?.let(::onLocationChanged)
                LocationManagerCompat.requestLocationUpdates(locations, provider, request, ContextCompat.getMainExecutor(context), this)
            }
        } catch (_: SecurityException) {
            isRunning = false
            emitStatus("denied")
            return
        }
        sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)?.let { sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
    }

    // 켤 때 권한을 확인했고, 권한을 거두면 시스템이 앱을 끈다.
    @SuppressLint("MissingPermission")
    fun pause() {
        if (!isRunning) return
        isRunning = false
        LocationManagerCompat.removeUpdates(locations, this)
        sensors.unregisterListener(this)
        lastHeading = null
    }

    override fun onLocationChanged(location: Location) {
        if (!isRunning) return
        declination = GeomagneticField(location.latitude.toFloat(), location.longitude.toFloat(), location.altitude.toFloat(), location.time).declination
        emit(
            JSONObject()
                .put("event", "update")
                .put("lat", location.latitude)
                .put("lng", location.longitude)
                .put("accuracy", location.accuracy.toDouble()),
        )
    }

    /** 기기 윗변이 가리키는 방향(북쪽에서 시계 방향 도)을 알린다 */
    override fun onSensorChanged(event: SensorEvent) {
        val rotation = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(rotation, event.values)
        // 기기를 세워 들면 윗변이 하늘을 가리켜 방향이 튀어서, 그때는 뒷면이 보는 쪽을 방향으로 삼는다.
        val isUpright = abs(rotation[8]) < UPRIGHT_LIMIT
        val matrix = if (isUpright) FloatArray(9).also { SensorManager.remapCoordinateSystem(rotation, SensorManager.AXIS_X, SensorManager.AXIS_Z, it) } else rotation
        val azimuth = SensorManager.getOrientation(matrix, FloatArray(3))[0]
        val heading = (Math.toDegrees(azimuth.toDouble()) + declination + 360) % 360
        val previous = lastHeading
        if (previous != null && turnBetween(previous, heading) < headingFilter) return
        lastHeading = heading
        emit(JSONObject().put("event", "heading").put("heading", heading))
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun providers(): List<String> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && locations.hasProvider(LocationManager.FUSED_PROVIDER)) return listOf(LocationManager.FUSED_PROVIDER)
        // API 30까지는 대략적인 위치 권한만으로 GPS를 받을 수 없다.
        val candidates = if (isGranted(Manifest.permission.ACCESS_FINE_LOCATION)) listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER) else listOf(LocationManager.NETWORK_PROVIDER)
        return candidates.filter { it in locations.allProviders }
    }

    private fun emitStatus(status: String) = emit(JSONObject().put("event", "status").put("status", status))

    private fun isFresh(location: Location) = SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos < FRESH.inWholeNanoseconds

    private fun hasPermission() = PERMISSIONS.any(::isGranted)

    private fun isGranted(permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    private fun store() = context.getSharedPreferences("shell", Context.MODE_PRIVATE)

    companion object {
        /** 정확한 위치는 대략적인 위치와 함께 물어야 한다 */
        val PERMISSIONS = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        private const val ASKED_KEY = "location.asked"
        private const val INTERVAL_MS = 1_000L
        private const val UPRIGHT_LIMIT = 0.5f
        private val FRESH = 2.minutes

        /** 두 방향 사이의 작은 쪽 각도 */
        fun turnBetween(from: Double, to: Double): Double {
            val turn = abs(to - from) % 360
            return if (turn > 180) 360 - turn else turn
        }
    }
}
