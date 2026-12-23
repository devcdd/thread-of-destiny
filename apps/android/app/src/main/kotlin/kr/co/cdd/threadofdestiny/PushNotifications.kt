package kr.co.cdd.threadofdestiny

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import com.google.android.gms.tasks.Task
import com.google.firebase.FirebaseApp
import com.google.firebase.installations.FirebaseInstallations
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.time.Duration.Companion.seconds

object PushNotifications {
    /** 알림을 누르면 열 주소. Firebase가 직접 띄운 알림도 data의 path를 같은 이름의 extra로 넘긴다 */
    const val EXTRA_PATH = "path"

    private const val ASKED_KEY = "push.asked"
    private val REGISTER_TIMEOUT = 15.seconds

    /** 로그아웃이 기다리는 시간이라 짧게 둔다 */
    private val UNREGISTER_TIMEOUT = 5.seconds
    private val nextId = AtomicInteger(1)

    @Volatile
    private var waiting: CompletableDeferred<String?>? = null

    /** google-services.json 없이 빌드한 앱이면 false다 */
    fun isConfigured(context: Context) = FirebaseApp.getApps(context).isNotEmpty()

    fun createChannel(context: Context) {
        val channel = NotificationChannel(context.getString(R.string.channel_id), context.getString(R.string.channel_name), NotificationManager.IMPORTANCE_HIGH)
        context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    /** 웹이 아는 iOS 권한 이름으로 돌려준다 */
    fun permission(context: Context): String = when {
        needsPermission(context) && !store(context).getBoolean(ASKED_KEY, false) -> "notDetermined"
        needsPermission(context) || !NotificationManagerCompat.from(context).areNotificationsEnabled() -> "denied"
        else -> "authorized"
    }

    /** 권한을 묻고 Firebase 설치 ID를 돌려준다. 거절했으면 null이다. environment는 서버가 APNs 토큰과 가려내는 데 쓴다 */
    suspend fun register(context: Context, askPermission: suspend (String) -> Boolean): JSONObject? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && needsPermission(context)) {
            // 이미 거절한 사람에게는 실행할 때마다 다시 묻지 않는다. 설정에서 켜면 다음 실행에 등록된다.
            if (store(context).getBoolean(ASKED_KEY, false)) return null
            val isGranted = askPermission(Manifest.permission.POST_NOTIFICATIONS)
            store(context).edit { putBoolean(ASKED_KEY, true) }
            if (!isGranted) return null
        }
        if (permission(context) != "authorized") return null
        val installationId = installationId() ?: return null
        return JSONObject().put("token", installationId).put("environment", "fcm")
    }

    /** register는 ID를 돌려주지 않고 PushService.onRegistered로 넘겨서, 그때까지 기다린다 */
    private suspend fun installationId(): String? {
        val registered = CompletableDeferred<String?>()
        waiting = registered
        FirebaseMessaging.getInstance().register().addOnFailureListener { registered.complete(null) }
        return withTimeoutOrNull(REGISTER_TIMEOUT) { registered.await() }
    }

    /** 이 기기의 등록을 풀고 Google에 Firebase 설치 ID를 지워 달라고 요청한다. 다음 register는 새 ID를 받는다 */
    suspend fun unregister() {
        val isDone = withTimeoutOrNull(UNREGISTER_TIMEOUT) {
            FirebaseMessaging.getInstance().unregister().join()
            FirebaseInstallations.getInstance().delete().join()
            true
        }
        if (isDone == null) throw BridgeError("알림 등록을 지우지 못했어요")
    }

    private suspend fun Task<*>.join() = suspendCancellableCoroutine { continuation ->
        addOnSuccessListener { continuation.resume(Unit) }
        addOnFailureListener { continuation.resumeWithException(it) }
    }

    fun onRegistered(installationId: String) {
        waiting?.complete(installationId)
    }

    /** 앱을 보고 있을 때 온 푸시를 띄운다. present가 없으면 소리 없이 알림 목록에만 남기고, 빈 목록이면 띄우지 않는다 */
    fun showInForeground(context: Context, message: RemoteMessage) {
        val body = message.notification?.body ?: return
        val present = message.data["present"]?.let(::parseList)
        if (present?.isEmpty() == true || permission(context) != "authorized") return
        val id = nextId.getAndIncrement()
        val open = Intent(context, MainActivity::class.java)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(EXTRA_PATH, message.data["path"])
        val notification = NotificationCompat.Builder(context, context.getString(R.string.channel_id))
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(context, R.color.thread))
            // 콕 찌르기처럼 제목 없이 문장만 오는 푸시가 있다.
            .setContentTitle(message.notification?.title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true)
            .setSilent(present == null || "banner" !in present)
            .build()
        // 서버가 하나로 모으는 알림에는 tag가 있다. 앱을 보지 않을 때 Firebase가 같은 tag와 id 0으로 띄운 것도 함께 바뀐다.
        val tag = message.notification?.tag
        try {
            NotificationManagerCompat.from(context).notify(tag ?: "foreground", if (tag == null) id else 0, notification)
        } catch (_: SecurityException) {
            // permission을 확인한 뒤에 권한이 꺼진 경우다.
        }
    }

    private fun needsPermission(context: Context) =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED

    private fun parseList(raw: String): List<String>? = try {
        val array = JSONArray(raw)
        List(array.length()) { array.getString(it) }
    } catch (_: JSONException) {
        null
    }

    private fun store(context: Context) = context.getSharedPreferences("shell", Context.MODE_PRIVATE)
}
