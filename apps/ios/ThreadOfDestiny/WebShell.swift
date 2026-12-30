import Observation
import UIKit
import WebKit

/// 웹 화면 하나를 띄우고, 웹과 주고받는 메시지(apps/web/src/shared/lib/shell.ts의 callNative, notifyNative)를 처리한다.
@MainActor
@Observable
final class WebShell: NSObject {
    /// 웹이 state 메시지의 tabs로 바꿀 수 있다. 보내지 않으면 기본 탭(웹 APP_TABS와 같은 네 탭)을 쓴다.
    struct TabItem: Identifiable, Equatable {
        let path: String
        let title: String
        let symbol: String
        let activeSymbol: String
        /// 웹 하단 앱바와 같은 아이콘을 그릴 SVG 경로. 없으면 SF Symbol을 쓴다
        var icon: [TabIconStroke] = []
        var badge = 0

        var id: String { path }

        init(path: String, title: String, symbol: String, activeSymbol: String, icon: [TabIconStroke] = [], badge: Int = 0) {
            self.path = path
            self.title = title
            self.symbol = symbol
            self.activeSymbol = activeSymbol
            self.icon = icon
            self.badge = badge
        }

        init?(_ raw: Any) {
            guard let raw = raw as? [String: Any], let path = raw["path"] as? String, path.hasPrefix("/"),
                  let title = raw["title"] as? String, let symbol = raw["symbol"] as? String else { return nil }
            let icon = (raw["icon"] as? [Any] ?? []).compactMap(TabIconStroke.init)
            self.init(path: path, title: title, symbol: symbol, activeSymbol: raw["activeSymbol"] as? String ?? symbol,
                      icon: icon, badge: raw["badge"] as? Int ?? 0)
        }

        // 웹이 tabs를 보내지 않을 때만 쓰인다. 탭바는 첫 state가 올 때까지 숨겨져 있고 그 state에 tabs가 같이 와서, 웹의 탭이 바뀌어도 여기를 고칠 필요가 없다.
        static let defaults = [
            TabItem(path: "/", title: "끄적끄적", symbol: "book", activeSymbol: "book.fill"),
            TabItem(path: "/calendar", title: "캘린더", symbol: "calendar", activeSymbol: "calendar"),
            TabItem(path: "/decide", title: "소곤소곤", symbol: "bubble.left.and.bubble.right", activeSymbol: "bubble.left.and.bubble.right.fill"),
            TabItem(path: "/gifts", title: "이것저것", symbol: "star", activeSymbol: "star.fill"),
        ]
    }

    private(set) var tabs = TabItem.defaults
    private(set) var currentPath = "/"
    private(set) var showsTabBar = false
    private(set) var showsTopEdge = false
    private(set) var loadError: String?
    /// 웹이 state의 barMinimize로 바꾼다. iOS 26에서 스크롤할 때 탭바를 줄이는 방식이다
    @ObservationIgnored private(set) var barMinimize = "onScrollDown"
    /// 웹이 state의 slideBack으로 켠다. 앞 화면을 쌓아 둬서 앱이 직접 밀어 돌아갈 수 있을 때다
    @ObservationIgnored private(set) var allowsSwipeBack = false
    /// ScreenSlideController가 화면을 옮기고 있는 동안. 그동안 탭바는 덮여 있거나 화면 밖에 있어서 움직임 없이 바로 보이고 숨는다
    @ObservationIgnored var isSliding = false
    @ObservationIgnored weak var tabBarHost: ShellTabBarController?
    @ObservationIgnored weak var slideHost: ScreenSlideController?
    // 웹이 처음 state를 보내면 todNavigate로 화면만 바꿀 수 있다. 그 전에는 주소를 통째로 연다.
    @ObservationIgnored private var isWebReady = false
    // 탭을 누른 직후 웹이 화면을 바꾸기 전에 보낸 옛 주소가 오면, 선택이 잠깐 앞 탭으로 돌아가 글자 굵기가 깜빡인다.
    // 누른 탭의 주소가 돌아오거나 잠시 지날 때까지 다른 주소는 무시한다.
    @ObservationIgnored private var pendingSelection: (path: String, until: Date)?
    // 웹이 뜨기 전에 생긴 이벤트는 모아 두었다가 첫 state 때 보낸다.
    @ObservationIgnored private var pendingEvents: [(type: String, json: String)] = []
    // 웹에 넘겼지만 아직 답을 못 받은 주소. 앱이 멈춘 사이 웹 프로세스가 죽었으면 되살릴 때 이 주소를 연다.
    @ObservationIgnored private var unopenedPath: String?

