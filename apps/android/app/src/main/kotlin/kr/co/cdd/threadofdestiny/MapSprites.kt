package kr.co.cdd.threadofdestiny

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.view.View
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.graphics.createBitmap
import androidx.core.graphics.withScale
import androidx.webkit.WebViewCompat
import com.kakao.vectormap.label.LabelStyle
import com.kakao.vectormap.label.LabelStyles
import com.kakao.vectormap.label.LabelTransition
import com.kakao.vectormap.label.Transition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.min

/**
 * left부터 width만큼을 잘라 알파를 곱하지 않은 비트맵으로 옮긴다.
 * SDK는 비트맵의 색에 알파를 한 번 더 곱해서, 보통 비트맵을 주면 그림자와 부채꼴처럼 반투명한 곳이 어두워진다
 */
fun Bitmap.straightAlpha(left: Int = 0, width: Int = this.width): Bitmap {
    val pixels = IntArray(width * height)
    getPixels(pixels, 0, width, left, 0, width, height)
    return createBitmap(width, height).also {
        it.isPremultiplied = false
        it.setPixels(pixels, 0, width, 0, 0, width, height)
    }
}

/** 뜬 그림 하나. 움직이는 그림은 장이 여럿이다. anchor는 지도 좌표에 놓일 곳으로 그림 크기에 대한 비율이고, interval은 한 장을 보여 주는 초다 */
class MapSprite(val key: String, val serial: Int, private val frames: List<Bitmap>, anchorX: Float, anchorY: Float, private val interval: Double, val isMissingImage: Boolean) {
    /** 이미 기기 픽셀로 뜬 그림이라 SDK가 한 번 더 키우지 않게 하고, 장을 넘길 때 흐려졌다 나타나지 않게 전환 효과를 끈다 */
    val styles = frames.mapIndexed { index, frame ->
        val transition = LabelTransition.from(Transition.None, Transition.None)
        LabelStyles.from("$serial#$index", LabelStyle.from(frame).setAnchorPoint(anchorX, anchorY).setApplyDpScale(false).setIconTransition(transition))
    }
    val bytes = frames.sumOf { it.allocationByteCount.toLong() }
    val isAnimated get() = frames.size > 1 && interval > 0

    fun frameAt(seconds: Double) = if (isAnimated) (seconds / interval).toLong().mod(frames.size) else 0

    fun recycle() = frames.forEach(Bitmap::recycle)
}

/**
 * 웹이 보낸 마커 HTML을 화면에 없는 WebView에서 웹과 같은 CSS와 글꼴로 그려서 지도 SDK에 넣을 그림으로 뜬다.
 * CSS 애니메이션이 있으면 한 바퀴를 여러 장으로 떠서 NativeMap이 차례로 바꿔 보여 준다. onRender는 그림을 하나 다 떴을 때 부른다
 */
@SuppressLint("SetJavaScriptEnabled", "RequiresFeature")
class MapSprites(private val context: Context, private val scope: CoroutineScope, private val onRender: () -> Unit) {
    private sealed interface Outcome {
        class Drawn(val sprite: MapSprite) : Outcome

        /** 웹 스타일시트를 받지 못한 문서라서 뜨지 않았다 */
        data object Unstyled : Outcome
        data object Failed : Outcome
    }

    private val script by lazy { context.assets.open("map_sprites.js").bufferedReader().use { it.readText() } }
    private var view: WebView? = null
    private var document = ""

    /** 문서가 바뀔 때마다 올린다. 앞 문서로 뜨던 그림은 끝나도 버린다 */
    private var generation = 0
    private var serial = 0
    private var isLoaded = false
    private var rendering: SpriteRef? = null
    private var renderJob: Job? = null
    private var answer: CompletableDeferred<JSONObject?>? = null
    private var requestId = 0
    private val sprites = HashMap<String, MapSprite>()
    private val queue = ArrayDeque<SpriteRef>()

    /** 곧 쓸 그림. queue를 다 뜬 다음에 뜬다 */
    private val upcoming = ArrayDeque<SpriteRef>()

    /** 다시 뜰 그림의 key와 몇 번째 다시 뜨기인지 */
    private val retries = HashMap<String, Int>()
    private var unstyledCount = 0

