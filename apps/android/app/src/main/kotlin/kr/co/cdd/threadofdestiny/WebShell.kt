package kr.co.cdd.threadofdestiny

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Message
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.net.toUri
import androidx.webkit.WebViewCompat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import org.json.JSONObject

/** WebShell이 액티비티에 맡기는 일 */
interface WebShellHost {
    val scope: CoroutineScope

    /** 웹이 보낸 메시지를 처리하고 답을 돌려준다. 던진 오류의 메시지로 웹의 Promise가 reject된다 */
    suspend fun handle(type: String, message: JSONObject): Any?

    suspend fun pickPhotos(allowsMultiple: Boolean): List<Uri>
    suspend fun askMicrophone(): Boolean
    fun onPageStarted()
    fun onPageFailed()
    fun onPageShown()

    /** 화면을 그리던 프로세스가 죽었다. 이 WebView는 다시 쓸 수 없다 */
    fun onRendererGone()
}

/** 우리 웹을 여는 WebView 하나와 웹 사이의 다리. 화면은 모두 웹이 그린다. WEB_MESSAGE_LISTENER를 지원하는지는 MainActivity가 먼저 본다 */
@SuppressLint("SetJavaScriptEnabled", "RequiresFeature")
class WebShell(context: Context, private val host: WebShellHost) {
    private class Event(val type: String, val payload: JSONObject)

    val view = ShellWebView(context)

    /** 웹이 첫 state를 보내서 todNavigate와 이벤트를 받을 수 있는 동안 true다 */
    private var isWebReady = false
    private var hasFailed = false
    private val waitingEvents = ArrayDeque<Event>()