    @ObservationIgnored let webView: WKWebView
    @ObservationIgnored private let appleSignIn = AppleSignIn()
    @ObservationIgnored private var nativeMap: NativeMap?
    @ObservationIgnored private var deviceLocation: DeviceLocation?
    @ObservationIgnored private var deviceCalendar: DeviceCalendar?

    override init() {
        let configuration = WKWebViewConfiguration()
        // 웹(shell.ts)은 이 이름을 보고 자기 하단 앱바를 숨긴다.
        configuration.applicationNameForUserAgent = "Mobile/15E148 ThreadOfDestinyApp/1.0"
        configuration.allowsInlineMediaPlayback = true
        // 앱처럼 쓰이게 핀치와 두 번 탭 확대를 막는다. 입력창을 누를 때 화면이 커지는 것도 같이 막힌다.
        // 웹 브라우저에서는 확대를 막지 않으려고 index.html이 아니라 앱에서만 viewport를 고친다.
        configuration.userContentController.addUserScript(WKUserScript(
            source: """
            document.querySelector('meta[name=viewport]')?.setAttribute('content',
              'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
            """,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true))
        let webView = ShellWebView(frame: .zero, configuration: configuration)
        self.webView = webView
        super.init()
        nativeMap = NativeMap(webView: webView) { [weak self] type, payload in self?.emit(type, payload) }
        webView.nativeMap = nativeMap
        deviceLocation = DeviceLocation { [weak self] type, payload in
            // 지도의 내 위치 부채꼴은 웹을 거치면 늦고 뚝뚝 끊겨서 나침반 값을 지도에 바로 넘긴다.
            if type == "location", payload["event"] as? String == "heading", let heading = payload["heading"] as? Double {
                self?.nativeMap?.setDeviceHeading(heading)
            }
            self?.emit(type, payload)
        }
        deviceCalendar = DeviceCalendar { [weak self] type, payload in self?.emit(type, payload) }
        webView.hideInputAccessoryBar()

        webView.configuration.userContentController.addScriptMessageHandler(
            ScriptBridge(shell: self), contentWorld: .page, name: "tod")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        // 웹이 state의 canSwipeBack으로 켠다. 뒤로 갈 앞 화면이 있는 하위 화면에서만 켜진다.
        webView.allowsBackForwardNavigationGestures = false
        // 웹이 그려지기 전에 다크 모드에서 흰 화면이 번쩍이지 않게 웹의 종이 색을 깔아 둔다.
        webView.isOpaque = false
        webView.backgroundColor = .paper
        webView.scrollView.backgroundColor = .paper
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        webView.isInspectable = true
        #endif
        webView.load(URLRequest(url: AppConfig.baseURL))
        PushNotifications.shared.openPath = { [weak self] path in self?.open(path: path) }
        PushNotifications.shared.emit = { [weak self] type, json in self?.emit(type, json: json) }
    }

    /// 앱에서 생긴 일을 웹(apps/web/src/shared/lib/shell.ts의 onNative)에 알린다. payload는 JSON으로 바꿀 수 있어야 한다
    func emit(_ type: String, _ payload: [String: Any] = [:]) {
        guard JSONSerialization.isValidJSONObject(payload),
              let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        emit(type, json: json)
    }

    private func emit(_ type: String, json: String) {
        guard isWebReady else {
            pendingEvents.append((type, json))
            if pendingEvents.count > 20 { pendingEvents.removeFirst() }
            return
        }
        webView.evaluateJavaScript("window.todNative?.emit(\(jsString(type)), \(json))")
    }

    /// 웹(apps/web/src/app/components/ScreenStack.tsx의 todSwipeBack)에 화면이 빠지는 단계를 알리고 답을 기다린다.
    /// begin은 앞 화면을 밑에 깔고, back은 그 화면으로 돌아가고, stay는 원래 화면을 다시 보여 준다
    func swipeBack(_ phase: String, timeout: TimeInterval) async -> Bool {
        await asksWeb("window.todSwipeBack?.(phase)", arguments: ["phase": phase], timeout: timeout)
    }

    /// 웹(todSlideIn)이 붙잡아 둔 앞 화면을 걷고 새 화면을 그리게 한다
    func slideIn(timeout: TimeInterval) async -> Bool {
        await asksWeb("window.todSlideIn?.()", timeout: timeout)
    }

