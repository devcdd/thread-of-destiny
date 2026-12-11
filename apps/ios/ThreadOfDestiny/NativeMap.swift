@preconcurrency import KakaoMapsSDK
import UIKit
import WebKit

/// 지도 화면(apps/web/src/components/MapPage.tsx)의 카카오 지도를 네이티브 SDK로 그린다.
/// 웹뷰 안 맨 아래에 깔아서 웹의 지도 칸이 투명한 동안 비쳐 보이고, 웹 버튼이 없는 곳의 터치는 ShellWebView가 지도로 넘긴다.
/// 무엇을 어디에 그릴지는 웹이 map 메시지로 정하고, 마커의 생김새는 웹이 보낸 HTML을 MapSprites가 그림으로 떠서 쓴다.
/// 준비가 끝난 것과 실패, 누른 마커는 map 이벤트로 웹에 알린다.
@MainActor
final class NativeMap: NSObject {
    // 웹 카카오 지도의 확대 단계 4(축척 100m쯤)와 3(50m쯤)에 맞춘 값이다. 네이티브 SDK는 클수록 확대한 것이다.
    private static let closestLevel = 16
    private static let focusLevel = 17
    private static let viewName = "map"
    // 웹 MapPage의 EDGE와 같다. 두 사람을 화면에 맞출 때 프로필 사진이 가장자리에 잘리지 않게 두는 여백이다.
    private static let edge: CGFloat = 48 / 2 + 24
    private static let layers = ["pins", "trips", "tripLabels", "meeting"]

    private struct Marker {
        let layerID: String
        /// 웹이 지금 보여 달라는 그림
        var wanted: String
        /// 지도에 걸려 있는 그림과 몇 번째 장인지. 새 그림을 뜨는 동안은 앞의 그림을 그대로 둔다
        var shown: MapSprites.Sprite?
        var shownKey = ""
        /// 지도에 걸어 둔 스타일
        var style = ""
        /// 위치를 공유받아 따라가는 마커의 ID. 이름표는 수단을 따라가서 따로 옮기지 않는다
        var leader: String?
    }

    private let emit: (String, [String: Any]) -> Void
    private weak var webView: WKWebView?
    private let sprites = MapSprites()
    private var container: KMViewContainer?
    private var controller: KMController?
    private var map: KakaoMap?
    private var isShown = false
    private var failure: String?
    private var frame: CGRect = .zero
    private var blocks: [CGRect] = []
    private var isInteractive = false
    private var logoTop: CGFloat = 0
    private var scene: Scene?
    private var trips: Trips?
    private var markers: [String: Marker] = [:]
    // 그림마다 지도 SDK에 올린 장별 스타일 이름. 키는 "세대|그림 key"다.
    private var styles: [String: [String]] = [:]
    private var animationTimer: Timer?
    /// 웹이 따라가 달라고 한 수단의 trip ID와, 그 수단으로 카메라를 옮기기 시작했는지
    private var followedTrip: String?
    private var isFollowStarted = false

