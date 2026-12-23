package kr.co.cdd.threadofdestiny

import android.net.Uri
import androidx.core.net.toUri

object AppConfig {
    val baseUrl: Uri = BuildConfig.BASE_URL.toUri()
    val origin: String = "${baseUrl.scheme}://${baseUrl.encodedAuthority}"

    fun isOwn(uri: Uri?) = uri != null && uri.scheme == baseUrl.scheme && uri.host == baseUrl.host && uri.port == baseUrl.port

    /** 앱 밖에서 받은 path를 우리 웹 주소로 바꾼다. 다른 사이트로 풀릴 수 있는 //와 역슬래시가 든 path는 버린다 */
    fun ownUrl(path: String): String? = if (isOwnPath(path)) origin + path else null
}

fun isOwnPath(path: String) = path.startsWith("/") && !path.startsWith("//") && '\\' !in path