    /// 웹의 함수를 부르고 true로 답하는지 기다린다. 웹이 제때 답하지 않으면 false다
    private func asksWeb(_ call: String, arguments: [String: Any] = [:], timeout: TimeInterval) async -> Bool {
        guard isWebReady else { return false }
        return await withCheckedContinuation { continuation in
            var isAnswered = false
            let answer = { (value: Bool) in
                guard !isAnswered else { return }
                isAnswered = true
                continuation.resume(returning: value)
            }
            webView.callAsyncJavaScript("return (await \(call)) === true", arguments: arguments, in: nil, in: .page) { result in
                answer((try? result.get()) as? Bool ?? false)
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { answer(false) }
        }
    }

    func reload() {
        loadError = nil
        if webView.url == nil {
            webView.load(URLRequest(url: AppConfig.baseURL))
        } else {
            webView.reload()
        }
    }

    var selectedTab: TabItem? { tab(for: currentPath) }

    /// 주소와 가장 길게 겹치는 탭. "/"는 모든 주소와 겹친다
    private func tab(for path: String) -> TabItem? {
        tabs.filter { $0.path == "/" || path == $0.path || path.hasPrefix($0.path + "/") }
            .max { $0.path.count < $1.path.count }
    }

    func select(_ next: TabItem) {
        if next != selectedTab { Haptics.play("selection") }
        currentPath = next.path
        pendingSelection = (next.path, Date().addingTimeInterval(1))
        // 웹의 history 라우터로 화면만 바꾼다. 이미 그 탭의 첫 화면이면 웹이 맨 위로 올린다.
        webView.evaluateJavaScript("window.todNavigate?.(\(jsString(next.path)))")
    }

    /// 우리 웹 주소(/invite?code=… 등)를 앱 안에서 연다
    func open(path: String) {
        guard let url = ownURL(path: path) else { return }
        if isWebReady {
            unopenedPath = path
            webView.evaluateJavaScript("window.todNavigate?.(\(jsString(path)))") { [weak self] _, error in
                if error == nil, self?.unopenedPath == path { self?.unopenedPath = nil }
            }
        } else {
            webView.load(URLRequest(url: url))
        }
    }

    /// 카카오 링크나 알림이 준 경로를 우리 주소로 푼다. "//다른호스트"나 "/\다른호스트"는 다른 사이트로 풀려서 거절한다
    private func ownURL(path: String) -> URL? {
        guard path.hasPrefix("/"), !path.hasPrefix("//"), !path.contains("\\"),
              let url = URL(string: path, relativeTo: AppConfig.baseURL)?.absoluteURL,
              isOwnPage(url) else { return nil }
        return url
    }

    /// Universal Link(https://도메인/invite…), 카카오톡 공유의 앱 실행 링크(kakao<앱 키>://kakaolink?path=…),
    /// 웹 "앱에서 열기"의 주소(threadofdestiny://open?path=…)를 연다. 우리 주소가 아니면 false를 돌려준다
    func open(url: URL) -> Bool {
        if url.scheme == "https" && isOwnPage(url) {
            var path = url.path.isEmpty ? "/" : url.path
            if let query = url.query, !query.isEmpty { path += "?" + query }
            open(path: path)
            return true
        }
        if url.scheme == "threadofdestiny" && url.host == "open" {
            let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "path" })?.value ?? "/"
            // 주소가 이상하면 첫 화면을 연다. 앱은 이미 떴으니 true를 돌려 카카오 로그인 처리로 넘기지 않는다.
            open(path: ownURL(path: path) != nil ? path : "/")
            return true
        }
        if url.scheme?.hasPrefix("kakao") == true && url.host == "kakaolink",
           let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "path" })?.value,
           ownURL(path: path) != nil {
            open(path: path)
            return true
        }
        return false
    }

    fileprivate func handle(_ body: Any) async throws -> Any? {
        guard let message = body as? [String: Any], let type = message["type"] as? String else {
            throw BridgeError("메시지 형식이 맞지 않습니다")
        }
        switch type {
        case "appleSignIn":
            guard let nonce = message["nonce"] as? String, !nonce.isEmpty else { throw BridgeError("nonce가 필요합니다") }
            return try await appleSignIn.credential(hashedNonce: nonce)
        case "kakaoSignIn":
            return try await KakaoSignIn.accessToken()
        case "haptic":
            Haptics.play(message["kind"] as? String ?? "")
            return nil
        case "pushRegister":
            return try await PushNotifications.shared.register()
        case "state":
            if !isWebReady {
                isWebReady = true
                let events = pendingEvents
                pendingEvents = []
                events.forEach { emit($0.type, json: $0.json) }
            }
            // 값이 같아도 대입하면 SwiftUI가 탭바를 다시 그려서 바뀐 것만 넣는다.
            if let path = message["path"] as? String, acceptsPath(path), path != currentPath { currentPath = path }
            // bar는 탭 첫 화면에서 팝업이 없을 때만 shown이다. 예전 웹은 bar 없이 tabBar만, 그보다 예전 웹은 showTabs만 보낸다.
            if let bar = message["bar"] as? String {
                let shows = bar == "shown"
                // SwiftUI가 다시 그릴 때는 화면이 다 옮겨진 뒤일 수 있어서, 옮기는 동안에는 여기서 바로 바꾼다.
                if isSliding { tabBarHost?.setBarShown(shows, animated: false) }
                if shows != showsTabBar { showsTabBar = shows }
            } else if let tabBar = message["tabBar"] as? String {
                let shows = tabBar == "shown"
                if shows != showsTabBar { showsTabBar = shows }
            } else if let showTabs = message["showTabs"] as? Bool, showTabs != showsTabBar {
                showsTabBar = showTabs
            }
            // edge를 모르는 예전 웹은 상태 표시줄 자리에 자기 띠를 그려서 효과를 켜지 않는다.
            let showsEdge = message["edge"] as? String == "shown"
            if showsEdge != showsTopEdge { showsTopEdge = showsEdge }
            if let canSwipeBack = message["canSwipeBack"] as? Bool { webView.allowsBackForwardNavigationGestures = canSwipeBack }
            // bar만 보내는 메시지에는 없어서, 들어 있을 때만 바꾼다.
            if let slideBack = message["slideBack"] as? Bool { allowsSwipeBack = slideBack }
            SlideMotion.apply(message["motion"])
            if let minimize = message["barMinimize"] as? String, minimize != barMinimize {
                barMinimize = minimize
                tabBarHost?.applyBarMinimize()
            }
            if let raw = message["tabs"] as? [Any] {
                let parsed = raw.compactMap(TabItem.init)
                let next = parsed.isEmpty ? TabItem.defaults : parsed
                if next != tabs { tabs = next }
            }
            // 예전 웹은 tabs 없이 waiting만 보낸다.
            if let count = message["waiting"] as? Int, message["tabs"] == nil,
               let index = tabs.firstIndex(where: { $0.path == "/decide" }), tabs[index].badge != count {
                tabs[index].badge = count
            }
            return nil
        case "slideIn":
            return await slideHost?.slideIn() ?? false
        case "slideBack":
            return await slideHost?.slideBack() ?? false
        case "map":
            return try nativeMap?.handle(message)
        case "location":
            return deviceLocation?.handle(message)
        case "calendar":
            return try await deviceCalendar?.handle(message)
        default:
            return try await NativeFeatures.handle(type, message)
        }
    }

    private func acceptsPath(_ path: String) -> Bool {
        guard let pending = pendingSelection else { return true }
        if tab(for: path)?.path == pending.path || Date() > pending.until {
            pendingSelection = nil
            return true
        }
        return false
    }

    // 운영은 https라서 http로 온 같은 호스트는 우리 페이지로 보지 않는다. Debug에서 http 로컬 웹을 열 때도 같은 규칙으로 맞는다.
    private func isOwnPage(_ url: URL) -> Bool {
        url.scheme?.lowercased() == AppConfig.baseURL.scheme?.lowercased()
            && url.host?.lowercased() == AppConfig.baseURL.host?.lowercased() && url.port == AppConfig.baseURL.port
    }

    // 카카오 웹 로그인은 카카오 페이지에 다녀와서 우리 주소로 돌아와야 해서 앱 안에서 연다.
    // 웹이 setInAppHosts로 더한 도메인도 같이 본다.
    private static let inAppHostSuffixes = ["kakao.com", "kakao.co.kr", "daum.net"]

    private func opensInApp(_ url: URL) -> Bool {
        guard url.scheme == "https", let host = url.host?.lowercased() else { return false }
        return (Self.inAppHostSuffixes + InAppHosts.extra).contains { host == $0 || host.hasSuffix("." + $0) }
    }

    private func jsString(_ value: String) -> String {
        let data = try? JSONSerialization.data(withJSONObject: [value])
        let array = data.flatMap { String(data: $0, encoding: .utf8) } ?? "[\"/\"]"
        return String(array.dropFirst().dropLast())
    }
}