    init(webView: WKWebView, emit: @escaping (String, [String: Any]) -> Void) {
        self.webView = webView
        self.emit = emit
        super.init()
        sprites.onRender = { [weak self] in self?.render() }
        NotificationCenter.default.addObserver(self, selector: #selector(pause), name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(resume), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    func handle(_ message: [String: Any]) throws -> Any? {
        switch message["action"] as? String {
        case "show": show(message)
        case "hide": hide()
        case "head": sprites.setHead(message)
        case "scene":
            scene = Scene(message)
            renderScene(fitTop: message["fitTop"] as? Double)
        case "fit":
            stopFollowing()
            if let top = message["top"] as? Double { fit(top: top) }
        case "focus":
            guard let spot = Spot(message["at"]) else { throw BridgeError("at이 필요합니다") }
            stopFollowing()
            focus(spot.mapPoint, zoom: message["zoom"] as? Bool ?? false)
        case "follow":
            stopFollowing()
            followedTrip = message["id"] as? String
            startFollowing()
        case "trips":
            trips = Trips(message)
            renderTrips()
        default:
            throw BridgeError("모르는 지도 동작입니다")
        }
        return nil
    }

    private func show(_ message: [String: Any]) {
        guard let webView else { return }
        if let raw = message["frame"], let next = Self.rect(raw) { frame = next }
        blocks = (message["blocks"] as? [Any] ?? []).compactMap(Self.rect)
        isInteractive = message["interactive"] as? Bool ?? true
        if let top = message["logoTop"] as? Double { logoTop = top }
        // 웹뷰는 자기 배경색을 문서를 그리는 뷰에도 칠해서, 종이 색이 남아 있으면 지도가 가린다. 지도를 보는 동안만 비운다.
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.underPageBackgroundColor = .clear
        let container = container ?? makeContainer(in: webView)
        if container.frame != frame { container.frame = frame }
        container.isHidden = false
        if !isShown {
            isShown = true
            resume()
            // 웹은 지도 화면에 들어올 때마다 ready나 error를 새로 기다리는데, 지도는 처음 한 번만 만들어서 다시 알려 준다.
            if let failure {
                emit("map", ["event": "error", "message": failure])
            } else if map != nil {
                emit("map", ["event": "ready"])
            }
        }
        placeLogo()
    }

    private func hide() {
        guard isShown else { return }
        isShown = false
        container?.isHidden = true
        controller?.pauseEngine()
        // 다시 열 때 지난 화면의 마커가 잠깐 보이지 않게 다 지운다.
        clearMarkers()
        scene = nil
        trips = nil
        webView?.backgroundColor = .paper
        webView?.scrollView.backgroundColor = .paper
        webView?.underPageBackgroundColor = nil
    }

    /// 지도 칸 안에서 웹 버튼이 없는 곳이면 지도가 터치를 받는다. 팝업이 떠 있으면 웹이 interactive를 끈다
    func hitTarget(_ point: CGPoint, in webView: WKWebView, with event: UIEvent?) -> UIView? {
        guard isShown, isInteractive, map != nil, let container, frame.contains(point),
              !blocks.contains(where: { $0.contains(point) }) else { return nil }
        return container.hitTest(webView.convert(point, to: container), with: event) ?? container
    }

    private func makeContainer(in webView: WKWebView) -> KMViewContainer {
        SDKInitializer.InitSDK(appKey: Bundle.main.object(forInfoDictionaryKey: "KakaoNativeAppKey") as? String ?? "")
        let container = KMViewContainer(frame: frame)
        // 웹 문서(스크롤뷰)보다 아래에 깔아서 웹의 버튼과 팝업이 지도 위에 뜬다.
        webView.insertSubview(container, at: 0)
        let controller = KMController(viewContainer: container)
        controller.delegate = self
        controller.proMotionSupport = true
        self.container = container
        self.controller = controller
        _ = controller.prepareEngine()
        return container
    }

    @objc private func pause() {
        controller?.pauseEngine()
    }

    @objc private func resume() {
        guard isShown, UIApplication.shared.applicationState != .background else { return }
        controller?.activateEngine()
    }

    private func fail(_ message: String) {
        guard failure == nil else { return }
        failure = message
        emit("map", ["event": "error", "message": message])
    }

    private func setUp(_ map: KakaoMap) {
        self.map = map
        map.eventDelegate = self
        map.viewRect = container?.bounds ?? .zero
        // 웹 지도처럼 돌리거나 기울이지 않는다. 마커가 화면 기준으로 그려져서 지도가 돌면 어색하다.
        map.setGestureEnable(type: .rotate, enable: false)
        map.setGestureEnable(type: .tilt, enable: false)
        map.setGestureEnable(type: .rotateZoom, enable: false)
        // 지도의 지명보다 높은 순서에 둬야 핀과 이름표 위에 지명이 겹쳐 그려지지 않는다.
        let labels = map.getLabelManager()
        for (index, id) in Self.layers.enumerated() {
            _ = labels.addLabelLayer(option: LabelLayerOptions(layerID: id, competitionType: .none, competitionUnit: .poi, orderType: .rank, zOrder: 10001 + index))
        }
        _ = map.getShapeManager().addShapeLayer(layerID: "thread", zOrder: 10000)
        placeLogo()
        renderScene(fitTop: scene?.fitTop)
        renderTrips()
        emit("map", ["event": "ready"])
    }

    // 카카오 로고는 가리면 안 돼서, 웹 버튼이 없는 위쪽 가운데에 둔다.
    private func placeLogo() {
        map?.setLogoPosition(origin: GuiAlignment(vAlign: .top, hAlign: .center), position: CGPoint(x: 0, y: logoTop))
    }

    /// 그림을 새로 떴을 때 그 그림을 기다리던 마커를 건다
    private func render() {
        renderScene(fitTop: nil)
        renderTrips()
    }

    private func renderScene(fitTop: Double?) {
        guard let map, let scene else { return }
        for pin in scene.pins {
            place("pin:\(pin.id)", in: "pins", sprite: pin.sprite, rank: 1, at: pin.point)
        }
        removeMarkers(in: "pins", except: Set(scene.pins.map { "pin:\($0.id)" }))

        let shapes = map.getShapeManager()
        let layer = shapes.getShapeLayer(layerID: "thread")
        let styleID = "thread-\(scene.threadKey)"
        if layer?.getMapPolylineShape(shapeID: styleID) == nil {
            layer?.clearAllShapes()
            if let thread = scene.thread {
                let color = (UIColor(hex: scene.threadColor) ?? .thread).withAlphaComponent(0.9)
                shapes.addPolylineStyleSet(PolylineStyleSet(
                    styleSetID: styleID,
                    styles: [PolylineStyle(styles: [PerLevelPolylineStyle(bodyColor: color, bodyWidth: 3, strokeColor: color, strokeWidth: 1, level: 0)])],
                    capType: .round))
                let options = MapPolylineShapeOptions(shapeID: styleID, styleID: styleID, zOrder: 0)
                // 수단이 가는 자리와 같은 계산으로 점을 촘촘히 찍어서, 먼 거리에서도 마커가 실 위에 놓인다.
                options.polylines = [MapPolyline(line: (0...64).map { Spot.along(thread.from, thread.to, Double($0) / 64) }, styleIndex: 0)]
                layer?.addMapPolylineShape(options)?.show()
            }
        }
        if let fitTop { fit(top: fitTop) }
        tidy()
    }

    /// 두 사람이 다 보이는 가장 큰 확대 단계로 맞춘다. top은 뒤로 가기 버튼 밑까지의 여백이다
    private func fit(top: Double) {
        guard let map, let scene, let first = scene.pins.first else { return }
        let points = scene.pins.map(\.point)
        guard scene.pins.count > 1, scene.thread != nil else {
            map.moveCamera(CameraUpdate.make(target: first.point, zoomLevel: Self.closestLevel, mapView: map))
            return
        }
        let size = map.viewRect.size
        let area = CGRect(x: Self.edge, y: top, width: size.width - Self.edge * 2, height: size.height - top - Self.edge)
        guard area.width > 0, area.height > 0 else { return }
        var level = map.minLevel
        for candidate in stride(from: Self.closestLevel, through: map.minLevel, by: -1)
            where map.canShow(mapPoints: points, atLevel: candidate, inRect: CGRect(origin: .zero, size: area.size)) {
            level = candidate
            break
        }
        let middle = MapPoint(longitude: (first.lng + scene.pins[1].lng) / 2, latitude: (first.lat + scene.pins[1].lat) / 2)
        map.moveCamera(CameraUpdate.make(target: middle, zoomLevel: level, mapView: map)) { [weak self, weak map] in
            guard let self, let map, self.map === map else { return }
            // 위쪽 여백만큼 두 사람의 가운데가 남은 칸의 가운데로 내려오게 카메라를 반대로 옮긴다.
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            let target = map.getPosition(CGPoint(x: center.x * 2 - area.midX, y: center.y * 2 - area.midY))
            map.moveCamera(CameraUpdate.make(target: target, zoomLevel: level, mapView: map))
        }
    }

    private func focus(_ point: MapPoint, zoom: Bool) {
        guard let map else { return }
        let level = zoom ? max(map.zoomLevel, Self.focusLevel) : map.zoomLevel
        map.animateCamera(
            cameraUpdate: CameraUpdate.make(target: point, zoomLevel: level, mapView: map),
            options: CameraAnimationOptions(autoElevation: false, consecutive: false, durationInMillis: 300))
    }

    /// 따라갈 수단이 지도에 있으면 확대하며 그리로 옮긴 뒤, 그 마커가 움직이는 대로 카메라가 따라가게 한다.
    /// 수단 그림을 아직 뜨는 중이면 renderTrips가 마커를 건 뒤에 다시 부른다
    private func startFollowing() {
        guard let map, let id = followedTrip, !isFollowStarted, let poi = existingPoi("trip:\(id)") else { return }
        isFollowStarted = true
        map.animateCamera(
            cameraUpdate: CameraUpdate.make(target: poi.position, zoomLevel: max(map.zoomLevel, Self.focusLevel), mapView: map),
            options: CameraAnimationOptions(autoElevation: false, consecutive: false, durationInMillis: 300)
        ) { [weak self] in
            guard let self, self.followedTrip == id, let poi = self.existingPoi("trip:\(id)") else { return }
            self.map?.getTrackingManager().startTrackingPoi(poi)
        }
    }

    private func stopFollowing() {
        followedTrip = nil
        isFollowStarted = false
        map?.getTrackingManager().stopTracking()
    }

    private func renderTrips() {
        guard map != nil, let trips else { return }
        // 소식을 받은 뒤 지난 시간만큼 앞으로 당겨서, 그림을 기다렸다가 늦게 걸어도 제자리에서 이어 간다.
        let elapsed = Date().timeIntervalSince(trips.receivedAt)
        var ids: Set<String> = []
        for item in trips.items {
            let position = item.spot(after: elapsed)
            let remaining = max(0, item.interval / 1000 - elapsed)
            let next = remaining > 0 && item.velocity != 0 ? item.spot(after: item.interval / 1000) : nil
            ids.insert("trip:\(item.id)")
            place("trip:\(item.id)", in: "trips", sprite: item.icon, rank: 2, at: position, next: next, duration: remaining)
            if let label = item.label {
                ids.insert("label:\(item.id)")
                // 이름표는 그림이 1초마다 바뀌는데, 그때마다 따로 옮기면 수단과 어긋나 뚝뚝 끊겨 보여서 수단 위치를 따라가게 한다.
                place("label:\(item.id)", in: "tripLabels", sprite: label, rank: 3, at: position, next: next, duration: remaining, following: "trip:\(item.id)")
            }
        }
        if let meeting = trips.meeting {
            ids.formUnion(["meeting:hearts", "meeting:label"])
            place("meeting:hearts", in: "meeting", sprite: meeting.hearts, rank: 4, at: meeting.spot.mapPoint, clickable: false)
            place("meeting:label", in: "meeting", sprite: meeting.label, rank: 5, at: meeting.spot.mapPoint, clickable: false)
        }
        for layer in ["trips", "tripLabels", "meeting"] { removeMarkers(in: layer, except: ids) }
        if let followedTrip, !ids.contains("trip:\(followedTrip)") { stopFollowing() }
        startFollowing()
        tidy()
    }

    /// 마커가 없으면 만들고, 있으면 그림을 바꾼 뒤 다음 소식이 올 때까지 있을 자리로 천천히 옮긴다. 그림을 아직 뜨는 중이면 앞의 그림을 둔다
    private func place(
        _ id: String, in layerID: String, sprite ref: MapSprites.Ref, rank: Int, at position: MapPoint, next: MapPoint? = nil, duration: Double = 0,
        clickable: Bool = true, following leaderID: String? = nil
    ) {
        guard let layer = map?.getLabelManager().getLabelLayer(layerID: layerID) else { return }
        var marker = markers[id] ?? Marker(layerID: layerID, wanted: ref.key)
        marker.wanted = ref.key
        if let sprite = sprites.sprite(ref) {
            marker.shown = sprite
            marker.shownKey = ref.key
        }
        guard let sprite = marker.shown else {
            markers[id] = marker
            return
        }
        let style = styleID(sprite, key: marker.shownKey, frame: Self.frameIndex(sprite))
        let poi: Poi
        if let existing = layer.getPoi(poiID: id) {
            poi = existing
            if marker.style != style { poi.changeStyle(styleID: style, enableTransition: false) }
        } else {
            let options = PoiOptions(styleID: style, poiID: id)
            options.rank = rank
            options.clickable = clickable
            guard let added = layer.addPoi(option: options, at: position) else { return }
            poi = added
            poi.show()
            marker.leader = nil
        }
        // 따라갈 마커가 아직 그림을 기다리는 중이면 그동안은 혼자 옮긴다.
        if marker.leader == nil, let leaderID, let leader = existingPoi(leaderID) {
            poi.position = leader.position
            leader.sharePositionWithPoi(poi)
            marker.leader = leaderID
        }
        if marker.leader == nil {
            poi.position = position
            if let next, duration > 0 { poi.moveAt(next, duration: UInt(duration * 1000)) }
        }
        marker.style = style
        markers[id] = marker
    }

    private func existingPoi(_ id: String) -> Poi? {
        guard let marker = markers[id] else { return nil }
        return map?.getLabelManager().getLabelLayer(layerID: marker.layerID)?.getPoi(poiID: id)
    }

    private func removeMarkers(in layerID: String, except ids: Set<String>) {
        let layer = map?.getLabelManager().getLabelLayer(layerID: layerID)
        for (id, marker) in markers where marker.layerID == layerID && !ids.contains(id) {
            if let leaderID = marker.leader, let follower = layer?.getPoi(poiID: id) { existingPoi(leaderID)?.removeSharePositionWithPoi(follower) }
            layer?.removePoi(poiID: id)
            markers[id] = nil
        }
    }

    private static func frameIndex(_ sprite: MapSprites.Sprite) -> Int {
        guard sprite.frames.count > 1, sprite.interval > 0 else { return 0 }
        return Int(CACurrentMediaTime() / sprite.interval) % sprite.frames.count
    }

    /// 그림의 장마다 스타일을 한 번만 올린다
    private func styleID(_ sprite: MapSprites.Sprite, key: String, frame: Int) -> String {
        let entry = "\(sprite.generation)|\(key)"
        if let ids = styles[entry] { return ids[frame] }
        let labels = map?.getLabelManager()
        let ids = sprite.frames.indices.map { "\(entry)#\($0)" }
        for (index, image) in sprite.frames.enumerated() {
            labels?.addPoiStyle(PoiStyle(styleID: ids[index], styles: [PerLevelPoiStyle(iconStyle: PoiIconStyle(symbol: image, anchorPoint: sprite.anchor), level: 0)]))
        }
        styles[entry] = ids
        return ids[frame]
    }

    /// 더 쓰지 않는 그림과 스타일을 치우고, 움직이는 그림이 있으면 장을 넘길 타이머를 돌린다
    private func tidy() {
        sprites.retain(Set(markers.values.map(\.wanted)))
        let inUse = Set(markers.values.compactMap { marker in marker.shown.map { "\($0.generation)|\(marker.shownKey)" } })
        let stale = styles.filter { !inUse.contains($0.key) }
        if !stale.isEmpty {
            stale.keys.forEach { styles[$0] = nil }
            // 마커가 새 스타일로 바뀐 다음에 지워야 깜빡이지 않는다.
            DispatchQueue.main.async { [weak self] in
                MainActor.assumeIsolated {
                    guard let labels = self?.map?.getLabelManager() else { return }
                    stale.values.joined().forEach { labels.removePoiStyle($0) }
                }
            }
        }
        let isAnimating = markers.values.contains { ($0.shown?.frames.count ?? 0) > 1 }
        if !isAnimating {
            animationTimer?.invalidate()
            animationTimer = nil
        } else if animationTimer == nil {
            animationTimer = Timer.scheduledTimer(withTimeInterval: 1 / 30, repeats: true) { [weak self] _ in
                MainActor.assumeIsolated { self?.advanceFrames() }
            }
        }
    }

    private func advanceFrames() {
        guard let labels = map?.getLabelManager() else { return }
        for (id, marker) in markers {
            guard let sprite = marker.shown, sprite.frames.count > 1 else { continue }
            let style = styleID(sprite, key: marker.shownKey, frame: Self.frameIndex(sprite))
            guard style != marker.style else { continue }
            labels.getLabelLayer(layerID: marker.layerID)?.getPoi(poiID: id)?.changeStyle(styleID: style, enableTransition: false)
            markers[id]?.style = style
        }
    }

    private func clearMarkers() {
        stopFollowing()
        animationTimer?.invalidate()
        animationTimer = nil
        markers = [:]
        guard let map else { return }
        let labels = map.getLabelManager()
        for id in Self.layers { labels.getLabelLayer(layerID: id)?.clearAllItems() }
        map.getShapeManager().getShapeLayer(layerID: "thread")?.clearAllShapes()
        styles.values.joined().forEach { labels.removePoiStyle($0) }
        styles = [:]
        sprites.retain([])
    }

    private static func rect(_ raw: Any) -> CGRect? {
        guard let raw = raw as? [String: Any], let x = raw["x"] as? Double, let y = raw["y"] as? Double,
              let width = raw["width"] as? Double, let height = raw["height"] as? Double else { return nil }
        return CGRect(x: x, y: y, width: width, height: height)
    }
}

extension NativeMap: @preconcurrency MapControllerDelegate {
    func addViews() {
        let info = MapviewInfo(viewName: Self.viewName, viewInfoName: "map", defaultPosition: MapPoint(longitude: 127.0, latitude: 37.5), defaultLevel: Self.closestLevel)
        controller?.addView(info)
    }