    init {
        view.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        view.overScrollMode = View.OVER_SCROLL_NEVER
        view.isVerticalScrollBarEnabled = false
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportMultipleWindows(true)
            setGeolocationEnabled(false)
            // 고른 사진은 content:// 주소로 넘어와서, 끄면 웹이 파일을 읽지 못해 올리기가 실패한다.
            allowContentAccess = true
            // 글자 크기는 웹 설정에서 고른다. 시스템 글자 크기까지 곱해지면 화면이 깨진다.
            textZoom = 100
            userAgentString = "$userAgentString ThreadOfDestinyApp/1.0"
        }
        view.webViewClient = Client()
        view.webChromeClient = ChromeClient()
        view.setDownloadListener { url, _, _, _, _ -> openExternal(url.toUri()) }
        WebViewCompat.addWebMessageListener(view, BRIDGE_NAME, setOf(AppConfig.origin)) { _, message, _, isMainFrame, reply ->
            val request = message.data?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return@addWebMessageListener
            val answer = JSONObject().put("id", request.opt("id"))
            if (!isMainFrame) {
                reply.postMessage(answer.put("ok", false).put("error", "메인 화면에서만 부를 수 있어요").toString())
                return@addWebMessageListener
            }
            host.scope.launch {
                try {
                    val body = request.getJSONObject("message")
                    answer.put("ok", true).put("value", receive(body.optString("type"), body))
                } catch (error: CancellationException) {
                    throw error
                } catch (error: Exception) {
                    answer.put("ok", false).put("error", error.message ?: error.javaClass.simpleName)
                }
                reply.postMessage(answer.toString())
            }
        }
    }

    private suspend fun receive(type: String, message: JSONObject): Any? {
        if (type != "state") return host.handle(type, message)
        isWebReady = true
        while (waitingEvents.isNotEmpty()) waitingEvents.removeFirst().let(::send)
        return null
    }

    /** 우리 웹의 path를 연다. 웹이 떠 있으면 새로 고치지 않고 화면만 바꾼다 */
    fun open(path: String) {
        val url = AppConfig.ownUrl(path) ?: return
        hasFailed = false
        if (isWebReady) view.evaluateJavascript("window.todNavigate?.(${JSONObject.quote(path)})", null)
        else view.loadUrl(url)
    }

    fun retry() {
        hasFailed = false
        val current = view.url
        if (AppConfig.isOwn(current?.toUri())) view.reload() else view.loadUrl(AppConfig.origin + "/")
    }

    /** 웹이 아직 준비되지 않았으면 모아 두었다가 첫 state 때 보낸다 */
    fun emit(type: String, payload: JSONObject) {
        val event = Event(type, payload)
        if (isWebReady) {
            send(event)
            return
        }
        if (waitingEvents.size == MAX_WAITING_EVENTS) waitingEvents.removeFirst()
        waitingEvents.addLast(event)
    }

    private fun send(event: Event) {
        view.evaluateJavascript("window.todNative?.emit(${JSONObject.quote(event.type)}, ${event.payload})", null)
    }

    /** 뒤로 갈 곳이 웹 안에 있으면 웹이 뒤로 가거나 팝업을 닫는다. 없으면 onUnhandled를 부른다 */
    fun goBack(onUnhandled: () -> Unit) {
        if (!AppConfig.isOwn(view.url?.toUri()) && view.canGoBack()) {
            view.goBack()
            return
        }
        if (!isWebReady) {
            onUnhandled()
            return
        }
        view.evaluateJavascript("window.todBack ? window.todBack() : false") { result -> if (result != "true") onUnhandled() }
    }

    /** 지금 보고 있는 우리 웹의 주소. 프로세스가 죽었다 살아날 때 같은 화면을 연다 */
    fun currentPath(): String? = view.url?.toUri()?.takeIf(AppConfig::isOwn)?.let { (it.encodedPath ?: "/") + (it.encodedQuery?.let { query -> "?$query" } ?: "") }

    fun destroy() {
        (view.parent as? ViewGroup)?.removeView(view)
        view.destroy()
    }

    /** 앱 밖의 브라우저나 전화, 메일 같은 앱으로 연다 */
    fun openExternal(uri: Uri) {
        if (uri.scheme?.lowercase() in BLOCKED_SCHEMES) return
        start(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE))
    }

    private fun start(intent: Intent) = try {
        view.context.startActivity(intent)
        true
    } catch (error: ActivityNotFoundException) {
        Log.w(TAG, "열 앱이 없습니다: ${intent.data?.scheme}", error)
        false
    } catch (error: SecurityException) {
        Log.w(TAG, "열 수 없는 앱입니다: ${intent.data?.scheme}", error)
        false
    }

    /** 카카오톡 공유처럼 웹이 다른 앱을 부르는 intent: 주소를 연다. 앱이 없으면 주소에 적힌 웹 페이지나 Play 스토어로 간다 */
    private fun openIntent(raw: String) {
        val intent = runCatching { Intent.parseUri(raw, Intent.URI_INTENT_SCHEME) }.getOrNull() ?: return
        // 웹 페이지가 우리 앱의 비공개 화면이나 파일 권한을 건드리지 못하게, 브라우저가 여는 것과 같은 조건으로 좁힌다.
        intent.addCategory(Intent.CATEGORY_BROWSABLE)
        intent.component = null
        intent.selector = null
        intent.flags = 0
        if (intent.data?.scheme?.lowercase() in BLOCKED_SCHEMES) return
        val fallback = intent.getStringExtra("browser_fallback_url")?.toUri()
        if (start(intent)) return
        if (fallback?.scheme == "https") openExternal(fallback)
        else intent.`package`?.let { openExternal("market://details?id=$it".toUri()) }
    }

    /** 앱이 맡아서 열었으면 true, WebView가 그대로 열어도 되면 false */
    private fun route(uri: Uri, isMainFrame: Boolean): Boolean {
        when (uri.scheme?.lowercase()) {
            "http", "https" -> {
                if (!isMainFrame || AppConfig.isOwn(uri) || isInAppHost(uri)) return false
                openExternal(uri)
            }
            "about", "blob", "data" -> return false
            "intent" -> openIntent(uri.toString())
            else -> openExternal(uri)
        }
        return true
    }

    private fun isInAppHost(uri: Uri): Boolean {
        val name = uri.host?.lowercase() ?: return false
        return uri.scheme == "https" && IN_APP_HOSTS.any { name == it || name.endsWith(".$it") }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = route(request.url, request.isForMainFrame)

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            isWebReady = false
            host.onPageStarted()
        }

        override fun onPageCommitVisible(view: WebView, url: String?) {
            if (!hasFailed) host.onPageShown()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) fail()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
            // 배포하는 동안 앞단 서버가 502를 주면 빈 화면 대신 다시 시도 화면을 보여 준다.
            if (request.isForMainFrame && AppConfig.isOwn(request.url) && errorResponse.statusCode >= 500) fail()
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            host.onRendererGone()
            return true
        }

        private fun fail() {
            hasFailed = true
            isWebReady = false
            host.onPageFailed()
        }
    }

    private inner class ChromeClient : WebChromeClient() {
        override fun onShowFileChooser(webView: WebView, filePathCallback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            host.scope.launch {
                var picked: List<Uri> = emptyList()
                try {
                    picked = host.pickPhotos(params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                } finally {
                    // 답하지 않으면 WebView가 다음 사진 고르기를 열지 않는다.
                    filePathCallback.onReceiveValue(picked.toTypedArray().takeIf { it.isNotEmpty() })
                }
            }
            return true
        }

        override fun onPermissionRequest(request: PermissionRequest) {
            val isMicrophoneOnly = request.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            if (!isMicrophoneOnly || !AppConfig.isOwn(request.origin)) {
                request.deny()
                return
            }
            host.scope.launch {
                if (host.askMicrophone()) request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else request.deny()
            }
        }

        /** 새 창으로 여는 링크는 앱 밖에서 연다. 주소를 알려면 창을 하나 받아 줘야 해서, 보이지 않는 WebView로 받고 바로 버린다 */
        override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
            if (!isUserGesture) return false
            val popup = WebView(view.context)
            popup.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.scheme == "about") return false
                    if (request.url.scheme == "intent") openIntent(request.url.toString()) else openExternal(request.url)
                    view.post(view::destroy)
                    return true
                }

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    view.destroy()
                    return true
                }
            }
            (resultMsg.obj as WebView.WebViewTransport).webView = popup
            resultMsg.sendToTarget()
            return true
        }
    }

    private companion object {
        const val TAG = "WebShell"

        /** 웹의 shell.ts가 찾는 이름 */
        const val BRIDGE_NAME = "todAndroid"
        const val MAX_WAITING_EVENTS = 20

        /** 앱 안에서 여는 외부 도메인. 카카오 로그인 페이지가 우리 웹으로 돌아와야 한다 */
        val IN_APP_HOSTS = listOf("kakao.com", "kakao.co.kr", "daum.net")
        val BLOCKED_SCHEMES = setOf("file", "content", "javascript")
    }
}