extension WebShell: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        // iframe 안의 이동이나 about:blank, blob: 같은 내부 주소는 그대로 둔다.
        if navigationAction.targetFrame?.isMainFrame == false { return .allow }
        if ["about", "blob", "data"].contains(url.scheme) || isOwnPage(url) || opensInApp(url) { return .allow }
        // 우리 웹 밖으로 나가는 링크(전화, 메일, 다른 사이트)는 앱 안에 가두지 않고 시스템에 맡긴다.
        await UIApplication.shared.open(url)
        return .cancel
    }

    // 새 문서가 열리면 웹이 다시 state를 보낼 때까지 todNavigate와 todNative가 없다.
    // 스와이프도 그때까지 꺼 둬서, 카카오 로그인에서 돌아온 뒤 카카오 페이지로 되밀리지 않게 한다.
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        isWebReady = false
        webView.allowsBackForwardNavigationGestures = false
        allowsSwipeBack = false
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loadError = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        showLoadError(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        showLoadError(error)
    }

    // 메모리가 부족해 웹 프로세스가 죽으면 빈 화면이 남아서 다시 띄운다.
    // 이때 reload()는 서버에 묻지 않고 저장해 둔 옛 HTML을 써서, 그사이 배포로 사라진 JS를 찾다 흰 화면에 멈춘다. 주소를 새로 열어 서버에 묻게 한다.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        isWebReady = false
        let current = webView.url.flatMap { isOwnPage($0) ? $0 : nil }
        let url = unopenedPath.flatMap(ownURL(path:)) ?? current ?? AppConfig.baseURL
        unopenedPath = nil
        webView.load(URLRequest(url: url))
    }

    private func showLoadError(_ error: Error) {
        let nsError = error as NSError
        if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled { return }
        loadError = nsError.localizedDescription
    }
}

