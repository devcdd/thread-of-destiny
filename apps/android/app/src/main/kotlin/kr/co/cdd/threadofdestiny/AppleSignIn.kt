package kr.co.cdd.threadofdestiny

import android.content.Context
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.net.toUri
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONObject
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * 애플은 Android SDK가 없어서 브라우저 창(Custom Tab)에서 로그인한다. 애플은 결과를 우리 서버로만 보내 주고(form_post),
 * 서버(HandleAppleAndroidCallback)가 threadofdestiny://apple-signin 주소로 앱에 돌려준다
 */
class AppleSignIn(private val context: Context) {
    private class Pending(val state: String, val continuation: CancellableContinuation<JSONObject>)

    private var pending: Pending? = null
    private val redirectUri = "${AppConfig.origin}/api/auth/apple/android"

    /** hashedNonce는 웹이 만든 nonce의 sha256(hex)다. 창을 닫으면 canceled로 실패한다 */
    suspend fun signIn(hashedNonce: String): JSONObject = suspendCancellableCoroutine { continuation ->
        finish { it.resumeWithException(BridgeError("canceled")) }
        val state = UUID.randomUUID().toString()
        pending = Pending(state, continuation)
        val url = "https://appleid.apple.com/auth/authorize".toUri().buildUpon()
            .appendQueryParameter("client_id", BuildConfig.APPLE_SERVICE_ID)
            .appendQueryParameter("redirect_uri", redirectUri)
            .appendQueryParameter("response_type", "code id_token")
            .appendQueryParameter("response_mode", "form_post")
            .appendQueryParameter("scope", "email")
            .appendQueryParameter("state", state)
            .appendQueryParameter("nonce", hashedNonce)
            .build()
        CustomTabsIntent.Builder().build().launchUrl(context, url)
    }

    /** 서버가 돌려보낸 주소를 받는다. 다른 앱도 이 주소를 부를 수 있어서 우리가 연 로그인의 state가 아니면 버린다 */
    fun receive(uri: Uri) {
        if (pending == null || uri.getQueryParameter("state") != pending?.state) return
        val idToken = uri.getQueryParameter("id_token")
        val error = uri.getQueryParameter("error")
        finish {
            when {
                idToken != null -> it.resume(JSONObject().put("idToken", idToken).put("code", uri.getQueryParameter("code")).put("redirectUri", redirectUri))
                error == "user_cancelled_authorize" -> it.resumeWithException(BridgeError("canceled"))
                else -> it.resumeWithException(BridgeError("애플 로그인을 마치지 못했어요 (${error ?: "unknown"})"))
            }
        }
    }

    /** 결과 없이 앱 화면으로 돌아왔으면 창을 닫은 것이다. 결과가 있으면 receive가 먼저 불린다 */
    fun cancelIfUnanswered() = finish { it.resumeWithException(BridgeError("canceled")) }

    private fun finish(block: (CancellableContinuation<JSONObject>) -> Unit) {
        val continuation = pending?.continuation
        pending = null
        if (continuation?.isActive == true) block(continuation)
    }
}
