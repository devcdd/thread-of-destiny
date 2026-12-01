import Foundation
import KakaoSDKAuth
import KakaoSDKCommon
import KakaoSDKUser
import UIKit

/// 카카오 SDK로 로그인해서 액세스 토큰을 받는다. 서버 확인은 웹이 /api/auth/kakao/native로 보내서 한다.
@MainActor
enum KakaoSignIn {
    static func configure() {
        guard let key = Bundle.main.object(forInfoDictionaryKey: "KakaoNativeAppKey") as? String, !key.isEmpty else { return }
        KakaoSDK.initSDK(appKey: key)
    }

    private static var continuation: CheckedContinuation<String, Error>?
    // 끝난 시도의 SDK 콜백이나 타이머가 뒤늦게 와도 지금 시도를 끝내지 않게 시도마다 번호를 붙인다.
    private static var attempt = 0
    private static var leftApp = false
    private static var gotCallbackURL = false
    private static var observers: [NSObjectProtocol] = []

    /// 카카오톡에서 로그인을 마치고 돌아온 주소면 SDK에 넘긴다.
    static func handle(_ url: URL) {
        if AuthApi.isKakaoTalkLoginUrl(url) {
            gotCallbackURL = true
            _ = AuthController.handleOpenUrl(url: url)
        }
    }

    /// 카카오톡이 있으면 카카오톡으로, 없으면 카카오 계정 창으로 로그인한다.
    /// 사용자가 그만두면 BridgeError("canceled")를 던진다.
    static func accessToken() async throws -> String {
        finish(.failure(BridgeError("canceled")))
        attempt += 1
        let current = attempt
        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            let completion: (OAuthToken?, Error?) -> Void = { token, error in
                let result: Result<String, Error> = if let token {
                    .success(token.accessToken)
                } else {
                    .failure(isCancel(error) ? BridgeError("canceled") : BridgeError("카카오 로그인을 마치지 못했어요"))
                }
                Task { @MainActor in
                    if current == attempt { finish(result) }
                }
            }
            if UserApi.isKakaoTalkLoginAvailable() {
                watchReturnWithoutCallback(current)
                UserApi.shared.loginWithKakaoTalk(completion: completion)
            } else {
                UserApi.shared.loginWithKakaoAccount(completion: completion)
            }
        }
    }

    // 카카오톡 동의 화면에서 그냥 앱으로 돌아오면 SDK 콜백이 오지 않는다.
    // 카카오톡에 다녀온 뒤 3초 안에 로그인 주소가 돌아오지 않으면 그만둔 것으로 본다.
    // 계정 창(ASWebAuthenticationSession)은 앱을 백그라운드로 보내지 않아서 이 감시를 쓰지 않는다.
    private static func watchReturnWithoutCallback(_ current: Int) {
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated { leftApp = true }
        })
        observers.append(center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            MainActor.assumeIsolated {
                guard leftApp, current == attempt else { return }
                Task { @MainActor in
                    try? await Task.sleep(for: .seconds(3))
                    if current == attempt && !gotCallbackURL { finish(.failure(BridgeError("canceled"))) }
                }
            }
        })
    }

    private static func finish(_ result: Result<String, Error>) {
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
        leftApp = false
        gotCallbackURL = false
        continuation?.resume(with: result)
        continuation = nil
    }

    // 계정 창을 닫으면 ClientFailed(.Cancelled), 카카오톡에서 취소하면 AuthFailed(.AccessDenied)로 온다.
    private static func isCancel(_ error: Error?) -> Bool {
        guard let error = error as? SdkError else { return false }
        switch error {
        case .ClientFailed(let reason, _): return reason == .Cancelled
        case .AuthFailed(let reason, _): return reason == .AccessDenied
        default: return false
        }
    }
}