    func addViewSucceeded(_ viewName: String, viewInfoName: String) {
        guard let map = controller?.getView(Self.viewName) as? KakaoMap else { return }
        setUp(map)
    }

    func addViewFailed(_ viewName: String, viewInfoName: String) {
        fail("지도를 띄우지 못했어요")
    }

    func containerDidResized(_ size: CGSize) {
        map?.viewRect = CGRect(origin: .zero, size: size)
    }

    func authenticationFailed(_ errorCode: Int, desc: String) {
        fail("지도 인증에 실패했어요(\(errorCode))")
    }
}

extension NativeMap: @preconcurrency KakaoMapEventDelegate {
    func poiDidTapped(kakaoMap: KakaoMap, layerID: String, poiID: String, position: MapPoint) {
        // 이름표를 눌러도 그 수단을 누른 것으로 본다.
        let id = poiID.hasPrefix("label:") ? "trip:" + poiID.dropFirst(6) : poiID
        emit("map", ["event": "tap", "id": id])
    }

    /// 수단을 따라가는 동안 사람이 지도를 끌면 따라가기를 멈추고 웹에 알린다. 확대와 회전은 따라가는 채로 둔다
    func cameraWillMove(kakaoMap: KakaoMap, by: MoveBy) {
        guard followedTrip != nil, by == .pan || by == .longTapAndDrag else { return }
        stopFollowing()
        emit("map", ["event": "unfollow"])
    }
}

private struct Geo {
    let lat: Double
    let lng: Double

