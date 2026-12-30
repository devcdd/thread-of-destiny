import Photos
import SafariServices
import StoreKit
import UIKit
import UserNotifications

/// 웹이 언제 쓸지 정하는 범용 기능. 앱을 다시 배포하지 않고 웹 배포만으로 새 기능을 붙이려고 미리 열어 둔다.
/// 메시지 형식은 apps/web/src/shared/lib/shell.ts의 nativeApp과 맞춘다.
@MainActor
enum NativeFeatures {
    /// appInfo가 웹에 알려 주는 목록. 웹은 이 목록에 있는 메시지만 보낸다.
    static let capabilities: [String] = {
        var list = [
            "haptic", "state", "tabs", "pushRegister", "appInfo", "setBadge", "scheduleLocal", "cancelLocal", "listLocal",
            "openSettings", "share", "saveImage", "copy", "openInApp", "openExternal", "requestReview", "setTheme",
            "events", "setInAppHosts", "shake",
            // 보는 동안 온 원격 푸시를 알림 센터에만 남긴다(PushNotifications.swift). 웹은 이 값이 있으면 새 소식을 토스트로 알린다.
            "quietPush",
            // 지도 화면의 카카오 지도를 네이티브로 그린다(NativeMap.swift). 웹은 이 값이 없으면 카카오 JavaScript 지도를 쓴다.
            "map",
            // 지도가 웹이 고른 수단을 따라간다(NativeMap.swift의 follow). 웹은 이 값이 없으면 그 자리로 한 번만 옮긴다.
            "mapFollow",
            // 지도가 웹이 보낸 빠르기를 hold 동안 이어 가서 소식 사이에도 수단이 움직인다(NativeMap.swift의 glide). 웹은 이 값이 있으면 부스터를 쓰는 동안 소식을 덜 보낸다.
            "mapGlide",
            // 지도에 꽂은 깃발을 핀과 따로 받아 그린다(NativeMap.swift의 flags). 웹은 이 값이 없으면 깃발을 핀에 섞어 보내서, 화면을 맞출 때 깃발까지 넣는다.
            "mapFlags",
            // 내 위치 점과 방향 부채꼴을 따로 받아, 부채꼴을 나침반 값으로 지도에서 매끄럽게 돌린다(NativeMap.swift의 setDeviceHeading). 웹은 이 값이 없으면 방향마다 그림을 새로 떠서 보낸다.
            "mapHeading",
            // 웹이 정한 층에 움직이지 않는 마커를 그린다(NativeMap.swift의 markers). 웹은 이 값이 있으면 깃발을 flags 대신 markers로 보내고, 새 마커 종류도 앱을 고치지 않고 그린다.
            "mapMarkers",
            // 웹이 카메라의 자리, 확대 단계, 회전과 손짓을 정하고(camera, gestures), 앱은 카메라가 멈출 때와 빈 곳을 누를 때 알린다. 웹은 이 값이 있으면 내 위치를 따라가는 중에 내 위치 버튼을 다시 눌렀을 때 따라가기를 멈추지 않고 북쪽으로 돌린다.
            "mapCamera",
            // 지도 화면이 켜 둔 동안 기기 위치를 받아 알린다(DeviceLocation.swift). 지도는 내 위치와 상대가 공유한 위치 점을 me 동작으로 받는다.
            "location",
            // 왼쪽 끝에서 밀어 돌아가는 화면을 앱이 직접 민다(ScreenSlide.swift). 웹은 이 값이 있으면 직접 밀지 않고 state의 slideBack으로 켠다.
            "swipeBack",
            // 새 화면이 들어오는 것과 뒤로 가기 버튼으로 나가는 것도 앱이 옮긴다. 웹은 이 값이 있으면 CSS로 움직이지 않고 이 메시지를 보낸다.
            "slideIn", "slideBack",
            // 우리 웹이 카메라를 쓸 때 웹뷰가 다시 묻지 않게 허락한다(WebShell.swift). 이 값이 없는 앱은 카메라 요청을 거절해서, 웹은 카메라를 쓰기 전에 이 값을 봐야 한다.
            "camera",
            // openExternal이 캘린더 구독 주소(webcal)도 연다. 웹은 이 값이 있을 때만 "애플 캘린더로 구독"을 보이고, 없으면 주소를 복사해 설정 앱에서 넣는 방법을 안내한다.
            "openExternalWebcal",
            // 휴대폰 캘린더의 일정을 읽고 고친다(DeviceCalendar.swift). 웹은 이 값이 있을 때만 "내 폰 캘린더 가져오기"를 보인다.
            "calendar",
            // calendar가 일정의 메모와 URL도 읽고 고친다. 웹은 이 값이 있을 때만 폰 캘린더에 넣는 새 일정에 URL 칸을 보인다.
            "calendarDetails",
            // calendar가 일정을 지운다. 웹은 이 값이 있을 때만 폰 일정에 지우기를 보인다.
            "calendarDelete",
        ]
        // 상태 표시줄 밑 가장자리 효과는 iOS 26부터 있다. 웹은 이 값이 있을 때만 state의 edge로 효과를 켤 수 있고, 지금은 켜지 않는다.
        if #available(iOS 26, *) { list.append("topEdge") }
        return list + WidgetBridge.messages
    }()

