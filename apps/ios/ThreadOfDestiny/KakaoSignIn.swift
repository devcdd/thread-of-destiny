import Foundation
import KakaoSDKAuth
import KakaoSDKCommon
import KakaoSDKUser

/// 카카오 SDK로 로그인해서 액세스 토큰을 받는다. 서버 확인은 웹이 /api/auth/kakao/native로 보내서 한다.
@MainActor
enum KakaoSignIn {
    static func configure() {
        guard let key = Bundle.main.object(forInfoDictionaryKey: "KakaoNativeAppKey") as? String, !key.isEmpty else { return }
        KakaoSDK.initSDK(appKey: key)
    }

    /// 카카오톡에서 로그인을 마치고 돌아온 주소면 SDK에 넘긴다.
    static func handle(_ url: URL) {
        if AuthApi.isKakaoTalkLoginUrl(url) {
            _ = AuthController.handleOpenUrl(url: url)
        }
    }

    /// 카카오톡이 있으면 카카오톡으로, 없으면 카카오 계정 창으로 로그인한다.
    /// 사용자가 그만두면 BridgeError("canceled")를 던진다.
    static func accessToken() async throws -> String {
        try await withCheckedThrowingContinuation { continuation in
            let completion: (OAuthToken?, Error?) -> Void = { token, error in
                if let token {
                    continuation.resume(returning: token.accessToken)
                } else {
                    continuation.resume(throwing: isCancel(error) ? BridgeError("canceled") : BridgeError("카카오 로그인을 마치지 못했어요"))
                }
            }
            if UserApi.isKakaoTalkLoginAvailable() {
                UserApi.shared.loginWithKakaoTalk(completion: completion)
            } else {
                UserApi.shared.loginWithKakaoAccount(completion: completion)
            }
        }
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