    init?(_ raw: Any?) {
        guard let raw = raw as? [String: Any], let lat = raw["lat"] as? Double, let lng = raw["lng"] as? Double else { return nil }
        self.lat = lat
        self.lng = lng
    }
}

/// 지도 위의 한 곳. 좌표이거나, 두 사람을 이은 실을 따라 ratio(0~1)만큼 간 곳이다
private enum Spot {
    case point(Geo)
    case thread(from: Geo, to: Geo, ratio: Double)

    init?(_ raw: Any?) {
        guard let raw = raw as? [String: Any] else { return nil }
        if let from = Geo(raw["from"]), let to = Geo(raw["to"]), let ratio = raw["ratio"] as? Double {
            self = .thread(from: from, to: to, ratio: ratio)
        } else if let point = Geo(raw) {
            self = .point(point)
        } else {
            return nil
        }
    }

    var mapPoint: MapPoint {
        switch self {
        case let .point(geo): MapPoint(longitude: geo.lng, latitude: geo.lat)
        case let .thread(from, to, ratio): Self.along(from, to, ratio)
        }
    }

    /// 메르카토르 평면에서 곧게 그은 선 위의 자리. 지도가 그리는 실과 같은 선이라 마커가 실을 벗어나지 않는다
    static func along(_ from: Geo, _ to: Geo, _ ratio: Double) -> MapPoint {
        let y = { (lat: Double) in log(tan(Double.pi / 4 + lat * Double.pi / 360)) }
        let mercator = y(from.lat) + (y(to.lat) - y(from.lat)) * ratio
        let lat = (2 * atan(exp(mercator)) - Double.pi / 2) * 180 / Double.pi
        return MapPoint(longitude: from.lng + (to.lng - from.lng) * ratio, latitude: lat)
    }
}

private struct Scene {
    struct Pin {
        let id: String
        let lat: Double
        let lng: Double
        let sprite: MapSprites.Ref

