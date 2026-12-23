@preconcurrency import KakaoMapsSDK
import UIKit
import WebKit

/// 지도 화면(apps/web/src/features/map/components/MapPage.tsx)의 카카오 지도를 네이티브 SDK로 그린다.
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
    // 뒤에 있을수록 위에 그린다. 깃발은 두 사람 사진과 가는 수단에 가리게 맨 밑에 두고, GPS 위치(me)는 지금 그 사람이 있는 곳이라 맨 위에 둔다.
    // 층마다 순서를 10씩 띄워서, 웹이 markers로 만드는 층을 z로 그 사이에 끼울 수 있다(flags 0, pins 10, trips 20, tripLabels 30, meeting 40, me 50).
    private static let layers = ["flags", "pins", "trips", "tripLabels", "meeting", "me"]
    private static let baseZOrder = 10001
    private static let threadPoints = 64
    /// 실을 몇 구간으로 나눠 색을 바꿀지. threadPoints를 나눠떨어지게 둔다
    private static let threadSteps = 8
    private static let stitchWidth: UInt = 6
    private static let stitchGap: Float = 6
    private static let layerGap = 10
    /// 웹이 markers로 만든 층의 이름 앞에 붙인다. 앱이 정한 층과 이름이 겹치지 않게 한다
    private static let webLayerPrefix = "web:"
    // moveAt을 다시 걸면 마커가 한 화면 멈춰서 따라가는 카메라까지 튄다. 그래서 빠르기가 바뀌는 때까지, 길면 이만큼(초) 앞까지 한 번에 걸어 두고
    // 남은 시간이 glideRenew초보다 짧아진 뒤에 온 소식에서 늘려 건다.
    private static let glideAhead = 3600.0
    private static let glideRenew = 30.0
    // 수단이 있어야 할 자리에서 이 시간(초)만큼 갈 거리보다 더 벗어나 있으면 그 자리로 옮긴다. 걸어 둔 길에서 driftSeconds만큼 갈 거리보다 더 벗어나면 지금 자리에서 다시 걸어 빠르기를 조금 바꿔 따라잡는다.
    private static let snapSeconds = 0.5
    private static let driftSeconds = 0.1
    // 위 두 거리의 최소(m). 멈춰 있을 때도 이 정도 어긋난 것은 그냥 둔다.
    private static let snapMeters = 1.0
    // 따라가기를 걸기 전에 카메라를 수단으로 옮기는 시간(초)
    private static let followMove = 0.3
    // 엔진은 카메라 이동과 서 있던 마커의 moveAt을 두 화면쯤 뒤에 시작한다(초).
    private static let engineDelay = 0.035
    // 움직이는 마커에 다시 건 moveAt은 다음 화면부터 새 빠르기로 가서, 더 빨라지는 구간으로 이어 갈 때 한 화면(초) 먼저 건다.
    private static let frameTime = 1.0 / 60

    private struct Marker {
        let layerID: String
        /// 웹이 지금 보여 달라는 그림
        var wanted: String
        /// 지도에 걸려 있는 그림. 새 그림을 뜨는 동안은 앞의 그림을 그대로 둔다
        var shown: MapSprites.Sprite?
        /// 보여 달라고 했지만 아직 걸지 못한 그림. 오래된 것부터다
        var waiting: [String] = []
        /// 지도에 걸어 둔 스타일
        var style = ""
        /// 위치를 공유받아 따라가는 마커의 ID. 이름표는 수단을 따라가서 따로 옮기지 않는다
        var leader: String?
        /// 마지막으로 시킨 moveAt. 소식이 와도 이 길이 맞으면 다시 걸지 않는다
        var glide: Glide?
        /// 처음 걸 때 정한 변환. 지도 SDK는 걸고 나면 바꿀 수 없어서, 웹이 바꾸면 지웠다 다시 건다
        var transform: PoiTransformType = .default
    }

    /// 웹이 markers로 보낸 움직이지 않는 마커 하나
    private struct WebMarker {
        let id: String
        let point: MapPoint
        let sprite: MapSprites.Ref
        let rank: Int
        let clickable: Bool
        let transform: PoiTransformType
        /// 북쪽에서 시계 방향 도. 0이 아니면 그림을 이만큼 돌린다
        let rotation: Double

        init?(_ raw: Any) {
            guard let raw = raw as? [String: Any], let id = raw["id"] as? String, let lat = raw["lat"] as? Double, let lng = raw["lng"] as? Double,
                  let sprite = MapSprites.Ref(raw["sprite"]) else { return nil }
            self.id = id
            point = MapPoint(longitude: lng, latitude: lat)
            self.sprite = sprite
            rank = raw["rank"] as? Int ?? 0
            clickable = raw["clickable"] as? Bool ?? true
            transform = switch raw["transform"] as? String {
            case "absoluteRotation": .absoluteRotation
            case "keepUpright": .keepUpright
            case "decal": .decal
            case "absoluteRotationDecal": .absoluteRotationDecal
            default: .default
            }
            rotation = raw["rotation"] as? Double ?? 0
        }
    }

    /// 실 위의 몫으로 적은 moveAt. 지도 SDK의 moveAt은 메르카토르 평면에서 곧게 가서, 실 위의 몫이 시간에 비례해 바뀌는 것과 같다
    private struct Glide {
        let from: Geo
        let to: Geo
        /// 걸 때 마커가 있던 몫과 그 시각
        let start: Double
        let startTime: CFTimeInterval
        /// 다 갔을 때의 몫과 그 시각
        let target: Double
        let end: CFTimeInterval

        /// 엔진이 시킨 대로 옮기고 있으면 time에 마커가 있을 몫
        func ratio(at time: CFTimeInterval) -> Double {
            guard end > startTime else { return target }
            return start + (target - start) * min(1, max(0, (time - startTime) / (end - startTime)))
        }

        static func still(_ item: Trips.Item, at ratio: Double, time: CFTimeInterval) -> Glide {
            Glide(from: item.from, to: item.to, start: ratio, startTime: time, target: ratio, end: time)
        }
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
    // 지도 SDK는 실을 비동기로 지워서, 지우는 중인 실도 getRoute로 잡힌다. 그은 실은 SDK에 묻지 않고 여기서 기억한다.
    private var drawnThreadKey: String?
    private var threadSerial = 0
    private var threadStyles: Set<String> = []
    private var flags: [Scene.Pin] = []
    /// 웹이 markers로 보낸 층마다의 순서(z)와 마커. 앱이 정한 층과 달리 무엇을 그릴지 앱이 모른다
    private var webLayers: [String: (z: Int, items: [WebMarker])] = [:]
    /// 지도에 만들어 둔 웹 층. 층의 순서는 처음 만들 때 정해져서 z가 바뀌면 다시 만든다
    private var createdWebLayers: [String: Int] = [:]
    /// 웹이 gestures로 켜고 끈 손짓. 지도가 만들어지기 전에 오면 만든 뒤에 건다
    private var gestures: [GestureType: Bool] = [:]
    /// 실시간 위치 점. "me"는 이 기기 위치이고 "partner"는 상대가 공유한 위치다. 없으면 그 점을 지운다
    private var dots: [String: Scene.Pin] = [:]
    private var me: Scene.Pin? { dots["me"] }
    /// 점마다 북쪽을 가리키게 뜬 방향 부채꼴 그림. 웹이 cone을 보낸 점만 있다
    private var cones: [String: MapSprites.Ref] = [:]
    /// 부채꼴이 가리켜야 할 방향(도). "me"는 나침반에서, "partner"는 웹이 보낸 값에서 온다
    private var headingTargets: [String: Double] = [:]
    /// 지금 그려 둔 방향(도). 목표로 화면마다 조금씩 돌려서 매끄럽게 따라간다
    private var shownHeadings: [String: Double] = [:]
    private var deviceHeading: Double?
    private var headingLink: CADisplayLink?
    private var lastHeadingTick: CFTimeInterval?
    private var trips: Trips?
    private var markers: [String: Marker] = [:]
    // 그림마다 지도 SDK에 올린 장별 스타일 이름. 키는 그림의 serial이다.
    private var styles: [Int: [String]] = [:]
    private var frameLink: CADisplayLink?
    /// 웹이 따라가 달라고 한 수단의 trip ID와, 그 수단으로 카메라를 옮기기 시작했는지
    private var followedTrip: String?
    /// 웹이 follow에 id "me"를 보내면 내 위치 점이 옮겨질 때마다 카메라를 그리로 옮긴다
    private var isFollowingMe = false
    /// camera로 도는 중이면 내 위치를 따라 카메라를 옮길 때도 그 회전(라디안)을 줘서 돌던 것이 멈추지 않게 한다
    private var pendingRotation: Double?
    private var isFollowStarted = false
    /// 따라가기를 걸 때 이 단계까지 확대한다. 웹이 follow에 level을 주면 그 값이다
    private var followLevel = NativeMap.focusLevel
    private var isGlideScheduled = false
    /// 빠르기가 바뀌는 때에 다음 빠르기로 이어 갈 타이머. 마커 ID마다 하나다
    private var chains: [String: (token: Int, timer: DispatchSourceTimer)] = [:]
    private var chainToken = 0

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
        case "head":
            sprites.setHead(message)
            // 핀은 소식이 드물게 와서, 테마가 바뀌면 지금 마커의 그림을 바로 새 문서로 뜨게 한다. 다 뜰 때까지는 앞 그림을 둔다.
            render()
        case "scene":
            scene = Scene(message)
            renderScene(fitTop: message["fitTop"] as? Double)
        case "flags":
            flags = (message["items"] as? [Any] ?? []).compactMap(Scene.Pin.init)
            renderFlags()
        case "me":
            let key = message["id"] as? String ?? "me"
            let at = message["at"] as? [String: Any]
            dots[key] = at.flatMap(Scene.Pin.init)
            cones[key] = at.flatMap { MapSprites.Ref($0["cone"]) }
            // 내 방향은 나침반에서 바로 받고, 나침반이 없는 기기만 웹이 보낸 방향을 쓴다.
            headingTargets[key] = cones[key] == nil ? nil : (key == "me" ? deviceHeading : nil) ?? (at?["heading"] as? Double)
            if headingTargets[key] == nil { shownHeadings[key] = nil }
            renderFlags()
            startHeadingLink()
            if key == "me", isFollowingMe { moveToMe(zoom: false) }
        case "markers":
            guard let layer = message["layer"] as? String else { throw BridgeError("layer가 필요합니다") }
            let items = (message["items"] as? [Any] ?? []).compactMap(WebMarker.init)
            webLayers[layer] = (message["z"] as? Int ?? 0, items)
            renderWebMarkers()
        case "camera":
            moveCamera(message)
        case "gestures":
            for (name, type) in Self.gestureNames {
                if let enable = message[name] as? Bool { gestures[type] = enable }
            }
            applyGestures()
        case "fit":
            stopFollowing()
            // points를 주면 두 사람 등록 위치 대신 그 좌표들로 맞춘다. 웹이 처음 화면을 내 위치와 상대 위치로 맞출 때 쓴다.
            let points = (message["points"] as? [Any])?.compactMap { raw -> MapPoint? in
                guard let raw = raw as? [String: Any], let lat = raw["lat"] as? Double, let lng = raw["lng"] as? Double else { return nil }
                return MapPoint(longitude: lng, latitude: lat)
            }
            if let top = message["top"] as? Double {
                fit(
                    top: top, bottom: message["bottom"] as? Double, points: points, closest: Self.level(message["level"]) ?? Self.closestLevel,
                    edge: (message["edge"] as? Double).map { CGFloat($0) } ?? Self.edge)
            }
        case "focus":
            guard let spot = Spot(message["at"]) else { throw BridgeError("at이 필요합니다") }
            stopFollowing()
            focus(spot.mapPoint, zoom: message["zoom"] as? Bool ?? false, level: Self.level(message["level"]) ?? Self.focusLevel)
        case "follow":
            stopFollowing()
            followLevel = Self.level(message["level"]) ?? Self.focusLevel
            if message["id"] as? String == "me" {
                isFollowingMe = true
                moveToMe(zoom: true)
            } else {
                followedTrip = message["id"] as? String
                startFollowing()
            }
        case "trips":
            trips = Trips(message)
            renderTrips(isMessage: true)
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
        flags = []
        webLayers = [:]
        dots = [:]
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
        // 웹이 gestures로 따로 정하기 전에는 기울이기만 끈다. 돌려도 마커는 화면 기준으로 서 있다.
        map.setGestureEnable(type: .tilt, enable: false)
        applyGestures()
        // 지도의 지명보다 높은 순서에 둬야 핀과 이름표 위에 지명이 겹쳐 그려지지 않는다.
        let labels = map.getLabelManager()
        for (index, id) in Self.layers.enumerated() {
            _ = labels.addLabelLayer(option: LabelLayerOptions(layerID: id, competitionType: .none, competitionUnit: .poi, orderType: .rank, zOrder: Self.baseZOrder + index * Self.layerGap))
        }
        _ = map.getRouteManager().addRouteLayer(layerID: "thread", zOrder: 10000)
        placeLogo()
        renderScene(fitTop: scene?.fitTop)
        renderFlags()
        renderWebMarkers()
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
        renderFlags()
        renderWebMarkers()
        renderTrips()
    }

    /// 웹이 markers로 보낸 층을 그린다. 보내지 않은 마커는 그 층에서 지운다
    private func renderWebMarkers() {
        guard let map else { return }
        let labels = map.getLabelManager()
        for (name, created) in createdWebLayers where webLayers[name]?.z != created {
            removeMarkers(in: Self.webLayerPrefix + name, except: [])
            labels.removeLabelLayer(layerID: Self.webLayerPrefix + name)
            createdWebLayers[name] = nil
        }
        for (name, layer) in webLayers {
            let layerID = Self.webLayerPrefix + name
            if createdWebLayers[name] == nil {
                _ = labels.addLabelLayer(option: LabelLayerOptions(layerID: layerID, competitionType: .none, competitionUnit: .poi, orderType: .rank, zOrder: Self.baseZOrder + layer.z))
                createdWebLayers[name] = layer.z
            }
            var placed = Set<String>()
            for item in layer.items {
                // 누르면 웹에 "층:id"로 알린다. 깃발 층이 flag면 예전 깃발과 같은 ID가 간다.
                let id = "\(name):\(item.id)"
                placed.insert(id)
                if let marker = markers[id], marker.transform != item.transform {
                    labels.getLabelLayer(layerID: layerID)?.removePoi(poiID: id)
                    markers[id] = nil
                }
                guard let added = place(id, in: layerID, sprite: item.sprite, rank: item.rank, at: item.point, clickable: item.clickable, transform: item.transform) else { continue }
                if !added.isNew { added.poi.position = item.point }
                if added.poi.orientation != Self.radians(item.rotation) { added.poi.orientation = Self.radians(item.rotation) }
            }
            removeMarkers(in: layerID, except: placed)
        }
        tidy()
    }

    private static let gestureNames: [(String, GestureType)] = [
        ("pan", .pan), ("zoom", .zoom), ("rotate", .rotate), ("tilt", .tilt), ("rotateZoom", .rotateZoom),
        ("doubleTapZoomIn", .doubleTapZoomIn), ("twoFingerTapZoomOut", .twoFingerTapZoomOut), ("oneFingerZoom", .oneFingerZoom),
        ("longTapAndDrag", .longTapAndDrag),
    ]

    private func applyGestures() {
        guard let map else { return }
        for (type, enable) in gestures { map.setGestureEnable(type: type, enable: enable) }
    }

    /// 웹에서 온 확대 단계. JSON 숫자라 소수로 올 수도 있다
    private static func level(_ raw: Any?) -> Int? {
        (raw as? Double).map { Int($0.rounded()) }
    }

    /// 깃발과 내 위치 점은 화면을 맞출 때 세지 않아서 핀과 따로 둔다
    private func renderFlags() {
        guard map != nil else { return }
        for flag in flags {
            placeStill("flag:\(flag.id)", in: "flags", sprite: flag.sprite, rank: flag.rank, at: flag.point)
        }
        removeMarkers(in: "flags", except: Set(flags.map { "flag:\($0.id)" }))
        var placed = Set<String>()
        for (key, dot) in dots {
            placeStill("dot:\(key)", in: "me", sprite: dot.sprite, rank: 1, at: dot.point)
            placed.insert("dot:\(key)")
            // 부채꼴은 점 밑에 깔고, 방향을 모르면 그리지 않는다.
            guard let cone = cones[key], let target = headingTargets[key] else { continue }
            let shown = shownHeadings[key] ?? target
            shownHeadings[key] = shown
            if let added = place("cone:\(key)", in: "me", sprite: cone, rank: 0, at: dot.point, clickable: false, transform: .absoluteRotation) {
                if !added.isNew { added.poi.position = dot.point }
                added.poi.orientation = Self.radians(shown)
            }
            placed.insert("cone:\(key)")
        }
        removeMarkers(in: "me", except: placed)
        tidy()
    }

    private func renderScene(fitTop: Double?) {
        guard let map, let scene else { return }
        for pin in scene.pins {
            placeStill(pin.poiID, in: "pins", sprite: pin.sprite, rank: 1, at: pin.point, clickable: pin.clickable)
        }
        removeMarkers(in: "pins", except: Set(scene.pins.map(\.poiID)))

        let routes = map.getRouteManager()
        let layer = routes.getRouteLayer(layerID: "thread")
        let styleID = "thread-\(scene.threadKey)"
        if let layer, drawnThreadKey != scene.threadKey {
            layer.clearAllRoutes()
            drawnThreadKey = scene.thread == nil ? scene.threadKey : nil
            if let thread = scene.thread {
                // 도형 선은 점선을 못 그려서 길 안내 선의 무늬로 땀을 찍는다. 구간마다 색을 달리해 두 사람 색을 잇는다.
                let from = UIColor(hex: scene.threadColors.from) ?? .thread
                let to = UIColor(hex: scene.threadColors.to) ?? .thread
                let styleSet = RouteStyleSet(styleID: styleID)
                for step in 0..<Self.threadSteps {
                    let color = from.mixed(with: to, ratio: Double(step) / Double(Self.threadSteps - 1))
                    styleSet.addPattern(RoutePattern(pattern: Self.stitch(color), distance: Self.stitchGap, symbol: nil, pinStart: false, pinEnd: false))
                    styleSet.addStyle(RouteStyle(styles: [PerLevelRouteStyle(width: Self.stitchWidth, color: .clear, strokeWidth: 0, strokeColor: .clear, level: 0, patternIndex: step)]))
                }
                if threadStyles.insert(styleID).inserted { routes.addRouteStyleSet(styleSet) }
                // 수단이 가는 자리와 같은 계산으로 점을 촘촘히 찍어서, 먼 거리에서도 마커가 실 위에 놓인다.
                let points = (0...Self.threadPoints).map { Spot.along(thread.from, thread.to, Double($0) / Double(Self.threadPoints)) }
                let perStep = Self.threadPoints / Self.threadSteps
                // 지우는 중인 실과 ID가 겹치지 않게 그을 때마다 새 ID를 쓴다.
                threadSerial += 1
                let options = RouteOptions(routeID: "thread-\(threadSerial)", styleID: styleID, zOrder: 0)
                options.segments = (0..<Self.threadSteps).map { step in
                    RouteSegment(points: Array(points[(step * perStep)...((step + 1) * perStep)]), styleIndex: UInt(step))
                }
                if let route = layer.addRoute(option: options) {
                    route.show()
                    drawnThreadKey = scene.threadKey
                }
            }
        }
        if let fitTop { fit(top: fitTop, bottom: scene.fitBottom) }
        tidy()
    }

    /// 실의 땀 하나. 흰 테두리를 둘러 길과 지하철 선 위에서도 보이게 한다
    private static func stitch(_ color: UIColor) -> UIImage {
        let size = CGSize(width: 14, height: 6)
        return UIGraphicsImageRenderer(size: size).image { _ in
            UIColor.white.withAlphaComponent(0.85).setFill()
            UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: size.height / 2).fill()
            color.setFill()
            UIBezierPath(roundedRect: CGRect(origin: .zero, size: size).insetBy(dx: 1.5, dy: 1.5), cornerRadius: (size.height - 3) / 2).fill()
        }
    }

    /// 두 사람이 다 보이는 가장 큰 확대 단계로 맞추되 closest보다 확대하지 않는다. top은 뒤로 가기 버튼 밑까지의 여백이고 edge는 나머지 세 변의 여백이다.
    /// bottom을 주면 아래 여백은 edge 대신 이 값이다. 웹이 지도 아래를 덮은 알약 위로 맞출 때 준다. points를 안 주면 두 사람 등록 위치로 맞춘다
    private func fit(top: Double, bottom: Double? = nil, points given: [MapPoint]? = nil, closest: Int = NativeMap.closestLevel, edge: CGFloat = NativeMap.edge) {
        guard let map else { return }
        // 등록 위치가 같아 실이 없으면 첫 사람에게 맞춘다.
        let points = given ?? scene.map { $0.thread != nil ? $0.pins.map(\.point) : $0.pins.prefix(1).map(\.point) } ?? []
        guard let first = points.first else { return }
        let isApart = points.contains { $0.wgsCoord.latitude != first.wgsCoord.latitude || $0.wgsCoord.longitude != first.wgsCoord.longitude }
        guard isApart else {
            map.moveCamera(CameraUpdate.make(target: first, zoomLevel: closest, rotation: 0, tilt: 0, mapView: map))
            return
        }
        let size = map.viewRect.size
        let area = CGRect(x: edge, y: top, width: size.width - edge * 2, height: size.height - top - (bottom.map { CGFloat($0) } ?? edge))
        guard area.width > 0, area.height > 0 else { return }
        // canShow는 북쪽이 위인 지도로 재서, 돌려 둔 지도도 북쪽으로 되돌리며 맞춘다.
        var level = map.minLevel
        for candidate in stride(from: closest, through: map.minLevel, by: -1)
            where map.canShow(mapPoints: points, atLevel: candidate, inRect: CGRect(origin: .zero, size: area.size)) {
            level = candidate
            break
        }
        let lats = points.map(\.wgsCoord.latitude), lngs = points.map(\.wgsCoord.longitude)
        let middle = MapPoint(longitude: (lngs.min()! + lngs.max()!) / 2, latitude: (lats.min()! + lats.max()!) / 2)
        map.moveCamera(CameraUpdate.make(target: middle, zoomLevel: level, rotation: 0, tilt: 0, mapView: map)) { [weak self, weak map] in
            guard let self, let map, self.map === map else { return }
            // 위쪽 여백만큼 두 사람의 가운데가 남은 칸의 가운데로 내려오게 카메라를 반대로 옮긴다.
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            let target = map.getPosition(CGPoint(x: center.x * 2 - area.midX, y: center.y * 2 - area.midY))
            map.moveCamera(CameraUpdate.make(target: target, zoomLevel: level, rotation: 0, tilt: 0, mapView: map))
        }
    }

    private func focus(_ point: MapPoint, zoom: Bool, level focusLevel: Int) {
        guard let map else { return }
        let level = zoom ? max(map.zoomLevel, focusLevel) : map.zoomLevel
        map.animateCamera(
            cameraUpdate: CameraUpdate.make(target: point, zoomLevel: level, mapView: map),
            options: CameraAnimationOptions(autoElevation: false, consecutive: false, durationInMillis: 300))
    }

    /// 따라갈 수단이 지도에 있으면 확대하며 그리로 옮긴 뒤, 그 마커가 움직이는 대로 카메라가 따라가게 한다.
    /// 수단 그림을 아직 뜨는 중이면 renderTrips가 마커를 건 뒤에 다시 부른다
    private func startFollowing() {
        guard let map, let id = followedTrip, !isFollowStarted, let poi = existingPoi("trip:\(id)") else { return }
        isFollowStarted = true
        // 카메라가 가는 동안에도 수단은 움직여서, 다 갔을 때 수단이 있을 자리로 옮겨야 따라가기를 걸 때 화면이 튀지 않는다.
        var target = poi.position
        if let trips, let item = trips.items.first(where: { $0.id == id }) {
            let elapsed = Date().timeIntervalSince(trips.computedAt)
            let lead = Self.followMove + Self.engineDelay
            target = item.spot(ratio: item.ratio(of: poi.position) + item.ratio(after: elapsed + lead) - item.ratio(after: elapsed))
        }
        map.animateCamera(
            cameraUpdate: CameraUpdate.make(target: target, zoomLevel: max(map.zoomLevel, followLevel), mapView: map),
            options: CameraAnimationOptions(autoElevation: false, consecutive: false, durationInMillis: UInt(Self.followMove * 1000))
        ) { [weak self] in
            guard let self, self.followedTrip == id, let poi = self.existingPoi("trip:\(id)") else { return }
            self.map?.getTrackingManager().startTrackingPoi(poi)
        }
    }

    /// 내 위치 점은 웹이 위치를 받을 때마다 새로 찍어서, 마커를 붙잡는 대신 카메라를 그때마다 옮긴다
    private func moveToMe(zoom: Bool) {
        guard let map, let me else { return }
        let level = zoom ? max(map.zoomLevel, followLevel) : map.zoomLevel
        map.animateCamera(
            cameraUpdate: pendingRotation.map { CameraUpdate.make(target: me.point, zoomLevel: level, rotation: $0, tilt: map.tiltAngle, mapView: map) }
                ?? CameraUpdate.make(target: me.point, zoomLevel: level, mapView: map),
            options: CameraAnimationOptions(autoElevation: false, consecutive: false, durationInMillis: 300))
    }

    /// 웹이 camera로 보낸 대로 카메라를 옮긴다. 빠진 값은 지금 값을 둔다.
    /// at을 주면 따라가기를 멈추고, 주지 않으면 따라가는 채로 확대 단계와 회전만 바꾼다
    private func moveCamera(_ message: [String: Any]) {
        guard let map else { return }
        let spot = Spot(message["at"])
        if spot != nil { stopFollowing() }
        let size = map.viewRect.size
        let center = map.getPosition(CGPoint(x: size.width / 2, y: size.height / 2))
        let target = spot?.mapPoint ?? (isFollowingMe ? me?.point : nil) ?? center
        let rotation = (message["rotation"] as? Double).map(Self.radians)
        let update = CameraUpdate.make(
            target: target,
            zoomLevel: Self.level(message["level"]) ?? map.zoomLevel,
            rotation: rotation ?? map.rotationAngle,
            tilt: (message["tilt"] as? Double).map(Self.radians) ?? map.tiltAngle,
            mapView: map)
        let duration = message["durationMs"] as? Double ?? 300
        guard duration > 0 else {
            map.moveCamera(update)
            return
        }
        pendingRotation = rotation
        map.animateCamera(cameraUpdate: update, options: CameraAnimationOptions(autoElevation: false, consecutive: false, durationInMillis: UInt(duration))) { [weak self] in
            self?.pendingRotation = nil
        }
    }

    private func stopFollowing() {
        isFollowingMe = false
        followedTrip = nil
        isFollowStarted = false
        map?.getTrackingManager().stopTracking()
    }

    /// isMessage는 웹이 새 소식을 보냈는지다. 그림만 새로 떴을 때는 움직이던 마커의 길을 건드리지 않는다
    private func renderTrips(isMessage: Bool = false) {
        guard map != nil, let trips else { return }
        // 웹이 계산한 뒤 지난 시간만큼 앞으로 당겨서, 늦게 받거나 그림을 기다렸다가 걸어도 제자리에서 이어 간다.
        let elapsed = Date().timeIntervalSince(trips.computedAt)
        var ids: Set<String> = []
        for item in trips.items {
            let tripID = "trip:\(item.id)"
            let position = item.spot(after: elapsed)
            ids.insert(tripID)
            if let placed = place(tripID, in: "trips", sprite: item.icon, rank: 2, at: position), placed.isNew || isMessage {
                glide(tripID, placed.poi, item, elapsed: elapsed, isNew: placed.isNew)
            }
            guard let label = item.label else { continue }
            let labelID = "label:\(item.id)"
            ids.insert(labelID)
            guard let placed = place(labelID, in: "tripLabels", sprite: label, rank: 3, at: position) else { continue }
            // 이름표는 그림이 1초마다 바뀌는데, 그때마다 따로 옮기면 수단과 어긋나 보여서 수단 위치를 나눠 받는다. 수단 그림을 기다리는 동안만 혼자 간다.
            if markers[labelID]?.leader == nil, let leader = existingPoi(tripID) {
                leader.sharePositionWithPoi(placed.poi)
                markers[labelID]?.leader = tripID
            } else if markers[labelID]?.leader == nil, placed.isNew || isMessage {
                glide(labelID, placed.poi, item, elapsed: elapsed, isNew: placed.isNew)
            }
        }
        if let meeting = trips.meeting {
            ids.formUnion(["meeting:hearts", "meeting:label"])
            placeStill("meeting:hearts", in: "meeting", sprite: meeting.hearts, rank: 4, at: meeting.spot.mapPoint, clickable: false)
            placeStill("meeting:label", in: "meeting", sprite: meeting.label, rank: 5, at: meeting.spot.mapPoint, clickable: false)
        }
        for layer in ["trips", "tripLabels", "meeting"] { removeMarkers(in: layer, except: ids) }
        sprites.prefetch(trips.prefetch)
        if let followedTrip, !ids.contains("trip:\(followedTrip)") { stopFollowing() }
        startFollowing()
        tidy()
    }

    /// 마커가 없으면 position에 만들고, 있으면 그림만 바꾼다. 그림을 아직 뜨는 중이면 앞의 그림을 두고, 처음 그림을 기다리는 동안은 nil을 준다
    private func place(_ id: String, in layerID: String, sprite ref: MapSprites.Ref, rank: Int, at position: MapPoint, clickable: Bool = true, transform: PoiTransformType = .default) -> (poi: Poi, isNew: Bool)? {
        guard let layer = map?.getLabelManager().getLabelLayer(layerID: layerID) else { return nil }
        var marker = markers[id] ?? Marker(layerID: layerID, wanted: ref.key)
        marker.wanted = ref.key
        if let sprite = sprites.sprite(ref) {
            marker.shown = sprite
            marker.waiting = []
        } else if marker.shown?.key == ref.key {
            marker.waiting = []
        } else {
            // 마지막 1분의 이름표처럼 그림을 뜨는 것보다 자주 바뀌면 바라는 그림은 늘 아직이라서, 그사이 떠진 것 중 가장 새것을 건다.
            if marker.waiting.last != ref.key { marker.waiting = Array((marker.waiting + [ref.key]).suffix(20)) }
            if let index = marker.waiting.lastIndex(where: { sprites.cached($0) != nil }) {
                marker.shown = sprites.cached(marker.waiting[index])
                marker.waiting.removeFirst(index + 1)
            }
        }
        defer { markers[id] = marker }
        guard let sprite = marker.shown else { return nil }
        let style = styleID(sprite, frame: Self.frameIndex(sprite))
        if let existing = layer.getPoi(poiID: id) {
            if marker.style != style { existing.changeStyle(styleID: style, enableTransition: false) }
            marker.style = style
            return (existing, false)
        }
        let options = PoiOptions(styleID: style, poiID: id)
        options.rank = rank
        options.clickable = clickable
        options.transformType = transform
        guard let added = layer.addPoi(option: options, at: position) else { return nil }
        added.show()
        marker.style = style
        marker.transform = transform
        marker.leader = nil
        marker.glide = nil
        return (added, true)
    }

    /// 움직이지 않는 마커(핀, 만난 자리)는 바로 그 자리에 둔다
    private func placeStill(_ id: String, in layerID: String, sprite: MapSprites.Ref, rank: Int, at position: MapPoint, clickable: Bool = true) {
        guard let placed = place(id, in: layerID, sprite: sprite, rank: rank, at: position, clickable: clickable), !placed.isNew else { return }
        placed.poi.position = position
    }

    /// 웹이 알려 준 빠르기로 빠르기가 바뀌는 때까지 한 번에 옮겨 둔다. 소식이 와도 걸어 둔 길이 맞으면 그대로 두고,
    /// 빠르기나 멈출 때가 바뀌었거나, 마커가 걸어 둔 길에서 벗어났거나, 걸어 둔 길의 끝이 가까울 때만 다시 건다.
    /// 지도 SDK는 position을 한 번이라도 넣은 마커의 moveAt을 무시해서 수단은 moveAt으로만 옮긴다. 순간이동도 1ms짜리 moveAt이다
    private func glide(_ id: String, _ poi: Poi, _ item: Trips.Item, elapsed: Double, isNew: Bool) {
        cancelChain(id)
        let now = CACurrentMediaTime()
        let current = item.ratio(after: elapsed)
        let end = item.glideEnd(after: elapsed, ahead: Self.glideAhead)
        let endTime = now + end - elapsed
        // 빠르기가 바뀌기 바로 전의 소식이면 엔진이 이미 다음 빠르기로 가고 있을 수 있어서, 둘 중 빠른 쪽으로 벗어난 정도를 잰다.
        let speed = max(item.speed(at: elapsed), item.speed(at: elapsed + Self.snapSeconds))
        let actual = isNew ? current : item.ratio(of: poi.position)
        let gap = item.meters(actual, current)
        // 웹이 시계를 다시 맞췄거나 앱이 멈췄다 돌아와서 많이 어긋났으면, 빠르기를 바꿔 따라잡지 않고 제자리로 옮긴 뒤 곧 다시 출발한다.
        if gap > max(Self.snapMeters, speed * Self.snapSeconds) {
            poi.moveAt(item.spot(ratio: current), duration: 1)
            markers[id]?.glide = .still(item, at: current, time: now)
            if end > elapsed || item.next != nil { scheduleGlide() }
            return
        }
        defer { chainNextLeg(id, item, elapsed: elapsed, now: now) }
        let tolerance = max(Self.snapMeters, speed * Self.driftSeconds)
        let old = markers[id]?.glide.flatMap { $0.from == item.from && $0.to == item.to ? $0 : nil }
        // 마커가 걸어 둔 길에서 벗어났을 때만 다시 건다. 엔진은 새 마커의 그림 스타일을 다 올린 뒤에야 moveAt을 시작해서 처음에는 뒤처지지만, 그 길을 따라가면 끝에서 제자리에 닿는다.
        // 있어야 할 자리와 견주면 뒤처진 만큼 소식마다 다시 걸게 되고, 다시 건 화면마다 마커가 멈춰서 더 뒤처진다.
        if !isNew, let old, item.meters(old.ratio(at: now), actual) <= tolerance,
           item.meters(old.target, item.ratio(after: elapsed + old.end - now)) <= tolerance,
           old.end - now > Self.glideRenew || endTime <= old.end + Self.driftSeconds {
            return
        }
        guard end > elapsed else {
            // 멈출 때다. 앞의 moveAt이 이 자리를 지나 더 가려던 참이면 여기에 세운다.
            if let glide = markers[id]?.glide, glide.end > now, old == nil || item.meters(glide.target, current) > tolerance {
                poi.moveAt(item.spot(ratio: current), duration: 1)
            }
            markers[id]?.glide = .still(item, at: current, time: now)
            return
        }
        let target = item.ratio(after: end)
        poi.moveAt(item.spot(ratio: target), duration: UInt(max(1, ((end - elapsed) * 1000).rounded())))
        markers[id]?.glide = Glide(from: item.from, to: item.to, start: actual, startTime: now, target: target, end: endTime)
    }

    /// 지금 구간이 끝날 때 웹이 미리 알려 준 다음 빠르기로 바로 이어 간다. 다음 소식을 기다리면 그동안 구간 끝에 서 있다가 출발한다
    private func chainNextLeg(_ id: String, _ item: Trips.Item, elapsed: Double, now: CFTimeInterval) {
        let legEnd = item.hold / 1000
        guard let next = item.next, next.velocity != 0, elapsed < legEnd, legEnd - elapsed <= Self.glideAhead else { return }
        let boundary = now + legEnd - elapsed
        // 구간 끝 바로 전에 온 소식이면 다음 구간까지 이미 걸어 두었다. 다시 걸면 그 화면에 마커가 멈춘다.
        if let glide = markers[id]?.glide, glide.end > boundary + Self.driftSeconds { return }
        chainToken += 1
        let token = chainToken
        let timer = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
        // 다시 건 화면에는 마커가 거의 서 있어서, 느려지는 구간으로 이어 갈 때 먼저 걸면 빠른 구간의 한 화면 거리를 느린 구간에서 따라잡느라 빨리 간다.
        let lead = abs(next.velocity) >= abs(item.leg(at: elapsed).velocity) ? Self.frameTime : 0
        timer.schedule(deadline: .now() + max(0, legEnd - elapsed - lead), leeway: .milliseconds(1))
        timer.setEventHandler { [weak self] in
            MainActor.assumeIsolated {
                guard let self, self.chains[id]?.token == token else { return }
                self.cancelChain(id)
                let end = item.glideEnd(after: legEnd, ahead: Self.glideAhead)
                guard end > legEnd, let poi = self.existingPoi(id) else { return }
                let target = item.ratio(after: end)
                poi.moveAt(item.spot(ratio: target), duration: UInt(max(1, ((end - legEnd) * 1000).rounded())))
                self.markers[id]?.glide = Glide(
                    from: item.from, to: item.to, start: item.ratio(of: poi.position), startTime: CACurrentMediaTime(), target: target, end: boundary + end - legEnd)
            }
        }
        chains[id] = (token, timer)
        timer.resume()
    }

    private func cancelChain(_ id: String) {
        chains[id]?.timer.cancel()
        chains[id] = nil
    }

    /// 순간이동한 수단이 다음 소식까지 서 있지 않게, 엔진이 옮겨 놓은 뒤에 다시 출발시킨다
    private func scheduleGlide() {
        guard !isGlideScheduled else { return }
        isGlideScheduled = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in
            MainActor.assumeIsolated {
                self?.isGlideScheduled = false
                self?.renderTrips(isMessage: true)
            }
        }
    }

    private func existingPoi(_ id: String) -> Poi? {
        guard let marker = markers[id] else { return nil }
        return map?.getLabelManager().getLabelLayer(layerID: marker.layerID)?.getPoi(poiID: id)
    }

    private func removeMarkers(in layerID: String, except ids: Set<String>) {
        let layer = map?.getLabelManager().getLabelLayer(layerID: layerID)
        for (id, marker) in markers where marker.layerID == layerID && !ids.contains(id) {
            cancelChain(id)
            if let leaderID = marker.leader, let follower = layer?.getPoi(poiID: id) { existingPoi(leaderID)?.removeSharePositionWithPoi(follower) }
            layer?.removePoi(poiID: id)
            markers[id] = nil
        }
    }

    private static func frameIndex(_ sprite: MapSprites.Sprite, at time: CFTimeInterval = CACurrentMediaTime()) -> Int {
        guard sprite.frames.count > 1, sprite.interval > 0 else { return 0 }
        return Int(time / sprite.interval) % sprite.frames.count
    }

    /// 그림의 장마다 스타일을 한 번만 올린다. 지운 이름을 다시 올리면 SDK가 지우기와 올리기를 어떤 차례로 할지 몰라서, 그림을 뜰 때마다 새로 매긴 serial로 짓는다
    private func styleID(_ sprite: MapSprites.Sprite, frame: Int) -> String {
        if let ids = styles[sprite.serial] { return ids[frame] }
        let labels = map?.getLabelManager()
        let ids = sprite.frames.indices.map { "\(sprite.serial)#\($0)" }
        for (index, image) in sprite.frames.enumerated() {
            labels?.addPoiStyle(PoiStyle(styleID: ids[index], styles: [PerLevelPoiStyle(iconStyle: PoiIconStyle(symbol: image, anchorPoint: sprite.anchor), level: 0)]))
        }
        styles[sprite.serial] = ids
        return ids[frame]
    }

    /// 더 쓰지 않는 그림과 스타일을 치우고, 움직이는 그림이 있으면 화면을 그릴 때마다 장을 넘긴다
    private func tidy() {
        sprites.retain(Set(markers.values.map(\.wanted)).union(trips?.prefetch.map(\.key) ?? []), spare: Set(markers.values.flatMap(\.waiting)))
        let inUse = Set(markers.values.compactMap { $0.shown?.serial })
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
            frameLink?.invalidate()
            frameLink = nil
        } else if frameLink == nil {
            // 타이머로 넘기면 화면이 바뀌는 때와 어긋나 장마다 머무는 시간이 들쭉날쭉하다. 화면을 그릴 때마다 그 화면이 보일 시각의 장을 건다.
            let link = CADisplayLink(target: FrameTicker(self), selector: #selector(FrameTicker.tick(_:)))
            link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            link.add(to: .main, forMode: .common)
            frameLink = link
        }
    }

    /// 나침반이 알려 준 기기 방향(북쪽에서 시계 방향 도). 웹을 거치지 않고 내 위치 부채꼴을 바로 돌린다
    func setDeviceHeading(_ degrees: Double) {
        deviceHeading = degrees
        guard cones["me"] != nil, dots["me"] != nil else { return }
        let isFirst = headingTargets["me"] == nil
        headingTargets["me"] = degrees
        // 처음 방향을 알게 됐으면 부채꼴부터 건다.
        if isFirst { renderFlags() }
        startHeadingLink()
    }

    private static func radians(_ degrees: Double) -> Double { degrees * .pi / 180 }

    /// 목표 방향과 그려 둔 방향이 다르면 화면마다 돌리고, 다 맞으면 멈춘다
    private func startHeadingLink() {
        guard headingLink == nil, headingTargets.contains(where: { shownHeadings[$0.key] != $0.value }) else { return }
        let link = CADisplayLink(target: FrameTicker(self), selector: #selector(FrameTicker.turn(_:)))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
        link.add(to: .main, forMode: .common)
        headingLink = link
        lastHeadingTick = nil
    }

    private func stopHeadingLink() {
        headingLink?.invalidate()
        headingLink = nil
    }

    // 목표까지 남은 각도를 1초에 이 비율의 지수로 줄인다. 나침반이 흔들려도 부채꼴이 떨지 않고, 크게 돌 때도 0.2초쯤이면 따라간다.
    private static let headingEase = 14.0

    fileprivate func turnHeadings(at time: CFTimeInterval) {
        let elapsed = lastHeadingTick.map { min(time - $0, 0.1) } ?? 1.0 / 60
        lastHeadingTick = time
        let step = 1 - exp(-Self.headingEase * elapsed)
        let layer = map?.getLabelManager().getLabelLayer(layerID: "me")
        var isSettled = true
        for (key, target) in headingTargets {
            let shown = shownHeadings[key] ?? target
            // 359도에서 1도로 갈 때 거꾸로 한 바퀴 돌지 않게 가까운 쪽으로 잰다.
            let turn = (target - shown + 540).truncatingRemainder(dividingBy: 360) - 180
            let next = abs(turn) < 0.2 ? target : shown + turn * step
            if next != target { isSettled = false }
            let normalized = (next.truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360)
            shownHeadings[key] = normalized == target ? target : normalized
            layer?.getPoi(poiID: "cone:\(key)")?.orientation = Self.radians(normalized)
        }
        if isSettled { stopHeadingLink() }
    }

    fileprivate func advanceFrames(at time: CFTimeInterval) {
        guard let labels = map?.getLabelManager() else { return }
        for (id, marker) in markers {
            guard let sprite = marker.shown, sprite.frames.count > 1 else { continue }
            let style = styleID(sprite, frame: Self.frameIndex(sprite, at: time))
            guard style != marker.style else { continue }
            labels.getLabelLayer(layerID: marker.layerID)?.getPoi(poiID: id)?.changeStyle(styleID: style, enableTransition: false)
            markers[id]?.style = style
        }
    }

    private func clearMarkers() {
        stopFollowing()
        stopHeadingLink()
        shownHeadings = [:]
        frameLink?.invalidate()
        frameLink = nil
        chains.keys.forEach(cancelChain)
        markers = [:]
        guard let map else { return }
        let labels = map.getLabelManager()
        for id in Self.layers { labels.getLabelLayer(layerID: id)?.clearAllItems() }
        for name in createdWebLayers.keys { labels.getLabelLayer(layerID: Self.webLayerPrefix + name)?.clearAllItems() }
        map.getRouteManager().getRouteLayer(layerID: "thread")?.clearAllRoutes()
        drawnThreadKey = nil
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

    /// 수단이나 내 위치를 따라가는 동안 사람이 지도를 끌면 따라가기를 멈추고 웹에 알린다. 확대와 회전은 따라가는 채로 둔다
    func cameraWillMove(kakaoMap: KakaoMap, by: MoveBy) {
        guard followedTrip != nil || isFollowingMe, by == .pan || by == .longTapAndDrag else { return }
        stopFollowing()
        emit("map", ["event": "unfollow"])
    }

    /// 카메라가 멈출 때마다 지금 자리와 확대 단계, 회전(북쪽에서 시계 방향 도)을 알려서, 웹이 지도가 돌았는지 보고 버튼을 바꿀 수 있게 한다
    func cameraDidStopped(kakaoMap: KakaoMap, by: MoveBy) {
        let size = kakaoMap.viewRect.size
        let center = kakaoMap.getPosition(CGPoint(x: size.width / 2, y: size.height / 2)).wgsCoord
        let degrees = (kakaoMap.rotationAngle * 180 / .pi).truncatingRemainder(dividingBy: 360)
        emit("map", [
            "event": "camera", "lat": center.latitude, "lng": center.longitude, "level": kakaoMap.zoomLevel,
            "rotation": degrees < 0 ? degrees + 360 : degrees, "byUser": by != .notUserAction,
        ])
    }

    /// 마커가 없는 곳을 누르거나 길게 누른 자리. 웹이 그 자리에 무엇을 할지 정한다
    func terrainDidTapped(kakaoMap: KakaoMap, position: MapPoint) {
        emit("map", ["event": "press", "kind": "tap", "lat": position.wgsCoord.latitude, "lng": position.wgsCoord.longitude])
    }

    func terrainDidLongPressed(kakaoMap: KakaoMap, position: MapPoint) {
        emit("map", ["event": "press", "kind": "long", "lat": position.wgsCoord.latitude, "lng": position.wgsCoord.longitude])
    }
}

private struct Geo: Equatable {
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

    /// 두 곳 사이 거리(m). 가까운 두 곳을 평면으로 보고 잰다
    static func meters(_ a: MapPoint, _ b: MapPoint) -> Double {
        let p = a.wgsCoord, q = b.wgsCoord
        let x = (q.longitude - p.longitude) * cos((p.latitude + q.latitude) / 2 * Double.pi / 180)
        return hypot(x, q.latitude - p.latitude) * 111_320
    }

    static func mercator(_ lat: Double) -> Double {
        log(tan(Double.pi / 4 + lat * Double.pi / 360))
    }

    /// 메르카토르 평면에서 곧게 그은 선 위의 자리. 지도가 그리는 실과 같은 선이라 마커가 실을 벗어나지 않는다
    static func along(_ from: Geo, _ to: Geo, _ ratio: Double) -> MapPoint {
        let y = mercator(from.lat) + (mercator(to.lat) - mercator(from.lat)) * ratio
        let lat = (2 * atan(exp(y)) - Double.pi / 2) * 180 / Double.pi
        return MapPoint(longitude: from.lng + (to.lng - from.lng) * ratio, latitude: lat)
    }
}

private struct Scene {
    struct Pin {
        let id: String
        let lat: Double
        let lng: Double
        let sprite: MapSprites.Ref
        /// 같은 층에서 겹칠 때 큰 것이 위에 온다. 깃발 층에서 같은 자리의 먹도감을 깃발 앞에 그릴 때 쓴다.
        let rank: Int
        /// 등록한 곳을 집으로 그릴 때는 눌러도 아무 일이 없어서, 겹친 다른 마커가 눌리게 끈다
        let clickable: Bool

        var point: MapPoint { MapPoint(longitude: lng, latitude: lat) }
        /// 걸어 둔 마커의 clickable은 바꿀 수 없어서, 누를 수 없는 핀은 다른 ID로 새로 건다
        var poiID: String { clickable ? "pin:\(id)" : "pin:\(id):still" }

        init?(_ raw: Any) {
            guard let raw = raw as? [String: Any], let id = raw["id"] as? String, let lat = raw["lat"] as? Double, let lng = raw["lng"] as? Double,
                  let sprite = MapSprites.Ref(raw["sprite"]) else { return nil }
            self.id = id
            self.lat = lat
            self.lng = lng
            self.sprite = sprite
            rank = raw["rank"] as? Int ?? 0
            clickable = raw["clickable"] as? Bool ?? true
        }
    }

    let pins: [Pin]
    let thread: (from: Geo, to: Geo)?
    let threadColor: String?
    /// 실의 처음(내 자리)과 끝(상대 자리) 색. 예전 웹이 보내지 않으면 실 색 하나로 긋는다
    let threadColors: (from: String?, to: String?)
    let fitTop: Double?
    /// 화면을 맞출 때 둘 아래 여백. 예전 웹은 보내지 않아서 가장자리 여백을 둔다
    let fitBottom: Double?

    /// 실이 그대로면 다시 긋지 않는다
    var threadKey: String {
        guard let thread else { return "none" }
        return "\(thread.from.lat),\(thread.from.lng),\(thread.to.lat),\(thread.to.lng),\(threadColors.from ?? ""),\(threadColors.to ?? "")"
    }

    init(_ raw: [String: Any]) {
        pins = (raw["pins"] as? [Any] ?? []).compactMap(Pin.init)
        let thread = raw["thread"] as? [String: Any]
        if let from = Geo(thread?["from"]), let to = Geo(thread?["to"]) { self.thread = (from, to) } else { self.thread = nil }
        threadColor = raw["threadColor"] as? String
        threadColors = (raw["threadFrom"] as? String ?? threadColor, raw["threadTo"] as? String ?? threadColor)
        fitTop = raw["fitTop"] as? Double
        fitBottom = raw["fitBottom"] as? Double
    }
}

private struct Trips {
    struct Item {
        let id: String
        let from: Geo
        let to: Geo
        let ratio: Double
        /// 1초에 실을 따라 가는 몫
        let velocity: Double
        /// 다음 소식까지 남은 ms
        let interval: Double
        /// velocity가 맞는 ms. 멈추거나 부스터를 쓰기 시작하는 것처럼 빠르기가 바뀌는 때까지다. 예전 웹은 보내지 않아서 다음 소식까지로 본다
        let hold: Double
        /// hold가 끝난 뒤의 빠르기와 그 빠르기가 맞는 ms. 그 전에 닿으면 없고, 예전 웹도 보내지 않는다
        let next: (velocity: Double, hold: Double)?
        let icon: MapSprites.Ref
        /// 만나서 멈춘 동안은 이름표가 없다
        let label: MapSprites.Ref?

        /// 웹이 계산하고 seconds초 뒤의 실 위의 몫. 다음 빠르기를 알면 그 구간 끝까지 이어 가고, 모르면 빠르기가 바뀌는 때에서 다음 소식을 기다린다
        func ratio(after seconds: Double) -> Double {
            var moved = velocity * min(seconds, hold / 1000)
            if let next, seconds > hold / 1000 { moved += next.velocity * min(seconds - hold / 1000, next.hold / 1000) }
            return min(1, max(0, ratio + moved))
        }

        /// 웹이 계산하고 elapsed초 지났을 때 가는 구간의 빠르기와 그 구간이 끝나는 때(초)
        func leg(at elapsed: Double) -> (velocity: Double, end: Double) {
            guard let next, elapsed >= hold / 1000 else { return (velocity, hold / 1000) }
            return (next.velocity, (hold + next.hold) / 1000)
        }

        /// point에서 실에 내린 수선의 발이 몇 몫인지. 메르카토르 평면에서 잰다
        func ratio(of point: MapPoint) -> Double {
            let p = point.wgsCoord
            let dx = (to.lng - from.lng) * Double.pi / 180, dy = Spot.mercator(to.lat) - Spot.mercator(from.lat)
            let length = dx * dx + dy * dy
            guard length > 0 else { return ratio }
            return ((p.longitude - from.lng) * Double.pi / 180 * dx + (Spot.mercator(p.latitude) - Spot.mercator(from.lat)) * dy) / length
        }

        func spot(ratio: Double) -> MapPoint {
            Spot.along(from, to, ratio)
        }

        func spot(after seconds: Double) -> MapPoint {
            spot(ratio: ratio(after: seconds))
        }

        /// 실 위의 두 몫 사이 거리(m)
        func meters(_ a: Double, _ b: Double) -> Double {
            Spot.meters(spot(ratio: a), spot(ratio: b))
        }

        /// elapsed초 지났을 때 가는 구간의 빠르기로 1초에 가는 거리(m)
        func speed(at elapsed: Double) -> Double {
            let current = ratio(after: elapsed)
            return meters(current, current + leg(at: elapsed).velocity)
        }

        /// 지금 구간의 빠르기로 미리 옮겨 둘 끝(초). elapsed에서 ahead만큼 앞서되, 구간이 끝나는 때와 실의 끝을 넘지 않는다
        func glideEnd(after elapsed: Double, ahead: Double) -> Double {
            let leg = leg(at: elapsed)
            guard leg.velocity != 0 else { return elapsed }
            let edge = elapsed + ((leg.velocity > 0 ? 1 : 0) - ratio(after: elapsed)) / leg.velocity
            return max(elapsed, min(elapsed + ahead, leg.end, edge))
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
            hold = raw["hold"] as? Double ?? interval
            let next = raw["next"] as? [String: Any]
            if let velocity = next?["velocity"] as? Double, let hold = next?["hold"] as? Double { self.next = (velocity, hold) } else { self.next = nil }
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
    /// 빠르기가 곧 바뀌거나 곧 만날 때 쓸 그림. 미리 떠 둔다
    let prefetch: [MapSprites.Ref]
    /// 웹이 이 자리들을 계산한 때. 예전 웹은 sentAt을 보내지 않아서 받은 때로 본다
    let computedAt: Date

    init(_ raw: [String: Any]) {
        items = (raw["items"] as? [Any] ?? []).compactMap(Item.init)
        meeting = Meeting(raw["meeting"])
        prefetch = (raw["prefetch"] as? [Any] ?? []).compactMap(MapSprites.Ref.init)
        let now = Date()
        let sentAt = (raw["sentAt"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) }
        // 웹과 앱은 같은 기기 시계를 읽지만, 이상한 값이 와도 엉뚱한 곳으로 가지 않게 몇 초 안일 때만 믿는다.
        computedAt = sentAt.flatMap { (-5...0.1).contains($0.timeIntervalSince(now)) ? $0 : nil } ?? now
    }
}

private extension UIColor {
    /// #rrggbb만 읽는다
    convenience init?(hex: String?) {
        guard let hex, hex.count == 7, hex.hasPrefix("#"), let value = UInt32(hex.dropFirst(), radix: 16) else { return nil }
        self.init(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255, blue: CGFloat(value & 0xff) / 255, alpha: 1)
    }

    func mixed(with other: UIColor, ratio: Double) -> UIColor {
        var a: (r: CGFloat, g: CGFloat, b: CGFloat, alpha: CGFloat) = (0, 0, 0, 0)
        var b = a
        getRed(&a.r, green: &a.g, blue: &a.b, alpha: &a.alpha)
        other.getRed(&b.r, green: &b.g, blue: &b.b, alpha: &b.alpha)
        let t = CGFloat(ratio)
        return UIColor(red: a.r + (b.r - a.r) * t, green: a.g + (b.g - a.g) * t, blue: a.b + (b.b - a.b) * t, alpha: 1)
    }
}

/// CADisplayLink는 target을 붙잡아 두어서, NativeMap을 약하게 가리키는 대리인을 건다
@MainActor
private final class FrameTicker: NSObject {
    weak var map: NativeMap?

    init(_ map: NativeMap) {
        self.map = map
    }

    @objc func tick(_ link: CADisplayLink) {
        guard let map else { return link.invalidate() }
        map.advanceFrames(at: link.targetTimestamp)
    }

    @objc func turn(_ link: CADisplayLink) {
        guard let map else { return link.invalidate() }
        map.turnHeadings(at: link.targetTimestamp)
    }
}

/// 네이티브 지도가 떠 있으면 웹 버튼이 없는 지도 칸의 터치를 지도로 넘긴다
final class ShellWebView: WKWebView {
    weak var nativeMap: NativeMap?
    private var isKeyboardShown = false

    override init(frame: CGRect, configuration: WKWebViewConfiguration) {
        super.init(frame: frame, configuration: configuration)
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(keyboardWillShow), name: UIResponder.keyboardWillShowNotification, object: nil)
        center.addObserver(self, selector: #selector(keyboardWillHide), name: UIResponder.keyboardWillHideNotification, object: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:)는 쓰지 않는다")
    }

    /// 입력을 받는 WebKit의 내부 뷰(WKContentView)
    private var contentView: UIView? {
        scrollView.subviews.first { String(describing: type(of: $0)).hasPrefix("WKContent") }
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        limitTapAndHold()
        return nativeMap?.hitTarget(point, in: self, with: event) ?? super.hitTest(point, with: event)
    }

    /// 한 번 치고 바로 이어서 누르고 있으면 돋보기가 뜨는 손짓을 끈다. WebKit이 이 손짓에서만 user-select: none을 보지 않아서,
    /// 버튼을 연달아 누르다가도 돋보기가 뜨고 옆 글자가 잡힌다(WebKit 버그 296492). 길게 눌러 복사하는 것은 다른 손짓이라 그대로 된다.
    /// 입력칸에서는 이 손짓으로 커서를 옮기니 키보드가 올라온 동안은 켜 둔다.
    /// WebKit이 이 손짓을 언제 새로 만들어 붙이는지 알 수 없어서, 손가락이 닿아 손짓이 시작되기 전인 hitTest마다 맞춘다
    private func limitTapAndHold() {
        for gesture in contentView?.gestureRecognizers ?? []
        where gesture.isEnabled != isKeyboardShown && String(describing: type(of: gesture)).contains("TapAndAHalf") {
            gesture.isEnabled = isKeyboardShown
        }
    }

    @objc private func keyboardWillShow() {
        isKeyboardShown = true
    }

    @objc private func keyboardWillHide() {
        isKeyboardShown = false
    }

    /// 입력칸을 누르면 키보드 위에 붙는 이전, 다음, 완료 막대를 없앤다. 키보드는 웹 화면의 버튼으로 내린다.
    /// WebKit이 막대를 끄는 설정을 주지 않아서, 입력을 받는 내부 뷰(WKContentView)를 inputAccessoryView가 nil인 하위 클래스로 바꾼다
    func hideInputAccessoryBar() {
        guard let contentView, let baseClass = object_getClass(contentView) else { return }
        let name = "\(NSStringFromClass(baseClass))_NoAccessoryBar"
        var barlessClass: AnyClass? = NSClassFromString(name)
        if barlessClass == nil, let created = objc_allocateClassPair(baseClass, name, 0) {
            let selector = #selector(getter: UIResponder.inputAccessoryView)
            guard let method = class_getInstanceMethod(NoAccessoryBar.self, selector) else { return }
            class_addMethod(created, selector, method_getImplementation(method), method_getTypeEncoding(method))
            objc_registerClassPair(created)
            barlessClass = created
        }
        if let barlessClass { object_setClass(contentView, barlessClass) }
    }
}

private final class NoAccessoryBar: UIResponder {
    override var inputAccessoryView: UIView? { nil }
}