    /** 앱 웹 문서의 스타일시트와 html 속성(테마, 글꼴)을 받아 같은 모습으로 그릴 문서를 연다. 바뀌면 떠 둔 그림을 다 버린다 */
    fun setHead(message: JSONObject) {
        val links = message.optJSONArray("links")?.let { list -> (0 until list.length()).joinToString("") { """<link rel="stylesheet" href="${escape(list.optString(it))}">""" } }.orEmpty()
        val styles = message.optJSONArray("styles")?.let { list -> (0 until list.length()).joinToString("") { "<style>${list.optString(it).replace("</style", "<\\/style")}</style>" } }.orEmpty()
        val root = message.optJSONObject("root")?.let { attributes -> attributes.keys().asSequence().sorted().joinToString("") { """ $it="${escape(attributes.optString(it))}"""" } }.orEmpty()
        val next = """
            <!doctype html><html$root><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="sprite-dark" content="${message.optBoolean("dark")}">$links$styles
            <style>html, body { background: transparent !important; margin: 0; } #sprite-root > div { position: absolute; }</style>
            </head><body><div id="sprite-root"></div><script>$script</script></body></html>
        """.trimIndent()
        if (next == document) return
        document = next
        generation += 1
        sprites.clear()
        retries.clear()
        unstyledCount = 0
        rendering?.let(queue::addFirst)
        stopRendering()
        load()
    }

    /** 떠 둔 그림을 준다. 없으면 뜰 차례에 넣고 null을 준다 */
    fun sprite(ref: SpriteRef): MapSprite? {
        sprites[ref.key]?.let { return it }
        upcoming.removeAll { it.key == ref.key }
        if (!isPending(ref.key)) queue.addLast(ref)
        pump()
        return null
    }

    /** 떠 둔 그림만 찾고, 없어도 뜰 차례에 넣지 않는다 */
    fun cached(key: String) = sprites[key]

    /** 곧 쓸 그림을 지금 쓰는 그림을 다 뜬 다음에 미리 떠 둔다 */
    fun prefetch(refs: List<SpriteRef>) {
        for (ref in refs) if (ref.key !in sprites && !isPending(ref.key) && upcoming.none { it.key == ref.key }) upcoming.addLast(ref)
        pump()
    }

    /** 지금 쓰는 그림만 남기고, 뜰 차례였어도 이제 쓰지 않는 것은 뜨지 않는다. spare는 이미 떴으면 남기지만 새로 뜨지는 않는다 */
    fun retain(keys: Set<String>, spare: Set<String> = emptySet()) {
        sprites.keys.retainAll { it in keys || it in spare }
        queue.removeAll { it.key !in keys }
        upcoming.removeAll { it.key !in keys }
        retries.keys.retainAll(keys)
    }

    fun destroy() {
        generation += 1
        stopRendering()
        view?.destroy()
        view = null
    }

    private fun isPending(key: String) = rendering?.key == key || queue.any { it.key == key }

    private fun stopRendering() {
        renderJob?.cancel()
        renderJob = null
        rendering = null
        answer = null
    }

    private fun load() {
        isLoaded = false
        val target = view ?: createView().also { view = it }
        target.loadDataWithBaseURL("${AppConfig.origin}/", document, "text/html", "utf-8", null)
    }

    /** 같은 문서를 다시 연다. 떠 둔 그림은 그대로 쓴다 */
    private fun reopen(delayMs: Long) {
        isLoaded = false
        val opened = generation
        scope.launch {
            delay(delayMs)
            if (opened == generation) load()
        }
    }

    private fun createView() = WebView(context).apply {
        val size = ceil(CANVAS * resources.displayMetrics.density).toInt()
        val spec = View.MeasureSpec.makeMeasureSpec(size, View.MeasureSpec.EXACTLY)
        measure(spec, spec)
        layout(0, 0, size, size)
        setBackgroundColor(Color.TRANSPARENT)
        settings.javaScriptEnabled = true
        settings.textZoom = 100
        WebViewCompat.addWebMessageListener(this, BRIDGE_NAME, setOf(AppConfig.origin)) { _, message, _, _, _ ->
            val result = message.data?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return@addWebMessageListener
            if (result.optInt("requestId") == requestId) answer?.complete(result)
        }
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                isLoaded = true
                pump()
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (this@MapSprites.view === view) this@MapSprites.view = null
                view.destroy()
                answer?.complete(null)
                reopen(0)
                return true
            }
        }
    }

    private fun pump() {
        if (!isLoaded || rendering != null) return
        val ref = queue.removeFirstOrNull() ?: upcoming.removeFirstOrNull() ?: return
        rendering = ref
        renderJob = scope.launch {
            val outcome = render(ref)
            rendering = null
            when (outcome) {
                is Outcome.Drawn -> {
                    unstyledCount = 0
                    sprites[ref.key] = outcome.sprite
                    // 사진 없이 뜬 그림은 그대로 보여 주다가 조금 뒤에 다시 떠서 바꾼다.
                    if (outcome.sprite.isMissingImage) retry(ref) else retries.remove(ref.key)
                    onRender()
                }
                // 웹과 딴판인 그림이 남지 않게, 뜨지 않고 기다렸다가 문서를 다시 열어 스타일시트를 새로 받는다.
                Outcome.Unstyled -> {
                    queue.addFirst(ref)
                    reopen(RETRY_DELAYS_MS[min(unstyledCount, RETRY_DELAYS_MS.lastIndex)])
                    unstyledCount += 1
                }
                Outcome.Failed -> retry(ref)
            }
            pump()
        }
    }

