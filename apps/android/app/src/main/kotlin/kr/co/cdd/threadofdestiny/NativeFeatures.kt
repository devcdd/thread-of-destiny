package kr.co.cdd.threadofdestiny

import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.webkit.MimeTypeMap
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.net.toUri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** 웹이 부르는 네이티브 기능. 메시지 표는 README.md에 있다 */
class NativeFeatures(private val activity: MainActivity) {
    private val haptics = Haptics(activity)

    suspend fun handle(type: String, message: JSONObject): Any? {
        when (type) {
            "appInfo" -> return appInfo()
            "haptic" -> haptics.play(message.optString("kind"))
            "openSettings" -> openSettings(message.optString("target"))
            "share" -> share(message)
            "saveImage" -> saveImage(webUrl(message.optString("url")))
            "copy" -> activity.getSystemService(ClipboardManager::class.java)
                .setPrimaryClip(ClipData.newPlainText(activity.getString(R.string.app_name), message.optString("text")))
            "openInApp" -> CustomTabsIntent.Builder().build().launchUrl(activity, webUrl(message.optString("url")))
            "openExternal" -> activity.startActivity(Intent(Intent.ACTION_VIEW, webUrl(message.optString("url"))))
            "setTheme" -> {
                ShellTheme.save(activity, message.optString("theme", "system"), message.optJSONObject("colors"))
                activity.applyTheme()
            }
            else -> throw BridgeError("모르는 메시지입니다: $type")
        }
        return null
    }

    private fun appInfo(): JSONObject {
        val capabilities = CAPABILITIES + if (PushNotifications.isConfigured(activity)) listOf("pushRegister", "pushUnregister") else emptyList()
        return JSONObject()
            .put("platform", "android")
            .put("version", BuildConfig.VERSION_NAME)
            .put("build", BuildConfig.VERSION_CODE.toString())
            .put("systemVersion", Build.VERSION.RELEASE)
            .put("capabilities", JSONArray(capabilities))
            .put("pushPermission", PushNotifications.permission(activity))
    }

    private fun openSettings(target: String) {
        val intent = if (target == "notifications") {
            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null))
        }
        activity.startActivity(intent)
    }

    private fun share(message: JSONObject) {
        val text = listOf(message.optString("text"), message.optString("url")).filter(String::isNotEmpty).joinToString("\n")
        if (text.isEmpty()) throw BridgeError("공유할 내용이 없습니다")
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        activity.startActivity(Intent.createChooser(send, null))
    }

    /** 받은 파일을 그대로 저장한다. API 29부터는 자기 사진을 넣는 데 권한이 필요 없다 */
    private suspend fun saveImage(uri: Uri) = withContext(Dispatchers.IO) {
        val connection = URL(uri.toString()).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = TIMEOUT_MS
            connection.readTimeout = TIMEOUT_MS
            val type = connection.contentType?.substringBefore(';')?.trim().orEmpty()
            if (connection.responseCode != HttpURLConnection.HTTP_OK || !type.startsWith("image/")) throw BridgeError("이미지를 읽지 못했습니다")
            val extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(type) ?: "jpg"
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, "thread-of-destiny-${System.currentTimeMillis()}.$extension")
                put(MediaStore.Images.Media.MIME_TYPE, type)
                put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/${activity.getString(R.string.app_name)}")
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val resolver = activity.contentResolver
            val target = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: throw BridgeError("사진을 저장하지 못했습니다")
            try {
                resolver.openOutputStream(target)?.use { output -> connection.inputStream.use { it.copyTo(output) } } ?: throw BridgeError("사진을 저장하지 못했습니다")
                resolver.update(target, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
            } catch (error: Exception) {
                resolver.delete(target, null, null)
                throw error
            }
        } finally {
            connection.disconnect()
        }
    }

    /** 상대 경로(/api/photos/…)는 우리 웹 주소를 기준으로 푼다 */
    private fun webUrl(raw: String): Uri {
        val uri = (AppConfig.ownUrl(raw) ?: raw).toUri()
        if (uri.scheme != "https" && uri.scheme != "http" || uri.host.isNullOrEmpty()) throw BridgeError("주소가 올바르지 않습니다")
        return uri
    }

    private companion object {
        const val TIMEOUT_MS = 20_000

        /** 웹의 supports가 보는 이름. pushRegister와 pushUnregister는 Firebase 설정이 있을 때만 더한다 */
        val CAPABILITIES = listOf(
            "appInfo", "appleSignIn", "calendar", "copy", "events", "haptic", "kakaoSignIn", "location",
            "map", "mapCamera", "mapFlags", "mapFollow", "mapGlide", "mapHeading", "mapMarkers", "openExternal", "openInApp",
            "openSettings", "quietPush", "saveImage", "setTheme", "share", "state",
        )
    }
}
