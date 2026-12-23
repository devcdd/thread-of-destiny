package kr.co.cdd.threadofdestiny

import android.content.Context
import com.kakao.sdk.auth.model.OAuthToken
import com.kakao.sdk.common.model.ClientError
import com.kakao.sdk.common.model.ClientErrorCause
import com.kakao.sdk.user.UserApiClient
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

object KakaoSignIn {
    /** 카카오톡으로, 없으면 카카오계정 창으로 로그인하고 액세스 토큰을 돌려준다. 사용자가 그만두면 canceled로 실패한다 */
    suspend fun signIn(context: Context): String {
        val client = UserApiClient.instance
        if (client.isKakaoTalkLoginAvailable(context)) {
            try {
                return token { client.loginWithKakaoTalk(context, callback = it) }
            } catch (error: Throwable) {
                if (isCanceled(error)) throw BridgeError("canceled")
                // 카카오톡에 로그인하지 않은 기기에서는 카카오톡 로그인이 실패해서 카카오계정 창으로 넘어간다.
            }
        }
        try {
            return token { client.loginWithKakaoAccount(context, callback = it) }
        } catch (error: Throwable) {
            throw if (isCanceled(error)) BridgeError("canceled") else error
        }
    }

    private suspend fun token(login: ((OAuthToken?, Throwable?) -> Unit) -> Unit): String = suspendCancellableCoroutine { continuation ->
        login { token, error ->
            if (token != null) continuation.resume(token.accessToken)
            else continuation.resumeWithException(error ?: BridgeError("카카오 로그인을 마치지 못했어요"))
        }
    }

    private fun isCanceled(error: Throwable) = error is ClientError && error.reason == ClientErrorCause.Cancelled
}