    static func handle(_ type: String, _ message: [String: Any]) async throws -> Any? {
        switch type {
        case "appInfo": return await appInfo()
        case "setBadge":
            try await UNUserNotificationCenter.current().setBadgeCount(max(0, message["count"] as? Int ?? 0))
            return nil
        case "scheduleLocal": return try await scheduleLocal(message)
        case "cancelLocal":
            let center = UNUserNotificationCenter.current()
            if message["all"] as? Bool == true {
                center.removeAllPendingNotificationRequests()
            } else {
                center.removePendingNotificationRequests(withIdentifiers: message["ids"] as? [String] ?? [])
            }
            return nil
        case "listLocal":
            return await UNUserNotificationCenter.current().pendingNotificationRequests().map(\.identifier)
        case "openSettings":
            let target = message["target"] as? String == "notifications"
                ? UIApplication.openNotificationSettingsURLString
                : UIApplication.openSettingsURLString
            if let url = URL(string: target) { await UIApplication.shared.open(url) }
            return nil
        case "share": return try await share(message)
        case "saveImage": return try await saveImage(message)
        case "copy":
            UIPasteboard.general.string = message["text"] as? String ?? ""
            return nil
        case "openInApp":
            let url = try webURL(message["url"])
            topViewController()?.present(SFSafariViewController(url: url), animated: true)
            return nil
        case "openExternal":
            await UIApplication.shared.open(try externalURL(message["url"]))
            return nil
        case "requestReview":
            if let scene = activeScene() { AppStore.requestReview(in: scene) }
            return nil
        case "setTheme":
            Theme.apply(message["theme"] as? String ?? "system")
            ShellColors.save(message["colors"])
            return nil
        case "setInAppHosts":
            InAppHosts.set(message["hosts"] as? [String] ?? [])
            return nil
        case "shake":
            ScreenShake.run(
                durationMs: message["durationMs"] as? Int ?? 300, amplitude: message["amplitude"] as? Double ?? 4,
                frames: message["frames"] as? [[Double]], beatMs: message["beatMs"] as? Double, intensity: message["intensity"] as? Double)
            return nil
        case _ where WidgetBridge.messages.contains(type):
            return try WidgetBridge.handle(type, message)
        default:
            throw BridgeError("모르는 메시지입니다: \(type)")
        }
    }

    private static func appInfo() async -> [String: Any] {
        let info = Bundle.main.infoDictionary ?? [:]
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        let push: String = switch settings.authorizationStatus {
        case .authorized: "authorized"
        case .denied: "denied"
        case .provisional: "provisional"
        case .ephemeral: "ephemeral"
        default: "notDetermined"
        }
        return [
            "platform": "ios",
            "version": info["CFBundleShortVersionString"] as? String ?? "",
            "build": info["CFBundleVersion"] as? String ?? "",
            "systemVersion": UIDevice.current.systemVersion,
            "capabilities": capabilities,
            "pushPermission": push,
        ]
    }

