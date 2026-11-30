import AuthenticationServices
import UIKit

/// 네이티브 Sign in with Apple로 id_token을 받는다. 서버 검증은 웹이 원문 nonce와 함께 /api/auth/apple로 보내서 한다.
@MainActor
final class AppleSignIn: NSObject {
    private var continuation: CheckedContinuation<String, Error>?
    // 요청이 끝나기 전에 컨트롤러가 풀리면 결과가 오지 않아서 붙잡아 둔다.
    private var controller: ASAuthorizationController?

    /// hashedNonce는 웹이 만든 원문 nonce의 sha256(hex)다. 애플은 이 값을 토큰의 nonce에 그대로 넣는다.
    /// 사용자가 닫으면 BridgeError("canceled")를 던진다. 웹은 이 문자열로 취소를 알아본다.
    func idToken(hashedNonce: String) async throws -> String {
        finish(.failure(BridgeError("canceled")))
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.email]
        request.nonce = hashedNonce
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        self.controller = controller
        return try await withCheckedThrowingContinuation { continuation in
            self.continuation = continuation
            controller.performRequests()
        }
    }

    private func finish(_ result: Result<String, Error>) {
        continuation?.resume(with: result)
        continuation = nil
        controller = nil
    }
}

extension AppleSignIn: ASAuthorizationControllerDelegate {
    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard
            let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
            let data = credential.identityToken,
            let token = String(data: data, encoding: .utf8)
        else {
            finish(.failure(BridgeError("애플이 로그인 토큰을 주지 않았어요")))
            return
        }
        finish(.success(token))
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        if (error as? ASAuthorizationError)?.code == .canceled {
            finish(.failure(BridgeError("canceled")))
        } else {
            finish(.failure(BridgeError("애플 로그인을 마치지 못했어요")))
        }
    }
}

extension AppleSignIn: ASAuthorizationControllerPresentationContextProviding {
    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
        return windows.first(where: \.isKeyWindow) ?? windows.first ?? ASPresentationAnchor()
    }
}