        var point: MapPoint { MapPoint(longitude: lng, latitude: lat) }

        init?(_ raw: Any) {
            guard let raw = raw as? [String: Any], let id = raw["id"] as? String, let lat = raw["lat"] as? Double, let lng = raw["lng"] as? Double,
                  let sprite = MapSprites.Ref(raw["sprite"]) else { return nil }
            self.id = id
            self.lat = lat
            self.lng = lng
            self.sprite = sprite
        }
    }

    let pins: [Pin]
    let thread: (from: Geo, to: Geo)?
    let threadColor: String?
    let fitTop: Double?

    /// 실이 그대로면 다시 긋지 않는다
    var threadKey: String {
        guard let thread else { return "none" }
        return "\(thread.from.lat),\(thread.from.lng),\(thread.to.lat),\(thread.to.lng),\(threadColor ?? "")"
    }

    init(_ raw: [String: Any]) {
        pins = (raw["pins"] as? [Any] ?? []).compactMap(Pin.init)
        let thread = raw["thread"] as? [String: Any]
        if let from = Geo(thread?["from"]), let to = Geo(thread?["to"]) { self.thread = (from, to) } else { self.thread = nil }
        threadColor = raw["threadColor"] as? String
        fitTop = raw["fitTop"] as? Double
    }
}

private struct Trips {
    struct Item {
        let id: String
        let from: Geo
        let to: Geo
        let ratio: Double
        /// 1초에 실을 따라 가는 몫. 다음 소식이 올 때까지 이 빠르기로 옮긴다
        let velocity: Double
        /// 다음 소식까지 남은 ms
        let interval: Double
        let icon: MapSprites.Ref
        /// 만나서 멈춘 동안은 이름표가 없다
        let label: MapSprites.Ref?