extension WebShell: WKUIDelegate {
    // target="_blank"나 window.open은 새 웹뷰 대신 시스템 브라우저로 연다.
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url { UIApplication.shared.open(url) }
        return nil
    }

    // 음성 댓글 녹음과 카메라. 우리 웹이 마이크나 카메라를 쓸 때는 웹뷰가 다시 묻지 않게 허락하고, iOS 권한 창만 처음에 한 번 뜬다.
    // 앱 안에서 연 카카오 페이지 같은 다른 출처의 요청은 거절한다.
    // decisionHandler 형태가 SDK와 조금만 달라도 경고만 내고 델리게이트로 잇지 않아서, 매번 묻는 기본 동작이 된다. SDK가 주는 async 형태를 쓴다.
    func webView(
        _ webView: WKWebView,
        decideMediaCapturePermissionsFor origin: WKSecurityOrigin,
        initiatedBy frame: WKFrameInfo,
        type: WKMediaCaptureType
    ) async -> WKPermissionDecision {
        frame.isMainFrame && AppConfig.isOwnOrigin(origin) ? .grant : .deny
    }
}

/// WKUserContentController가 핸들러를 강하게 잡아서, WebShell과 서로 잡는 순환을 끊으려고 약하게 둔다.
private final class ScriptBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var shell: WebShell?

    init(shell: WebShell) {
        self.shell = shell
    }

    // 여기서 돌려준 두 번째 값(오류 문자열)은 웹의 postMessage Promise를 그 메시지로 reject한다.
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let shell else { return (nil, "앱이 준비되지 않았습니다") }
        // 앱 안에서 여는 카카오 페이지나 iframe도 같은 웹뷰라서, 우리 웹의 메인 프레임에서 온 메시지만 받는다.
        guard message.frameInfo.isMainFrame, AppConfig.isOwnOrigin(message.frameInfo.securityOrigin) else {
            return (nil, "허용되지 않은 출처입니다")
        }
        do {
            return (try await shell.handle(message.body), nil)
        } catch let error as BridgeError {
            return (nil, error.message)
        } catch {
            return (nil, error.localizedDescription)
        }
    }
}

extension UIColor {
    static let paper = ShellColors.dynamic("paper", light: 0xf7f7f5, dark: 0x1b1a18)
}

struct BridgeError: Error {
    let message: String

    init(_ message: String) {
        self.message = message
    }
}

enum AppConfig {
    /// Config/Debug.xcconfig, Release.xcconfig의 TOD_BASE_URL이 Info.plist를 거쳐 들어온다.
    static let baseURL: URL = {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "TODBaseURL") as? String, let url = URL(string: raw) else {
            fatalError("Info.plist에 TODBaseURL이 없습니다")
        }
        return url
    }()

    @MainActor
    static func isOwnOrigin(_ origin: WKSecurityOrigin) -> Bool {
        origin.protocol == baseURL.scheme && origin.host == baseURL.host
            && port(origin.port, scheme: origin.protocol) == port(baseURL.port ?? 0, scheme: baseURL.scheme ?? "")
    }

    // WKSecurityOrigin은 기본 포트를 0으로, URL은 nil로 주어서 둘 다 실제 포트로 맞춰 비교한다.
    private static func port(_ port: Int, scheme: String) -> Int {
        guard port == 0 else { return port }
        return scheme == "https" ? 443 : 80
    }
}
