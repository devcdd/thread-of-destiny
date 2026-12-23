package kr.co.cdd.threadofdestiny

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Choreographer
import android.view.MotionEvent
import android.view.PixelCopy
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.core.graphics.ColorUtils
import androidx.core.graphics.applyCanvas
import androidx.core.graphics.createBitmap
import androidx.core.view.isVisible
import com.kakao.vectormap.GestureType
import com.kakao.vectormap.KakaoMap
import com.kakao.vectormap.KakaoMapReadyCallback
import com.kakao.vectormap.KakaoMapSdk
import com.kakao.vectormap.LatLng
import com.kakao.vectormap.MapAuthException
import com.kakao.vectormap.MapGravity
import com.kakao.vectormap.MapLifeCycleCallback
import com.kakao.vectormap.MapView
import com.kakao.vectormap.camera.CameraAnimation
import com.kakao.vectormap.camera.CameraPosition
import com.kakao.vectormap.camera.CameraUpdateFactory
import com.kakao.vectormap.label.CompetitionType
import com.kakao.vectormap.label.Label
import com.kakao.vectormap.label.LabelLayerOptions
import com.kakao.vectormap.label.LabelOptions
import com.kakao.vectormap.label.OrderingType
import com.kakao.vectormap.label.TransformMethod
import com.kakao.vectormap.route.RouteLineOptions
import com.kakao.vectormap.route.RouteLinePattern
import com.kakao.vectormap.route.RouteLineSegment
import com.kakao.vectormap.route.RouteLineStyle
import kotlinx.coroutines.CoroutineScope
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * 지도 화면(apps/web/src/features/map/components/MapPage.tsx)의 카카오 지도를 네이티브 SDK로 그린다. iOS의 NativeMap.swift와 같은 일을 한다.
 * WebView 밑에 깔아서 웹의 지도 칸이 투명한 동안 비쳐 보이고, 웹 버튼이 없는 곳의 터치는 ShellWebView가 takeTouch로 넘긴다.
 * 무엇을 어디에 그릴지는 웹이 map 메시지로 정하고, 마커의 생김새는 웹이 보낸 HTML을 MapSprites가 그림으로 떠서 쓴다.
 * 준비가 끝난 것과 실패, 누른 마커는 emit으로 웹에 알린다. onChanged는 isShown이나 isOnTop이 바뀔 때 부른다
 */
class NativeMap(private val root: FrameLayout, scope: CoroutineScope, private val emit: (JSONObject) -> Unit, private val onChanged: () -> Unit) {
    private class Marker(val layerId: String, val transform: TransformMethod) {
        /** 웹이 지금 보여 달라는 그림 */
        var wanted = ""

        /** 지도에 걸려 있는 그림. 새 그림을 뜨는 동안은 앞의 그림을 그대로 둔다 */
        var shown: MapSprite? = null

        /** 라벨에 마지막으로 건 그림과 장 */
        var drawn: MapSprite? = null
        var frame = 0

        /** 보여 달라고 했지만 아직 걸지 못한 그림. 오래된 것부터다 */
        val waiting = ArrayDeque<String>()
        var label: Label? = null
        var rank = 0L
        var isClickable = true
        var rotation = 0.0

        /** 위치를 나눠 받는 마커. 이름표는 수단을 따라가서 따로 옮기지 않는다 */
        var leader: Marker? = null

        /** 방금 제자리에 만들어서 아직 이동을 시키지 않았다 */
        var isFresh = false

        /** 마지막으로 시킨 이동. 어디 있는지 모르면 null이다 */
        var glide: Glide? = null

        /** 빠르기가 바뀌는 때에 다음 빠르기로 이어 갈 일 */
        var nextLeg: Runnable? = null
    }

    private class WebLayer(val z: Int, val pins: List<MapPin>)

    private val context = root.context
    private val density get() = context.resources.displayMetrics.density
    private val handler = Handler(Looper.getMainLooper())
    private val sprites = MapSprites(context, scope, ::render)
    private val container = FrameLayout(context).apply { isVisible = false }
    private var view: MapView? = null
    private var map: KakaoMap? = null
    var isShown = false
        private set

    /** 팝업이나 다른 화면이 지도를 덮지 않고 있는지 */
    val isOnTop get() = isShown && isInteractive

    private var isResumed = false

    /** 확대 단계 0에서 메르카토르 1라디안의 길이(dp) */
    private var scaleAtZero = 256 / (2 * PI)

    private var frame = RectF()
    private var blocks = emptyList<RectF>()
    private var isInteractive = false
    private var isTouching = false
    private var touchedAt = 0L
    private var logoTop = 0.0
    private val gestures = HashMap<GestureType, Boolean>().apply { put(GestureType.Tilt, false) }

    private var scene: MapScene? = null
    private var drawnThread: MapScene.Thread? = null
    private var threadSerial = 0
    private var flags = emptyList<MapPin>()

    /** 웹이 markers로 보낸 층마다의 순서와 마커. 앱이 정한 층과 달리 무엇을 그릴지 앱이 모른다 */
    private val webLayers = HashMap<String, WebLayer>()

    /** 실시간 위치 점. "me"는 이 기기 위치이고 "partner"는 상대가 공유한 위치다 */
    private val dots = HashMap<String, MapDot>()
    private var deviceHeading: Double? = null

    /** 부채꼴이 가리켜야 할 방향(도)과 지금 그려 둔 방향. 목표로 화면마다 조금씩 돌려서 매끄럽게 따라간다 */
    private val headingTargets = HashMap<String, Double>()
    private val shownHeadings = HashMap<String, Double>()

    private var trips: MapTrips? = null
    private val markers = HashMap<String, Marker>()

