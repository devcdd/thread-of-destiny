import UIKit
import UserNotifications

/// APNs 기기 토큰을 받고, 알림을 누르면 알림에 실린 웹 주소(path)를 연다.
@MainActor
final class PushNotifications: NSObject {
    static let shared = PushNotifications()

    /// 웹뷰가 준비되면 WebShell이 채운다. 그 전에 누른 알림은 pendingPath에 두었다가 넘긴다.
    var openPath: ((String) -> Void)? {
        didSet {
            if let path = pendingPath, let openPath {
                pendingPath = nil
                openPath(path)
            }
        }
    }

    /// 웹에 이벤트를 보낸다. WebShell이 채운다
    var emit: ((String, String) -> Void)?

    private var pendingPath: String?
    private var tokenWaiters: [CheckedContinuation<String, Error>] = []

    // Xcode로 바로 설치한 빌드는 개발용 APNs 토큰을 받는다. 서버가 이 값으로 보낼 곳을 고른다.
    #if DEBUG
    private static let environment = "sandbox"
    #else
    private static let environment = "production"
    #endif

    /// 권한을 묻고 기기 토큰을 받는다. 사용자가 거절하면 nil이다
    func register() async throws -> [String: String]? {
        #if DEBUG
        // 홍보 이미지 촬영(scripts/promo)용. 시뮬레이터는 알림 권한 창을 닫을 방법이 없어서 묻지 않는다.
        if ProcessInfo.processInfo.environment["TOD_SKIP_PUSH_PROMPT"] != nil { return nil }
        #endif
        let granted = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        guard granted else { return nil }
        let token = try await withCheckedThrowingContinuation { continuation in
            tokenWaiters.append(continuation)
            UIApplication.shared.registerForRemoteNotifications()
        }
        return ["token": token, "environment": Self.environment]
    }

    func didRegister(deviceToken: Data) {
        let token = deviceToken.map { String(format: "%02x", $0) }.joined()
        resumeWaiters(with: .success(token))
    }

    func didFailToRegister(_ error: Error) {
        resumeWaiters(with: .failure(BridgeError("알림을 켜지 못했어요")))
    }

    func open(path: String) {
        guard path.hasPrefix("/") else { return }
        if let openPath {
            openPath(path)
        } else {
            pendingPath = path
        }
    }

    /// 알림 내용(userInfo)을 웹이 읽을 JSON으로 바꾼다. 문자열이 아닌 키는 버린다
    nonisolated static func json(_ userInfo: [AnyHashable: Any]) -> String {
        var payload: [String: Any] = [:]
        for (key, value) in userInfo {
            if let key = key as? String { payload[key] = value }
        }
        guard JSONSerialization.isValidJSONObject(payload),
              let data = try? JSONSerialization.data(withJSONObject: payload) else { return "{}" }
        return String(data: data, encoding: .utf8) ?? "{}"
    }

    private func resumeWaiters(with result: Result<String, Error>) {
        let waiters = tokenWaiters
        tokenWaiters = []
        waiters.forEach { $0.resume(with: result) }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        MainActor.assumeIsolated { PushNotifications.shared.didRegister(deviceToken: deviceToken) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        MainActor.assumeIsolated { PushNotifications.shared.didFailToRegister(error) }
    }

    // 앱을 보고 있을 때도 배너를 띄운다. 다른 탭에 있으면 놓치기 쉽다.
    // 웹에도 알려서 보고 있는 화면을 새로 받게 한다.
    // 찌르기는 웹 PokeWatcher가 토스트와 화면 흔들기, 진동으로 알려서 배너와 소리를 겹쳐 띄우지 않는다.
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        let content = notification.request.content
        let json = PushNotifications.json(content.userInfo)
        Task { @MainActor in PushNotifications.shared.emit?("push", json) }
        completionHandler(content.threadIdentifier == "poke" ? [] : [.banner, .list, .sound])
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        let path = userInfo["path"] as? String
        let json = PushNotifications.json(userInfo)
        Task { @MainActor in
            PushNotifications.shared.emit?("pushOpened", json)
            if let path { PushNotifications.shared.open(path: path) }
        }
        completionHandler()
    }
}