    private fun retry(ref: SpriteRef) {
        val attempt = (retries[ref.key] ?: 0) + 1
        retries[ref.key] = attempt
        val opened = generation
        scope.launch {
            delay(RETRY_DELAYS_MS[min(attempt - 1, RETRY_DELAYS_MS.lastIndex)])
            if (opened != generation || retries[ref.key] != attempt) return@launch
            if (!isPending(ref.key)) queue.addLast(ref)
            pump()
        }
    }

    private suspend fun render(ref: SpriteRef): Outcome {
        val target = view ?: return Outcome.Failed
        val waiting = CompletableDeferred<JSONObject?>()
        answer = waiting
        requestId += 1
        val arguments = "${JSONObject.quote(ref.html)}, $FRAME_RATES, $MAX_FRAMES, $LONGEST_LOOP, $PADDING, $CANVAS"
        target.evaluateJavascript(
            "renderSprite($arguments).catch(() => ({})).then(result => $BRIDGE_NAME.postMessage(JSON.stringify({ ...result, requestId: $requestId })))", null,
        )
        val result = withTimeoutOrNull(RENDER_TIMEOUT_MS) { waiting.await() } ?: return Outcome.Failed
        if (result.optBoolean("unstyled")) return Outcome.Unstyled
        val count = result.optInt("count")
        if (count <= 0) return Outcome.Failed
        if (withTimeoutOrNull(RENDER_TIMEOUT_MS) { awaitDrawn(target) } == null || view !== target) return Outcome.Failed
        serial += 1
        return Outcome.Drawn(
            MapSprite(
                ref.key, serial, draw(target, count, result.optInt("columns", 1), result.optDouble("cellWidth"), result.optDouble("cellHeight")),
                result.optDouble("anchorX").toFloat(), result.optDouble("anchorY").toFloat(), result.optDouble("interval"), result.optBoolean("isMissingImage"),
            ),
        )
    }

    /** 스크립트가 늘어놓은 칸들이 다음 draw에 그려질 때까지 기다린다 */
    private suspend fun awaitDrawn(target: WebView) {
        val drawn = CompletableDeferred<Unit>()
        target.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
            override fun onComplete(requestId: Long) {
                drawn.complete(Unit)
            }
        })
        drawn.await()
    }

    private suspend fun draw(target: WebView, count: Int, columns: Int, cellWidth: Double, cellHeight: Double): List<Bitmap> {
        val density = context.resources.displayMetrics.density
        // 칸의 크기가 픽셀로 떨어지지 않으면 장마다 자르는 자리가 어긋나 그림이 떨려서, 떨어지는 크기로 조금 키워 뜬다.
        val width = ceil(cellWidth * density).toInt()
        val height = ceil(cellHeight * density).toInt()
        val scaleX = width / (cellWidth * density).toFloat()
        val scaleY = height / (cellHeight * density).toFloat()
        return (0 until count).chunked(columns).flatMapIndexed { row, cells ->
            // 한 번에 다 그리면 그동안 화면이 멈춰서 한 줄씩 나눠 그린다.
            if (row > 0) delay(FRAME_MS)
            val strip = createBitmap(width * cells.size, height)
            android.graphics.Canvas(strip).withScale(scaleX, scaleY) {
                translate(0f, -(row * cellHeight * density).toFloat())
                target.draw(this)
            }
            cells.indices.map { strip.straightAlpha(it * width, width) }.also { strip.recycle() }
        }
    }

    private fun escape(text: String) = text.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;")

    private companion object {
        const val BRIDGE_NAME = "todSprites"

        // 한 바퀴를 앞의 빠르기(장/초)부터 떠 보고 MAX_FRAMES장을 넘으면 다음 빠르기로 뜬다. 둘 다 60Hz 화면의 2칸, 3칸마다 장이 바뀌어 고르게 보인다.
        const val FRAME_RATES = "[30, 20]"
        const val MAX_FRAMES = 72

        // 수단 그림의 조각들은 길이가 다른 애니메이션이 같이 돌아서, 이 초 안에서 조각마다 정수 바퀴를 도는 길이를 골라 한 바퀴로 뜬다.
        const val LONGEST_LOOP = 4

        // box-shadow와 drop-shadow는 요소의 상자 밖으로 번져서 그만큼 넉넉히 뜬다.
        const val PADDING = 10

        /** 그림을 늘어놓는 문서의 한 변(CSS px) */
        const val CANVAS = 1600
        const val FRAME_MS = 16L
        const val RENDER_TIMEOUT_MS = 15_000L

        // 사진을 받지 못했거나 스타일시트 없이 열린 문서를 다시 떠 보는 간격. 끝에 닿으면 마지막 간격으로 계속한다.
        val RETRY_DELAYS_MS = longArrayOf(2_000, 5_000, 15_000, 30_000, 60_000)
    }
}