    /** 따라가는 수단의 trip ID */
    private var followedTrip: String? = null
    private var isFollowingMe = false
    private var isFollowStarted = false
    private var followLevel = FOCUS_LEVEL
    private val startTracking = Runnable(::trackFollowed)

    /** camera로 도는 중이면 내 위치를 따라 카메라를 옮길 때도 그 회전(라디안)을 줘서 돌던 것이 멈추지 않게 한다 */
    private var pendingRotation: Double? = null
    private val clearPendingRotation = Runnable { pendingRotation = null }

    /** 지도 SDK에 올린 그림과 그 바이트 수의 합. SDK는 올린 그림을 엔진을 끌 때까지 지우지 않는다 */
    private val uploaded = HashMap<Int, MapSprite>()
    private var uploadedBytes = 0L
    private var cover: ImageView? = null
    private val restart = Runnable(::restartIfCalm)
    private val tidyUp = Runnable(::tidy)
    private val glideAgain = Runnable { renderTrips(isNews = true) }

    private var isTicking = false
    private var lastTurn = 0.0
    private val ticker = Choreographer.FrameCallback(::tick)

    init {
        root.addView(container, 0, FrameLayout.LayoutParams(0, 0))
    }

    fun handle(message: JSONObject) {
        when (message.text("action")) {
            "show" -> show(message)
            "hide" -> hide()
            "head" -> {
                sprites.setHead(message)
                render()
            }
            "scene" -> {
                scene = MapScene(message)
                renderScene(shouldFit = true)
            }
            "flags" -> {
                flags = message.optJSONArray("items").objects().mapNotNull(MapPin::of)
                renderPins("flags", "flag", flags)
                tidySoon()
            }
            "me" -> setDot(message.text("id") ?: ME, message.optJSONObject("at")?.let(MapDot::of))
            "markers" -> {
                val layer = message.text("layer") ?: throw BridgeError("layer가 필요합니다")
                webLayers[layer] = WebLayer(message.optInt("z"), message.optJSONArray("items").objects().mapNotNull(MapPin::of))
                renderWebLayers()
            }
            "camera" -> moveCamera(message)
            "gestures" -> {
                for ((name, type) in GESTURES) (message.opt(name) as? Boolean)?.let { gestures[type] = it }
                applyGestures()
            }
            "fit" -> {
                stopFollowing()
                val points = message.optJSONArray("points")?.objects()?.mapNotNull(::geoOf)
                message.number("top")?.let { fit(it, message.number("bottom"), points, message.level() ?: CLOSEST_LEVEL, message.number("edge") ?: EDGE) }
            }
            "focus" -> {
                val at = spotOf(message.optJSONObject("at")) ?: throw BridgeError("at이 필요합니다")
                stopFollowing()
                centerOn(at, if (message.optBoolean("zoom")) message.level() ?: FOCUS_LEVEL else null)
            }
            "follow" -> follow(message.text("id"), message.level() ?: FOCUS_LEVEL)
            "trips" -> {
                trips = MapTrips(message, System.currentTimeMillis())
                renderTrips(isNews = true)
            }
            else -> throw BridgeError("모르는 지도 동작입니다")
        }
    }

    fun resume() {
        isResumed = true
        view?.resume()
        // 멈춘 동안 마커가 어디까지 갔는지 몰라서, 돌아오면 제자리로 옮긴 뒤 다시 출발시킨다.
        for (marker in markers.values) if (marker.leader == null) marker.glide = null
        renderTrips(isNews = true)
    }

    fun pause() {
        isResumed = false
        view?.pause()
    }

    fun hide() {
        if (!isShown) return
        isShown = false
        isTouching = false
        stopEngine()
        removeCover()
        scene = null
        flags = emptyList()
        webLayers.clear()
        dots.clear()
        headingTargets.clear()
        shownHeadings.clear()
        trips = null
        sprites.retain(emptySet())
        container.isVisible = false
        onChanged()
    }

    fun destroy() {
        hide()
        sprites.destroy()
    }

    /** 나침반이 알려 준 기기 방향(북쪽에서 시계 방향 도). 웹을 거치지 않고 내 위치 부채꼴을 바로 돌린다 */
    fun setDeviceHeading(degrees: Double) {
        deviceHeading = degrees
        if (dots[ME]?.cone == null) return
        val isFirst = headingTargets.put(ME, degrees) == null
        if (isFirst) renderDots()
        startTicking()
    }

