package kr.co.cdd.threadofdestiny

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.toDrawable
import androidx.core.net.toUri
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.core.view.updatePadding
import androidx.lifecycle.lifecycleScope
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.launch
import org.json.JSONObject

class MainActivity : ComponentActivity(), WebShellHost {
    override val scope get() = lifecycleScope

    private val pickOne = ResultLauncher(this, ActivityResultContracts.PickVisualMedia())
    private val pickMany = ResultLauncher(this, ActivityResultContracts.PickMultipleVisualMedia())
    private val askOne = ResultLauncher(this, ActivityResultContracts.RequestPermission())
    private val askMany = ResultLauncher(this, ActivityResultContracts.RequestMultiplePermissions())

    private val features by lazy { NativeFeatures(this) }
    private val location by lazy {
        DeviceLocation(this) { payload ->
            // 지도의 내 위치 부채꼴은 웹을 거치면 늦고 뚝뚝 끊겨서 나침반 값을 지도에 바로 넘긴다.
            if (payload.opt("event") == "heading") nativeMap.setDeviceHeading(payload.optDouble("heading"))
            emit("location", payload)
        }
    }
    private val calendar by lazy { DeviceCalendar(this) { emit("calendar", it) } }
    private val appleSignIn = AppleSignIn(this)

    private lateinit var root: FrameLayout
    private lateinit var notice: LinearLayout
    private lateinit var nativeMap: NativeMap
    private var shell: WebShell? = null
    private val webViewMajor by lazy { WebViewCompat.getCurrentWebViewPackage(this)?.versionName?.substringBefore('.')?.toIntOrNull() ?: 0 }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        root = FrameLayout(this)
        notice = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            isVisible = false
        }
        root.addView(notice, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        nativeMap = NativeMap(root, lifecycleScope, { emit("map", it) }, ::applyTheme)
        setContentView(root)
        // 테마를 바꿀 때마다 새 색을 넘겨도 시스템 설정이 바뀌는 순간 처음 색으로 되돌아가서, 고른 테마를 그때그때 읽게 한다.
        enableEdgeToEdge(
            SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { isStatusBarDark() },
            SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT) { ShellTheme.isDark(this) },
        )
        applyTheme()
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets -> applyInsets(view, insets) }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                shell?.goBack { moveTaskToBack(true) } ?: moveTaskToBack(true)
            }
        })
        if (webViewMajor < MIN_WEBVIEW || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            showOldWebView()
            return
        }
        current = this
        val isRelaunch = savedInstanceState != null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        val path = if (isRelaunch) savedInstanceState?.getString(STATE_PATH) else pathOf(intent)
        startShell(path ?: "/")
        if (!isRelaunch) emitIfPushOpened(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val uri = intent.data
        if (uri?.scheme == APP_SCHEME && uri.host == "apple-signin") {
            appleSignIn.receive(uri)
            return
        }
        pathOf(intent)?.let { shell?.open(it) }
        emitIfPushOpened(intent)
    }

    override fun onResume() {
        super.onResume()
        nativeMap.resume()
        appleSignIn.cancelIfUnanswered()
    }

    override fun onPause() {
        nativeMap.pause()
        super.onPause()
    }

    override fun onStart() {
        super.onStart()
        location.resume()
    }

    override fun onStop() {
        location.pause()
        super.onStop()
    }

    override fun onDestroy() {
        calendar.stop()
        if (current === this) current = null
        location.stop()
        nativeMap.destroy()
        shell?.destroy()
        shell = null
        super.onDestroy()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(STATE_PATH, shell?.currentPath())
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        applyTheme()
    }

    fun emit(type: String, payload: JSONObject) {
        shell?.emit(type, payload)
    }

    /** 카카오맵은 어두운 테마가 없어서, 지도를 보는 동안은 상태 바 밑이 늘 밝다 */
    private fun isStatusBarDark() = ShellTheme.isDark(this) && !nativeMap.isOnTop

    /** 웹이 그려지기 전의 바탕과 시스템 막대의 아이콘 색을 고른 테마에 맞춘다 */
    fun applyTheme() {
        val paper = ShellTheme.paper(this)
        val isDark = ShellTheme.isDark(this)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !isStatusBarDark()
            isAppearanceLightNavigationBars = !isDark
        }
        // 하단 앱바가 시스템 막대 뒤까지 그려져서, 시스템이 덧칠하는 반투명 막을 끈다.
        window.isNavigationBarContrastEnforced = false
        window.setBackgroundDrawable(paper.toDrawable())
        root.setBackgroundColor(paper)
        notice.setBackgroundColor(paper)
        // 네이티브 지도는 WebView 밑에 있어서, 지도를 보는 동안은 WebView의 바탕을 비운다.
        shell?.view?.setBackgroundColor(if (nativeMap.isShown) Color.TRANSPARENT else paper)
    }

    // WebShellHost

    override suspend fun handle(type: String, message: JSONObject): Any? = when (type) {
        "kakaoSignIn" -> KakaoSignIn.signIn(this)
        "appleSignIn" -> appleSignIn.signIn(message.optString("nonce"))
        "pushRegister" -> if (PushNotifications.isConfigured(this)) PushNotifications.register(this, askOne::launch) else null
        "pushUnregister" -> {
            if (PushNotifications.isConfigured(this)) PushNotifications.unregister()
            null
        }
        "location" -> handleLocation(message)
        "calendar" -> calendar.handle(message, askOne::launch)
        "map" -> {
            nativeMap.handle(message)
            null
        }
        else -> features.handle(type, message)
    }

    override suspend fun pickPhotos(allowsMultiple: Boolean): List<Uri> {
        val request = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
        return if (allowsMultiple) pickMany.launch(request) else listOfNotNull(pickOne.launch(request))
    }

    override suspend fun askMicrophone() =
        ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED ||
            askOne.launch(Manifest.permission.RECORD_AUDIO)

    // 지도를 보던 중에 웹이 새로 뜨면 hide를 못 보낸다.
    override fun onPageStarted() = nativeMap.hide()

    override fun onPageFailed() = showNotice(R.string.error_title, R.string.error_body, R.string.error_retry) { shell?.retry() }

    override fun onPageShown() {
        notice.isVisible = false
    }

    override fun onRendererGone() {
        val path = shell?.currentPath()
        nativeMap.hide()
        shell?.destroy()
        shell = null
        startShell(path ?: "/")
    }

    private fun startShell(path: String) {
        val created = WebShell(this, this)
        created.view.setBackgroundColor(ShellTheme.paper(this))
        created.view.takeTouch = nativeMap::takeTouch
        root.addView(created.view, root.indexOfChild(notice))
        shell = created
        created.open(path)
    }

    private fun handleLocation(message: JSONObject): Any? = when (message.optString("action")) {
        "start" -> location.start(message) {
            lifecycleScope.launch {
                askMany.launch(DeviceLocation.PERMISSIONS)
                location.onPermissionAnswered()
            }
        }
        "stop" -> {
            location.stop()
            null
        }
        else -> null
    }

    /**
     * WebView 140부터는 시스템 막대와 키보드 크기를 웹에 그대로 넘겨서, 웹이 env(safe-area-inset-*)와 visualViewport로 자리를 비운다.
     * 그 전 버전은 이 값을 0으로 주는 버그가 있어서 앱이 여백을 직접 준다
     */
    private fun applyInsets(view: View, insets: WindowInsetsCompat): WindowInsetsCompat {
        val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        notice.updatePadding(top = bars.top, bottom = bars.bottom)
        if (webViewMajor >= SAFE_AREA_WEBVIEW) return insets
        val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime())
        view.updatePadding(left = bars.left, top = bars.top, right = bars.right, bottom = maxOf(bars.bottom, keyboard.bottom))
        return WindowInsetsCompat.CONSUMED
    }

    /** 앱을 연 링크나 알림이 가리키는 우리 웹의 path */
    private fun pathOf(intent: Intent): String? {
        val uri = intent.data
        val path = when {
            uri == null -> intent.getStringExtra(PushNotifications.EXTRA_PATH)
            uri.scheme == APP_SCHEME && uri.host == "open" -> uri.getQueryParameter("path")
            uri.host == "kakaolink" -> uri.getQueryParameter("path")
            AppConfig.isOwn(uri) -> (uri.encodedPath ?: "/") + (uri.encodedQuery?.let { "?$it" } ?: "")
            else -> null
        }
        return path?.takeIf(::isOwnPath)
    }

    private fun emitIfPushOpened(intent: Intent) {
        val path = intent.getStringExtra(PushNotifications.EXTRA_PATH) ?: return
        emit("pushOpened", JSONObject().put("path", path))
    }

    private fun showOldWebView() = showNotice(R.string.old_webview_title, R.string.old_webview_body, R.string.old_webview_button) {
        val provider = WebViewCompat.getCurrentWebViewPackage(this)?.packageName ?: "com.google.android.webview"
        startActivity(Intent(Intent.ACTION_VIEW, "https://play.google.com/store/apps/details?id=$provider".toUri()))
    }

    private fun showNotice(title: Int, body: Int, button: Int, onClick: () -> Unit) {
        val density = resources.displayMetrics.density
        val ink = ShellTheme.ink(this)
        fun margins(topDp: Int) = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
            val side = (32 * density).toInt()
            setMargins(side, (topDp * density).toInt(), side, 0)
        }
        notice.removeAllViews()
        notice.addView(TextView(this).apply { setText(title); textSize = 20f; setTextColor(ink); gravity = Gravity.CENTER }, margins(0))
        notice.addView(TextView(this).apply { setText(body); textSize = 15f; setTextColor(ink); alpha = 0.7f; gravity = Gravity.CENTER }, margins(8))
        notice.addView(Button(this).apply { setText(button); setOnClickListener { onClick() } }, margins(20))
        notice.isVisible = true
    }

    companion object {
        /** PushService가 보고 있는 화면에 푸시를 알릴 때 쓴다. 메인 스레드에서만 읽고 쓰고, onDestroy에서 비운다 */
        @SuppressLint("StaticFieldLeak")
        var current: MainActivity? = null
            private set

        private const val APP_SCHEME = "threadofdestiny"
        private const val STATE_PATH = "path"

        /** 웹이 쓰는 CSS(@property, color-mix)를 그릴 수 있는 가장 낮은 버전 */
        private const val MIN_WEBVIEW = 111
        private const val SAFE_AREA_WEBVIEW = 140
    }
}