        func spot(after seconds: Double) -> MapPoint {
            Spot.along(from, to, min(1, ratio + velocity * seconds))
        }

        init?(_ raw: Any) {
            guard let raw = raw as? [String: Any], let id = raw["id"] as? String, let from = Geo(raw["from"]), let to = Geo(raw["to"]),
                  let ratio = raw["ratio"] as? Double, let icon = MapSprites.Ref(raw["icon"]) else { return nil }
            self.id = id
            self.from = from
            self.to = to
            self.ratio = ratio
            velocity = raw["velocity"] as? Double ?? 0
            interval = raw["interval"] as? Double ?? 0
            self.icon = icon
            label = MapSprites.Ref(raw["label"])
        }
    }

    struct Meeting {
        let spot: Spot
        let label: MapSprites.Ref
        let hearts: MapSprites.Ref

        init?(_ raw: Any?) {
            guard let raw = raw as? [String: Any], let spot = Spot(raw["at"]), let label = MapSprites.Ref(raw["label"]), let hearts = MapSprites.Ref(raw["hearts"]) else { return nil }
            self.spot = spot
            self.label = label
            self.hearts = hearts
        }
    }

    let items: [Item]
    let meeting: Meeting?
    let receivedAt = Date()

    init(_ raw: [String: Any]) {
        items = (raw["items"] as? [Any] ?? []).compactMap(Item.init)
        meeting = Meeting(raw["meeting"])
    }
}

private extension UIColor {
    /// #rrggbb만 읽는다
    convenience init?(hex: String?) {
        guard let hex, hex.count == 7, hex.hasPrefix("#"), let value = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255, blue: CGFloat(value & 0xff) / 255, alpha: 1)
    }
}

/// 네이티브 지도가 떠 있으면 웹 버튼이 없는 지도 칸의 터치를 지도로 넘긴다
final class ShellWebView: WKWebView {
    weak var nativeMap: NativeMap?

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        nativeMap?.hitTarget(point, in: self, with: event) ?? super.hitTest(point, with: event)
    }
}