    /// at은 밀리초 epoch다. repeats(daily, weekly, monthly, yearly)를 주면 at의 시각에 맞춰 되풀이한다.
    /// 같은 id로 다시 예약하면 앞의 것을 바꾼다
    private static func scheduleLocal(_ message: [String: Any]) async throws -> Any? {
        guard let id = message["id"] as? String, !id.isEmpty,
              let title = message["title"] as? String,
              let at = message["at"] as? Double else {
            throw BridgeError("id, title, at이 필요합니다")
        }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = message["body"] as? String ?? ""
        content.sound = .default
        var userInfo: [String: Any] = [:]
        if let path = message["path"] as? String { userInfo["path"] = path }
        // 보고 있는 동안 어떻게 띄울지(PushNotifications.presentation). 없으면 배너와 소리로 알린다.
        if let present = message["present"] as? [String] { userInfo["present"] = present }
        content.userInfo = userInfo
        if let thread = message["thread"] as? String { content.threadIdentifier = thread }

        let date = Date(timeIntervalSince1970: at / 1000)
        let calendar = Calendar.current
        let repeats = message["repeats"] as? String
        let fields: Set<Calendar.Component> = switch repeats {
        case "daily": [.hour, .minute]
        case "weekly": [.weekday, .hour, .minute]
        case "monthly": [.day, .hour, .minute]
        case "yearly": [.month, .day, .hour, .minute]
        default: [.year, .month, .day, .hour, .minute, .second]
        }
        if repeats == nil && date <= Date() { throw BridgeError("지난 시각에는 예약할 수 없습니다") }
        let trigger = UNCalendarNotificationTrigger(dateMatching: calendar.dateComponents(fields, from: date), repeats: repeats != nil)
        try await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
        return nil
    }

    /// 공유 창을 띄우고, 사용자가 실제로 보냈는지 돌려준다
    private static func share(_ message: [String: Any]) async throws -> Any? {
        var items: [Any] = []
        if let text = message["text"] as? String, !text.isEmpty { items.append(text) }
        if let raw = message["url"] { items.append(try webURL(raw)) }
        if let raw = message["imageUrl"] { items.append(try await downloadImage(try webURL(raw))) }
        guard !items.isEmpty, let presenter = topViewController() else { throw BridgeError("공유할 내용이 없습니다") }
        let completed = await withCheckedContinuation { continuation in
            let controller = UIActivityViewController(activityItems: items, applicationActivities: nil)
            controller.completionWithItemsHandler = { _, completed, _, _ in continuation.resume(returning: completed) }
            controller.popoverPresentationController?.sourceView = presenter.view
            presenter.present(controller, animated: true)
        }
        return completed
    }

    private static func saveImage(_ message: [String: Any]) async throws -> Any? {
        let image = try await downloadImage(try webURL(message["url"]))
        guard await PHPhotoLibrary.requestAuthorization(for: .addOnly) == .authorized else {
            throw BridgeError("denied")
        }
        // Photos가 이 블록을 자기 큐에서 부른다. @Sendable이 없으면 메인 액터 격리를 이어받아 Swift 6 런타임 검사에 걸려 앱이 죽는다.
        try await PHPhotoLibrary.shared().performChanges { @Sendable in
            PHAssetChangeRequest.creationRequestForAsset(from: image)
        }
        return nil
    }

    /// 상대 경로(/api/photos/…)는 우리 웹 주소를 기준으로 푼다
    private static func webURL(_ raw: Any?) throws -> URL {
        guard let string = raw as? String, let url = URL(string: string, relativeTo: AppConfig.baseURL)?.absoluteURL,
              url.scheme == "https" || url.scheme == "http" else {
            throw BridgeError("주소가 올바르지 않습니다")
        }
        return url
    }

    /// 앱 밖으로 넘길 주소. 웹 주소 말고도 캘린더 앱이 구독 창을 띄우는 webcal 주소를 받는다
    private static func externalURL(_ raw: Any?) throws -> URL {
        if let string = raw as? String, let url = URL(string: string), url.scheme?.lowercased() == "webcal", url.host != nil {
            return url
        }
        return try webURL(raw)
    }

    private static func downloadImage(_ url: URL) async throws -> UIImage {
        let (data, _) = try await URLSession.shared.data(from: url)
        guard let image = UIImage(data: data) else { throw BridgeError("이미지를 읽지 못했습니다") }
        return image
    }

    private static func activeScene() -> UIWindowScene? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
    }

    private static func topViewController() -> UIViewController? {
        var top = activeScene()?.keyWindow?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}

