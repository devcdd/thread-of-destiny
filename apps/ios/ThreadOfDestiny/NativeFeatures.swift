import Photos
import SafariServices
import StoreKit
import UIKit
import UserNotifications

/// 웹이 언제 쓸지 정하는 범용 기능. 앱을 다시 배포하지 않고 웹 배포만으로 새 기능을 붙이려고 미리 열어 둔다.
/// 메시지 형식은 apps/web/src/shell.ts의 nativeApp과 맞춘다.
@MainActor
enum NativeFeatures {
    /// appInfo가 웹에 알려 주는 목록. 웹은 이 목록에 있는 메시지만 보낸다.
    static let capabilities = [
        "haptic", "state", "tabs", "pushRegister", "appInfo", "setBadge", "scheduleLocal", "cancelLocal", "listLocal",
        "openSettings", "share", "saveImage", "copy", "openInApp", "openExternal", "requestReview", "setTheme",
        "events", "setInAppHosts",
    ]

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
            await UIApplication.shared.open(try webURL(message["url"]))
            return nil
        case "requestReview":
            if let scene = activeScene() { AppStore.requestReview(in: scene) }
            return nil
        case "setTheme":
            Theme.apply(message["theme"] as? String ?? "system")
            return nil
        case "setInAppHosts":
            InAppHosts.set(message["hosts"] as? [String] ?? [])
            return nil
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
        if let path = message["path"] as? String { content.userInfo = ["path": path] }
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
        try await PHPhotoLibrary.shared().performChanges {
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

/// 앱 안에서 열 외부 도메인. 다른 사이트에 다녀와야 하는 로그인이나 결제를 웹 배포만으로 붙이려고 웹이 정한다.
/// 하위 도메인까지 같이 열린다. 앱을 다시 켜도 웹이 보내기 전부터 쓰이게 저장해 둔다
@MainActor
enum InAppHosts {
    private static let key = "tod.inAppHosts"

    static var extra: [String] { UserDefaults.standard.stringArray(forKey: key) ?? [] }

    static func set(_ hosts: [String]) {
        let valid = hosts.map { $0.lowercased() }.filter { host in
            host.contains(".") && host.allSatisfy { $0.isLetter || $0.isNumber || $0 == "." || $0 == "-" }
        }
        UserDefaults.standard.set(valid, forKey: key)
    }
}