    /** 지도 칸 안에서 웹 버튼이 없는 곳을 누르기 시작한 터치면 손을 뗄 때까지 지도로 넘기고 true를 준다. 팝업이 떠 있으면 웹이 interactive를 끈다 */
    fun takeTouch(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
            val x = event.x / density
            val y = event.y / density
            isTouching = isShown && isInteractive && map != null && frame.contains(x, y) && blocks.none { it.contains(x, y) }
        }
        if (!isTouching) return false
        touchedAt = SystemClock.uptimeMillis()
        val moved = MotionEvent.obtain(event)
        moved.offsetLocation(-frame.left * density, -frame.top * density)
        container.dispatchTouchEvent(moved)
        moved.recycle()
        if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) isTouching = false
        return true
    }

    private fun show(message: JSONObject) {
        val wasOnTop = isOnTop
        rectOf(message.optJSONObject("frame"))?.let { frame = it }
        blocks = message.optJSONArray("blocks").objects().mapNotNull(::rectOf)
        isInteractive = message.optBoolean("interactive", true)
        message.number("logoTop")?.let { logoTop = it }
        placeContainer()
        if (!isShown) {
            isShown = true
            container.isVisible = true
            onChanged()
            startEngine(null)
        } else if (isOnTop != wasOnTop) {
            onChanged()
        }
        placeLogo()
    }

    private fun placeContainer() {
        val params = container.layoutParams as FrameLayout.LayoutParams
        val left = (frame.left * density).roundToInt()
        val top = (frame.top * density).roundToInt()
        val width = (frame.width() * density).roundToInt()
        val height = (frame.height() * density).roundToInt()
        if (params.leftMargin == left && params.topMargin == top && params.width == width && params.height == height) return
        params.setMargins(left, top, 0, 0)
        params.width = width
        params.height = height
        container.layoutParams = params
    }

    /** camera를 주면 보던 화면 그대로 엔진만 새로 켠다 */
    private fun startEngine(camera: CameraPosition?) {
        val created = MapView(context)
        view = created
        container.addView(created, 0, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        val lifeCycle = object : MapLifeCycleCallback() {
            override fun onMapDestroy() = Unit

            override fun onMapError(error: Exception) {
                if (view !== created) return
                fail(if (error is MapAuthException) "지도 인증에 실패했어요(${error.errorCode})" else "지도를 띄우지 못했어요")
            }
        }
        val ready = object : KakaoMapReadyCallback() {
            override fun getPosition(): LatLng = camera?.position ?: LatLng.from(START.lat, START.lng)

            override fun getZoomLevel() = camera?.zoomLevel ?: CLOSEST_LEVEL

            override fun onMapReady(ready: KakaoMap) {
                if (view === created) setUp(ready, camera)
            }
        }
        try {
            KakaoMapSdk.init(context.applicationContext, BuildConfig.KAKAO_NATIVE_APP_KEY)
            created.start(lifeCycle, ready)
            if (isResumed) created.resume()
        } catch (_: LinkageError) {
            // SDK에는 ARM 기기의 라이브러리만 들어 있다.
            fail("이 기기에서는 지도를 띄울 수 없어요")
        }
    }

    private fun stopEngine() {
        handler.removeCallbacks(startTracking)
        handler.removeCallbacks(clearPendingRotation)
        handler.removeCallbacks(restart)
        handler.removeCallbacks(tidyUp)
        handler.removeCallbacks(glideAgain)
        for (marker in markers.values) marker.nextLeg?.let(handler::removeCallbacks)
        Choreographer.getInstance().removeFrameCallback(ticker)
        isTicking = false
        pendingRotation = null
        isFollowStarted = false
        drawnThread = null
        markers.clear()
        uploaded.clear()
        uploadedBytes = 0
        map = null
        view?.let {
            it.finish()
            container.removeView(it)
        }
        view = null
    }

    /** 웹은 error를 받으면 카카오 JavaScript 지도로 바꾸고 hide를 보낸다 */
    private fun fail(message: String) {
        stopEngine()
        emit(JSONObject().put("event", "error").put("message", message))
    }

    private fun setUp(ready: KakaoMap, camera: CameraPosition?) {
        map = ready
        measureScale(ready)
        applyGestures()
        ready.setOnLabelClickListener { _, _, label ->
            // 이름표를 눌러도 그 수단을 누른 것으로 본다.
            emit(JSONObject().put("event", "tap").put("id", label.labelId.replaceFirst(Regex("^label:"), "trip:")))
            true
        }
        ready.setOnTerrainClickListener { _, at, _ -> emitPress("tap", at) }
        ready.setOnTerrainLongClickListener { _, at, _ -> emitPress("long", at) }
        ready.setOnCameraMoveStartListener { _, gesture ->
            // 끄는 동안에도 계속 따라가면 지도를 볼 수 없다. 확대와 회전은 따라가는 채로 둔다.
            if ((followedTrip != null || isFollowingMe) && (gesture == GestureType.Pan || gesture == GestureType.LongTapAndDrag)) {
                stopFollowing()
                emit(JSONObject().put("event", "unfollow"))
            }
        }
        ready.setOnCameraMoveEndListener { _, position, gesture -> emitCamera(position, gesture != GestureType.Unknown) }
        // 지도의 지명보다 높은 순서에 둬야 핀과 이름표 위에 지명이 겹쳐 그려지지 않는다.
        LAYERS.forEachIndexed { index, id -> addLayer(id, index * LAYER_GAP) }
        ready.routeLineManager?.addLayer(THREAD_LAYER, BASE_Z_ORDER - 1)
        camera?.let { ready.moveCamera(CameraUpdateFactory.newCameraPosition(cameraAt(Geo(it.position.latitude, it.position.longitude), it.zoomLevel, it.rotationAngle, it.tiltAngle))) }
        placeLogo()
        renderScene(shouldFit = camera == null)
        renderPins("flags", "flag", flags)
        renderDots()
        renderWebLayers()
        renderTrips(isNews = true)
        if (camera == null) emit(JSONObject().put("event", "ready")) else fadeCover()
    }

    /** SDK가 지도를 그리는 배율은 기기마다 다르고 알려 주지 않아서, 확대 단계가 딱 떨어지는 켠 직후에 잰다 */
    private fun measureScale(ready: KakaoMap) {
        val viewport = ready.viewport
        val left = ready.fromScreenPoint(viewport.left, viewport.centerY())
        val right = ready.fromScreenPoint(viewport.right, viewport.centerY())
        if (left == null || right == null || right.longitude <= left.longitude) return
        scaleAtZero = viewport.width() / density / Math.toRadians(right.longitude - left.longitude) / 2.0.pow(ready.zoomLevel)
    }

    private fun addLayer(id: String, z: Int) =
        map?.labelManager?.addLayer(LabelLayerOptions.from(id).setCompetitionType(CompetitionType.None).setOrderingType(OrderingType.Rank).setZOrder(BASE_Z_ORDER + z))

    private fun emitPress(kind: String, at: LatLng) =
        emit(JSONObject().put("event", "press").put("kind", kind).put("lat", at.latitude).put("lng", at.longitude))

    /** 카메라가 멈출 때마다 알려서, 웹이 지도가 돌았는지 보고 버튼을 바꿀 수 있게 한다 */
    private fun emitCamera(camera: CameraPosition, byUser: Boolean) = emit(
        JSONObject()
            .put("event", "camera")
            .put("lat", camera.position.latitude)
            .put("lng", camera.position.longitude)
            .put("level", camera.zoomLevel)
            .put("rotation", Math.toDegrees(camera.rotationAngle).mod(360.0))
            .put("byUser", byUser),
    )

    // 카카오 로고는 가리면 안 돼서, 웹 버튼이 없는 위쪽 가운데에 둔다.
    private fun placeLogo() {
        map?.logo?.setPosition(MapGravity.TOP or MapGravity.CENTER_HORIZONTAL, 0f, (logoTop * density).toFloat())
    }

    private fun applyGestures() {
        for ((type, isEnabled) in gestures) map?.setGestureEnable(type, isEnabled)
    }

    /** 그림을 새로 떴을 때 그 그림을 기다리던 마커를 건다 */
    private fun render() {
        renderScene(shouldFit = false)
        renderPins("flags", "flag", flags)
        renderDots()
        renderWebLayers()
        renderTrips(isNews = false)
    }

    private fun renderScene(shouldFit: Boolean) {
        val scene = scene ?: return
        if (map == null) return
        renderPins("pins", "pin", scene.pins)
        if (drawnThread != scene.thread) drawThread(scene.thread)
        if (shouldFit) scene.fitTop?.let { fit(it, scene.fitBottom, null, CLOSEST_LEVEL, EDGE) }
        tidySoon()
    }

    private fun renderPins(layerId: String, prefix: String, pins: List<MapPin>) {
        if (map == null) return
        val placed = HashSet<String>()
        for (pin in pins) {
            val id = "$prefix:${pin.id}"
            placed += id
            val marker = place(id, layerId, pin.sprite, pin.rank, pin.at, pin.isClickable, pin.transform) ?: continue
            marker.label?.let { moveStill(it, pin.at) }
            rotate(marker, pin.rotation)
        }
        removeMarkers(layerId, placed)
    }

    /** 보내지 않은 마커는 그 층에서 지운다. 누르면 웹에 "층:id"로 알린다 */
    private fun renderWebLayers() {
        val labels = map?.labelManager ?: return
        for ((name, layer) in webLayers) {
            val layerId = WEB_LAYER_PREFIX + name
            val created = labels.getLayer(layerId) ?: addLayer(layerId, layer.z)
            if (created != null && created.zOrder != BASE_Z_ORDER + layer.z) created.zOrder = BASE_Z_ORDER + layer.z
            renderPins(layerId, name, layer.pins)
        }
        tidySoon()
    }

    private fun setDot(id: String, dot: MapDot?) {
        if (dot == null) dots.remove(id) else dots[id] = dot
        // 내 방향은 나침반에서 바로 받고, 나침반이 없는 기기만 웹이 보낸 방향을 쓴다.
        val heading = dot?.takeIf { it.cone != null }?.let { (if (id == ME) deviceHeading else null) ?: it.heading }
        if (heading == null) {
            headingTargets.remove(id)
            shownHeadings.remove(id)
        } else {
            headingTargets[id] = heading
        }
        renderDots()
        startTicking()
        if (id == ME && isFollowingMe && dot != null) centerOn(dot.at, null)
    }

    private fun renderDots() {
        if (map == null) return
        val placed = HashSet<String>()
        for ((id, dot) in dots) {
            placed += "dot:$id"
            place("dot:$id", DOT_LAYER, dot.sprite, 1, dot.at)?.label?.let { moveStill(it, dot.at) }
            val cone = dot.cone ?: continue
            val heading = shownHeadings[id] ?: headingTargets[id] ?: continue
            shownHeadings[id] = heading
            placed += "cone:$id"
            val marker = place("cone:$id", DOT_LAYER, cone, 0, dot.at, isClickable = false, transform = TransformMethod.AbsoluteRotation) ?: continue
            marker.label?.let { moveStill(it, dot.at) }
            rotate(marker, heading)
        }
        removeMarkers(DOT_LAYER, placed)
        tidySoon()
    }

    private fun drawThread(thread: MapScene.Thread?) {
        val map = map ?: return
        val layer = map.routeLineManager?.getLayer(THREAD_LAYER) ?: return
        layer.removeAll()
        drawnThread = thread
        if (thread == null) return
        // 수단이 가는 자리와 같은 계산으로 점을 촘촘히 찍어서, 먼 거리에서도 마커가 실 위에 놓인다.
        val points = (0..THREAD_POINTS).map { latLng(thread.from.along(thread.to, it.toDouble() / THREAD_POINTS)) }
        val perStep = THREAD_POINTS / THREAD_STEPS
        // SDK는 무늬를 mapDpScale배로 그리고, 무늬가 되풀이되는 길이는 무늬와 distance를 더한 것의 4/3이다. 문서에 없어서 재 본 값이다.
        val unit = density / map.mapDpScale
        val distance = (STITCH_LENGTH + STITCH_GAP) * 3 / 4 - STITCH_LENGTH
        val segments = (0 until THREAD_STEPS).map { step ->
            val color = ColorUtils.blendARGB(thread.fromColor, thread.toColor, step / (THREAD_STEPS - 1f))
            RouteLineSegment.from(points.subList(step * perStep, (step + 1) * perStep + 1), RouteLineStyle.from(STITCH_WIDTH, Color.TRANSPARENT, RouteLinePattern.from(stitch(color, unit), distance * unit)))
        }
        // SDK가 앞의 실을 나중에 지울 수 있어서 그을 때마다 새 ID를 쓴다.
        threadSerial += 1
        layer.addRouteLine(RouteLineOptions.from("thread-$threadSerial", segments))
    }

    /** 실의 땀 하나. SDK가 무늬를 정사각형으로 늘리고 세로를 선이 가는 쪽으로 놓는다. 흰 테두리를 둘러 길과 지하철 선 위에서도 보이게 한다 */
    private fun stitch(color: Int, unit: Float): Bitmap {
        val size = (STITCH_LENGTH * unit).roundToInt()
        return createBitmap(size, size).applyCanvas {
            translate(size / 2f, size / 2f)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG)
            for ((inset, fill) in listOf(0f to 0xD9FFFFFF.toInt(), 1.5f * unit to color)) {
                val x = STITCH_WIDTH / 2 * unit - inset
                val y = size / 2f - inset
                paint.color = fill
                drawRoundRect(-x, -y, x, y, x, x, paint)
            }
        }.straightAlpha()
    }

    /** isNews는 웹이 새 소식을 보냈는지다. 그림만 새로 떴을 때는 움직이던 마커의 길을 건드리지 않는다 */
    private fun renderTrips(isNews: Boolean) {
        val trips = trips ?: return
        if (map == null) return
        // 웹이 계산한 뒤 지난 시간만큼 앞으로 당겨서, 늦게 받거나 그림을 기다렸다가 걸어도 제자리에서 이어 간다.
        val elapsed = max(0L, System.currentTimeMillis() - trips.computedAt) / 1000.0
        val placed = HashSet<String>()
        for (item in trips.items) {
            val at = item.motion.positionAfter(elapsed)
            val tripId = "trip:${item.id}"
            placed += tripId
            val vehicle = place(tripId, "trips", item.icon, 2, at)?.takeIf { it.label != null }
            if (vehicle != null) glide(vehicle, item.motion, elapsed, isNews)
            val labelId = "label:${item.id}"
            if (item.label == null) continue
            placed += labelId
            val label = place(labelId, "tripLabels", item.label, 3, at)
            val follower = label?.label ?: continue
            // 이름표는 그림이 1초마다 바뀌는데, 그때마다 따로 옮기면 수단과 어긋나 보여서 수단 위치를 나눠 받는다. 수단 그림을 기다리는 동안만 혼자 간다.
            if (vehicle == null) glide(label, item.motion, elapsed, isNews)
            else if (label.leader !== vehicle) {
                label.nextLeg?.let(handler::removeCallbacks)
                vehicle.label?.addSharePosition(follower)
                label.leader = vehicle
            }
        }
        trips.meeting?.let { meeting ->
            for ((id, sprite, rank) in listOf(Triple("meeting:hearts", meeting.hearts, 4L), Triple("meeting:label", meeting.label, 5L))) {
                placed += id
                place(id, "meeting", sprite, rank, meeting.at, isClickable = false)?.label?.let { moveStill(it, meeting.at) }
            }
        }
        for (layerId in listOf("trips", "tripLabels", "meeting")) removeMarkers(layerId, placed)
        sprites.prefetch(trips.prefetch)
        if (followedTrip?.let { "trip:$it" in placed } == false) stopFollowing()
        startFollowing()
        tidySoon()
    }

    /** 마커가 없으면 at에 만들고, 있으면 그림과 순서만 바꾼다. 처음 그림을 아직 뜨는 중이면 null을 준다 */
    private fun place(
        id: String, layerId: String, ref: SpriteRef, rank: Long, at: Geo, isClickable: Boolean = true, transform: TransformMethod = TransformMethod.Default,
    ): Marker? {
        val layer = map?.labelManager?.getLayer(layerId) ?: return null
        // 걸어 둔 마커의 변환은 SDK가 바꿔 주지 않는다.
        markers[id]?.takeIf { it.transform != transform }?.let { remove(id, it) }
        val marker = markers.getOrPut(id) { Marker(layerId, transform) }
        choose(marker, ref)
        val sprite = marker.shown ?: return null
        val frame = sprite.frameAt(now())
        val existing = marker.label
        if (existing != null) {
            showFrame(marker, existing, sprite, frame)
            if (marker.rank != rank) existing.changeRank(rank)
            if (marker.isClickable != isClickable) existing.isClickable = isClickable
        } else {
            val options = LabelOptions.from(id, latLng(at)).setStyles(sprite.styles[frame]).setRank(rank).setClickable(isClickable).setTransform(transform)
            marker.label = layer.addLabel(options) ?: return null
            marker.isFresh = true
            marker.frame = frame
            marker.drawn = sprite
            remember(sprite)
        }
        marker.rank = rank
        marker.isClickable = isClickable
        return marker
    }

    /** 마커에 걸 그림을 고른다. 아직 뜨는 중이면 앞의 그림을 둔다 */
    private fun choose(marker: Marker, ref: SpriteRef) {
        marker.wanted = ref.key
        val sprite = sprites.sprite(ref)
        if (sprite != null || marker.shown?.key == ref.key) {
            marker.shown = sprite ?: marker.shown
            marker.waiting.clear()
            return
        }
        // 마지막 1분의 이름표처럼 그림을 뜨는 것보다 자주 바뀌면 바라는 그림은 늘 아직이라서, 그사이 떠진 것 중 가장 새것을 건다.
        if (marker.waiting.lastOrNull() != ref.key) marker.waiting.addLast(ref.key)
        while (marker.waiting.size > MAX_WAITING) marker.waiting.removeFirst()
        val newest = marker.waiting.indexOfLast { sprites.cached(it) != null }
        if (newest < 0) return
        marker.shown = sprites.cached(marker.waiting[newest])
        repeat(newest + 1) { marker.waiting.removeFirst() }
    }

    private fun showFrame(marker: Marker, label: Label, sprite: MapSprite, frame: Int) {
        if (marker.drawn === sprite && marker.frame == frame) return
        label.changeStyles(sprite.styles[frame], false)
        marker.frame = frame
        marker.drawn = sprite
        remember(sprite)
    }

    private fun remember(sprite: MapSprite) {
        if (uploaded.put(sprite.serial, sprite) == null) uploadedBytes += sprite.bytes
    }

    /** 움직이지 않는 마커를 옮긴다. 이 함수로 한 번이라도 옮긴 마커에는 SDK가 시간을 들여 옮기는 이동을 무시해서, 수단과 이름표에는 쓰지 않는다 */
    private fun moveStill(label: Label, at: Geo) {
        val target = latLng(at)
        if (label.position != target) label.moveTo(target)
    }

    private fun rotate(marker: Marker, degrees: Double) {
        if (marker.rotation == degrees) return
        marker.rotation = degrees
        marker.label?.rotateTo(Math.toRadians(degrees).toFloat())
    }

    private fun remove(id: String, marker: Marker) {
        marker.nextLeg?.let(handler::removeCallbacks)
        marker.label?.let { label ->
            marker.leader?.label?.removeSharePosition(label)
            label.remove()
        }
        for (other in markers.values) if (other.leader === marker) other.leader = null
        markers.remove(id)
    }

    private fun removeMarkers(layerId: String, except: Set<String>) {
        for ((id, marker) in markers.filter { it.value.layerId == layerId && it.key !in except }) remove(id, marker)
    }

    /** 웹이 알려 준 빠르기로 빠르기가 바뀌는 때까지 한 번에 옮겨 둔다 */
    private fun glide(marker: Marker, motion: TripMotion, elapsed: Double, isNews: Boolean) {
        val label = marker.label ?: return
        if (!marker.isFresh && !isNews) return
        val now = now()
        val old = if (marker.isFresh) motion.still(motion.ratioAfter(elapsed), now) else marker.glide
        marker.isFresh = false
        marker.nextLeg?.let(handler::removeCallbacks)
        marker.nextLeg = null
        when (val plan = motion.plan(old, elapsed, now)) {
            GlidePlan.Keep -> Unit
            is GlidePlan.Rest -> marker.glide = plan.glide
            is GlidePlan.Go -> go(marker, label, plan.glide)
            is GlidePlan.Jump -> {
                go(marker, label, plan.glide)
                if (plan.resumes) {
                    handler.removeCallbacks(glideAgain)
                    handler.postDelayed(glideAgain, JUMP_MS)
                    return
                }
            }
        }
        chainNextLeg(marker, motion, elapsed, now)
    }

    private fun go(marker: Marker, label: Label, glide: Glide) {
        label.moveTo(latLng(glide.positionAt(glide.end)), max(1, ((glide.end - glide.startTime) * 1000).roundToInt()))
        marker.glide = glide
    }

    /** 지금 구간이 끝날 때 웹이 미리 알려 준 다음 빠르기로 바로 이어 간다. 다음 소식을 기다리면 그동안 구간 끝에 서 있다가 출발한다 */
    private fun chainNextLeg(marker: Marker, motion: TripMotion, elapsed: Double, now: Double) {
        val next = motion.next ?: return
        if (next.velocity == 0.0 || elapsed >= motion.hold || motion.hold - elapsed > TripMotion.GLIDE_AHEAD) return
        val boundary = now + motion.hold - elapsed
        // 구간 끝 바로 전에 온 소식이면 다음 구간까지 이미 걸어 두었다.
        if ((marker.glide?.end ?: 0.0) > boundary + TripMotion.DRIFT_SECONDS) return
        // 다시 건 이동은 다음 화면부터 새 빠르기로 가서, 더 빨라지는 구간으로 이어 갈 때 한 화면 먼저 건다. 느려질 때 먼저 걸면 도리어 빨리 간다.
        val lead = if (abs(next.velocity) >= abs(motion.velocityAt(elapsed))) FRAME_SECONDS else 0.0
        val step = Runnable {
            marker.nextLeg = null
            val label = marker.label ?: return@Runnable
            val end = motion.glideEnd(motion.hold)
            val start = now()
            if (end > motion.hold) go(marker, label, Glide(motion.from, motion.to, marker.glide?.ratioAt(start) ?: motion.ratioAfter(motion.hold), start, motion.ratioAfter(end), boundary + end - motion.hold))
        }
        marker.nextLeg = step
        handler.postDelayed(step, max(0.0, (motion.hold - elapsed - lead) * 1000).toLong())
    }

    /**
     * 두 사람이 다 보이는 가장 큰 확대 단계로 맞추되 closest보다 확대하지 않는다. top은 뒤로 가기 버튼 밑까지의 여백이고 edge는 나머지 세 변의 여백이다.
     * bottom을 주면 아래 여백은 edge 대신 이 값이다. given을 안 주면 두 사람 등록 위치로 맞추고, 등록 위치가 같아 실이 없으면 첫 사람에게 맞춘다
     */
    private fun fit(top: Double, bottom: Double?, given: List<Geo>?, closest: Int, edge: Double) {
        val map = map ?: return
        val points = given ?: scene?.let { scene -> scene.pins.map(MapPin::at).take(if (scene.thread != null) scene.pins.size else 1) }.orEmpty()
        val area = MapArea(frame.width().toDouble(), frame.height().toDouble(), top, bottom ?: edge, edge)
        val fit = fitPoints(points, area, scaleAtZero, closest, map.minZoomLevel) ?: return
        map.moveCamera(CameraUpdateFactory.newCameraPosition(cameraAt(fit.center, fit.level, 0.0, 0.0)))
    }

    /** level을 주면 그 단계까지 확대하고, 이미 더 확대했으면 그대로 둔다 */
    private fun centerOn(at: Geo, level: Int?) {
        val map = map ?: return
        val camera = map.cameraPosition ?: return
        val target = cameraAt(at, max(camera.zoomLevel, level ?: 0), pendingRotation ?: camera.rotationAngle, camera.tiltAngle)
        map.moveCamera(CameraUpdateFactory.newCameraPosition(target), CameraAnimation.from(FOCUS_MS))
    }

    /** 빠진 값은 지금 값을 둔다. at을 주면 따라가기를 멈추고, 주지 않으면 따라가는 채로 확대 단계와 회전만 바꾼다 */
    private fun moveCamera(message: JSONObject) {
        val map = map ?: return
        val spot = spotOf(message.optJSONObject("at"))
        if (spot != null) stopFollowing()
        val camera = map.cameraPosition ?: return
        val target = spot ?: dots[ME]?.at?.takeIf { isFollowingMe } ?: Geo(camera.position.latitude, camera.position.longitude)
        val rotation = message.number("rotation")?.let(Math::toRadians)
        val update = CameraUpdateFactory.newCameraPosition(
            cameraAt(target, message.level() ?: camera.zoomLevel, rotation ?: camera.rotationAngle, message.number("tilt")?.let(Math::toRadians) ?: camera.tiltAngle),
        )
        val duration = (message.number("durationMs") ?: FOCUS_MS.toDouble()).roundToInt()
        if (duration <= 0) {
            map.moveCamera(update)
            return
        }
        pendingRotation = rotation
        handler.removeCallbacks(clearPendingRotation)
        handler.postDelayed(clearPendingRotation, duration.toLong())
        map.moveCamera(update, CameraAnimation.from(duration))
    }

    private fun follow(id: String?, level: Int) {
        stopFollowing()
        followLevel = level
        if (id == ME) {
            isFollowingMe = true
            dots[ME]?.let { centerOn(it.at, level) }
        } else {
            followedTrip = id
            startFollowing()
        }
    }

    /**
     * 따라갈 수단이 지도에 있으면 확대하며 그리로 옮긴 뒤, 그 마커가 움직이는 대로 카메라가 따라가게 한다.
     * 카메라가 가는 동안에도 수단은 움직여서, 다 갔을 때 수단이 있을 자리로 옮겨야 따라가기를 걸 때 화면이 튀지 않는다
     */
    private fun startFollowing() {
        val glide = markers["trip:${followedTrip ?: return}"]?.glide ?: return
        if (isFollowStarted) return
        isFollowStarted = true
        centerOn(glide.positionAt(now() + (FOCUS_MS + ENGINE_DELAY_MS) / 1000.0), followLevel)
        handler.postDelayed(startTracking, FOCUS_MS.toLong())
    }

    private fun trackFollowed() {
        val label = markers["trip:${followedTrip ?: return}"]?.label ?: return
        map?.trackingManager?.startTracking(label)
    }

    private fun stopFollowing() {
        isFollowingMe = false
        followedTrip = null
        isFollowStarted = false
        handler.removeCallbacks(startTracking)
        map?.trackingManager?.stopTracking()
    }

    /** 엔진을 새로 켜면 마커를 층마다 차례로 다시 건다. 그 사이에 치우면 아직 걸지 않은 층의 그림을 버려서, 다 건 뒤에 한 번만 치운다 */
    private fun tidySoon() {
        handler.removeCallbacks(tidyUp)
        handler.post(tidyUp)
    }

    /** 더 쓰지 않는 그림을 치우고, 움직이는 그림이 있으면 화면을 그릴 때마다 장을 넘긴다 */
    private fun tidy() {
        if (map == null) return
        sprites.retain(markers.values.mapTo(HashSet()) { it.wanted } + trips?.prefetch.orEmpty().map(SpriteRef::key), markers.values.flatMapTo(HashSet()) { it.waiting })
        val inUse = markers.values.flatMapTo(HashSet()) { listOf(it.shown, it.drawn) }
        val stale = uploaded.values.filter { it !in inUse && sprites.cached(it.key) !== it }
        for (sprite in stale) uploaded.remove(sprite.serial)
        // SDK가 비트맵을 옮겨 담은 뒤에 비운다.
        if (stale.isNotEmpty()) handler.postDelayed({ stale.forEach(MapSprite::recycle) }, RECYCLE_MS)
        if (uploadedBytes - uploaded.values.sumOf(MapSprite::bytes) > MAX_STALE_BYTES) {
            handler.removeCallbacks(restart)
            handler.post(restart)
        }
        startTicking()
    }

    /**
     * SDK에는 올린 그림을 지우는 기능이 없어서, 1초마다 바뀌는 이름표를 오래 보면 메모리가 계속 는다.
     * 많이 쌓이면 보던 화면을 찍어 덮어 두고 엔진을 새로 켠다. 지도를 만지는 동안은 미룬다
     */
    private fun restartIfCalm() {
        val old = view ?: return
        val surface = old.surfaceView ?: return
        if (!isResumed || cover != null || surface.width <= 0 || surface.height <= 0) return
        if (isTouching || SystemClock.uptimeMillis() - touchedAt < CALM_MS) return
        val shot = createBitmap(surface.width, surface.height)
        val image = ImageView(context)
        cover = image
        PixelCopy.request(surface, shot, { result ->
            val camera = map?.cameraPosition
            if (view !== old || cover !== image || camera == null) {
                if (cover === image) removeCover()
                return@request
            }
            if (result == PixelCopy.SUCCESS) image.setImageBitmap(shot)
            image.scaleType = ImageView.ScaleType.FIT_XY
            container.addView(image, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
            stopEngine()
            startEngine(camera)
        }, handler)
    }

    /** 새 엔진이 지도 조각과 마커를 그릴 틈을 두고 덮어 둔 화면을 걷는다 */
    private fun fadeCover() {
        val image = cover ?: return
        image.animate().alpha(0f).setStartDelay(COVER_MS).setDuration(COVER_FADE_MS).withEndAction { if (cover === image) removeCover() }
    }

    private fun removeCover() {
        cover?.let {
            it.animate().cancel()
            container.removeView(it)
        }
        cover = null
    }

    private fun isTurning() = headingTargets.any { (id, target) -> shownHeadings[id].let { it != null && it != target } }

    private fun startTicking() {
        if (isTicking || map == null || (markers.values.none { it.shown?.isAnimated == true } && !isTurning())) return
        isTicking = true
        lastTurn = 0.0
        Choreographer.getInstance().postFrameCallback(ticker)
    }

    private fun tick(frameTimeNanos: Long) {
        isTicking = false
        val time = frameTimeNanos / 1e9
        for (marker in markers.values) {
            val sprite = marker.shown?.takeIf(MapSprite::isAnimated) ?: continue
            showFrame(marker, marker.label ?: continue, sprite, sprite.frameAt(time))
        }
        val elapsed = if (lastTurn == 0.0) FRAME_SECONDS else min(time - lastTurn, 0.1)
        turnHeadings(elapsed)
        startTicking()
        lastTurn = time
    }

    private fun turnHeadings(elapsed: Double) {
        val step = 1 - exp(-HEADING_EASE * elapsed)
        for ((id, target) in headingTargets) {
            val shown = shownHeadings[id] ?: continue
            if (shown == target) continue
            // 359도에서 1도로 갈 때 거꾸로 한 바퀴 돌지 않게 가까운 쪽으로 잰다.
            val turn = (target - shown + 540).mod(360.0) - 180
            val next = if (abs(turn) < 0.2) target else (shown + turn * step).mod(360.0)
            shownHeadings[id] = next
            markers["cone:$id"]?.let { rotate(it, next) }
        }
    }

    private fun JSONObject.level() = number("level")?.roundToInt()

    private fun latLng(at: Geo): LatLng = LatLng.from(at.lat, at.lng)

    /** height가 0보다 작아야 SDK가 확대 단계를 쓴다 */
    private fun cameraAt(at: Geo, level: Int, rotation: Double, tilt: Double): CameraPosition = CameraPosition.from(at.lat, at.lng, level, tilt, rotation, -1.0)

    private fun now() = System.nanoTime() / 1e9

    private companion object {
        val START = Geo(37.5, 127.0)
        const val ME = "me"

        // 웹 카카오 지도의 확대 단계 4(축척 100m쯤)와 3(50m쯤)에 맞춘 값이다. 네이티브 SDK는 클수록 확대한 것이다.
        const val CLOSEST_LEVEL = 16
        const val FOCUS_LEVEL = 17

        // 웹 MapPage의 EDGE와 같다. 두 사람을 화면에 맞출 때 프로필 사진이 가장자리에 잘리지 않게 두는 여백(dp)이다.
        const val EDGE = 48.0 / 2 + 24

        // 뒤에 있을수록 위에 그린다. 층마다 순서를 10씩 띄워서, 웹이 markers로 만드는 층을 z로 그 사이에 끼울 수 있다.
        const val DOT_LAYER = "me"
        val LAYERS = listOf("flags", "pins", "trips", "tripLabels", "meeting", DOT_LAYER)
        const val BASE_Z_ORDER = 10001
        const val LAYER_GAP = 10
        const val THREAD_LAYER = "thread"

        /** 웹이 markers로 만든 층의 이름 앞에 붙인다. 앱이 정한 층과 이름이 겹치지 않게 한다 */
        const val WEB_LAYER_PREFIX = "web:"

        const val THREAD_POINTS = 64

        /** 실을 몇 구간으로 나눠 색을 바꿀지. THREAD_POINTS를 나눠떨어지게 둔다 */
        const val THREAD_STEPS = 8

        // 땀의 폭과 길이, 땀 사이(dp)
        const val STITCH_WIDTH = 6f
        const val STITCH_LENGTH = 14f
        const val STITCH_GAP = 6f

        const val MAX_WAITING = 20
        const val FOCUS_MS = 300

        // 엔진은 카메라 이동과 마커 이동을 두 화면쯤 뒤에 시작한다.
        const val ENGINE_DELAY_MS = 35
        const val JUMP_MS = 100L
        const val FRAME_SECONDS = 1.0 / 60

        // 목표까지 남은 각도를 1초에 이 비율의 지수로 줄인다. 나침반이 흔들려도 부채꼴이 떨지 않고, 크게 돌 때도 0.2초쯤이면 따라간다.
        const val HEADING_EASE = 14.0

        const val RECYCLE_MS = 1_000L
        const val MAX_STALE_BYTES = 96L * 1024 * 1024
        const val CALM_MS = 3_000L
        const val COVER_MS = 2_000L
        const val COVER_FADE_MS = 200L

        val GESTURES = listOf(
            "pan" to GestureType.Pan, "zoom" to GestureType.Zoom, "rotate" to GestureType.Rotate, "tilt" to GestureType.Tilt, "rotateZoom" to GestureType.RotateZoom,
            "doubleTapZoomIn" to GestureType.OneFingerDoubleTap, "twoFingerTapZoomOut" to GestureType.TwoFingerSingleTap, "oneFingerZoom" to GestureType.OneFingerZoom,
            "longTapAndDrag" to GestureType.LongTapAndDrag,
        )
    }
}