/// 웹 설정의 테마(system, light, dark)를 상태 표시줄과 탭바에도 맞춘다.
/// 다음 실행 때 웹이 뜨기 전부터 같은 색이 되게 저장해 둔다.
@MainActor
enum Theme {
    private static let key = "tod.theme"

    static func apply(_ theme: String) {
        UserDefaults.standard.set(theme, forKey: key)
        restore()
    }

    static func restore() {
        let style: UIUserInterfaceStyle = switch UserDefaults.standard.string(forKey: key) {
        case "light": .light
        case "dark": .dark
        default: .unspecified
        }
        for scene in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) {
            scene.windows.forEach { $0.overrideUserInterfaceStyle = style }
        }
    }
}

/// 웹이 그려지기 전의 바탕, 탭바 배지, 화면 경계선처럼 앱이 직접 칠하는 색. 웹 index.css의 --color-paper, --color-thread, --color-line과 같아야 한다.
/// 웹이 setTheme의 colors로 보낸 값을 저장해 두고 다음 실행부터 쓴다. 웹에서 색을 바꾸거나 테마를 더해도 앱을 다시 내지 않으려는 것이다
enum ShellColors {
    private static let key = "tod.colors"
    private static let names = ["paper", "thread", "line"]

    // 색은 그릴 때마다 읽혀서 실행할 때 한 번 읽어 둔다. 그래서 새로 받은 색은 다음 실행부터 보인다.
    private static let saved: [String: [String: UInt32]] = {
        let stored = UserDefaults.standard.dictionary(forKey: key) as? [String: [String: String]] ?? [:]
        return stored.mapValues { $0.compactMapValues(hex) }
    }()

    /// colors는 이름(paper, thread, line)마다 light와 dark의 #rrggbb를 담는다. 모르는 이름과 읽지 못하는 색은 버린다
    static func save(_ raw: Any?) {
        guard let raw = raw as? [String: Any] else { return }
        var colors: [String: [String: String]] = [:]
        for name in names {
            guard let pair = raw[name] as? [String: String] else { continue }
            let valid = pair.filter { ["light", "dark"].contains($0.key) && hex($0.value) != nil }
            if !valid.isEmpty { colors[name] = valid }
        }
        if !colors.isEmpty { UserDefaults.standard.set(colors, forKey: key) }
    }

    /// 저장해 둔 색이 없으면 앱에 넣어 둔 light, dark를 쓴다
    static func dynamic(_ name: String, light: UInt32, dark: UInt32) -> UIColor {
        let stored = saved[name]
        let lightValue = stored?["light"] ?? light, darkValue = stored?["dark"] ?? dark
        return UIColor { traits in
            let value = traits.userInterfaceStyle == .dark ? darkValue : lightValue
            return UIColor(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255, blue: CGFloat(value & 0xff) / 255, alpha: 1)
        }
    }

    private static func hex(_ text: String) -> UInt32? {
        guard text.count == 7, text.hasPrefix("#") else { return nil }
        return UInt32(text.dropFirst(), radix: 16)
    }
}

/// 앱 안에서 열 외부 도메인. 다른 사이트에 다녀와야 하는 로그인을 웹 배포만으로 붙이려고 웹이 정한다.
/// 하위 도메인까지 같이 열린다. 앱을 다시 켜도 웹이 보내기 전부터 쓰이게 저장해 둔다
@MainActor
enum InAppHosts {
    private static let key = "tod.inAppHosts"

    // 앱 안에서 연 페이지는 우리 웹뷰의 쿠키와 화면을 같이 써서, 웹이 고를 수 있는 도메인을 로그인 제공자로 묶어 둔다.
    private static let candidates = ["kakao.com", "kakao.co.kr", "daum.net", "apple.com"]

    // 예전 앱이 후보 밖의 도메인을 저장했을 수 있어서 읽을 때도 거른다.
    static var extra: [String] { allowed(UserDefaults.standard.stringArray(forKey: key) ?? []) }

    static func set(_ hosts: [String]) {
        UserDefaults.standard.set(allowed(hosts), forKey: key)
    }

    private static func allowed(_ hosts: [String]) -> [String] {
        hosts.map { $0.lowercased() }.filter { host in
            candidates.contains { host == $0 || host.hasSuffix("." + $0) }
        }
    }
}
