import SwiftUI

struct ContentView: View {
    @State private var shell = WebShell()

    var body: some View {
        ZStack {
            // 웹뷰가 화면 끝까지 깔리고 탭바는 그 위에 뜬다. 웹이 env(safe-area-inset-*)로 위아래 여백을 직접 잡는다.
            // 키보드 영역도 무시해서, 키보드는 WKWebView가 알아서 피하고 탭바는 따라 올라오지 않는다.
            ShellTabBar(shell: shell)
                .ignoresSafeArea()
            if let message = shell.loadError {
                LoadErrorView(message: message, onRetry: shell.reload)
            }
        }
        .onOpenURL { url in
            if !shell.open(url: url) { KakaoSignIn.handle(url) }
        }
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
            if let url = activity.webpageURL { _ = shell.open(url: url) }
        }
    }
}

private struct LoadErrorView: View {
    let message: String
    let onRetry: () -> Void

    var body: some View {
        VStack(spacing: 16) {
            Text("연결하지 못했어요")
                .font(.headline)
            Text(message)
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button("다시 시도", action: onRetry)
                .buttonStyle(.borderedProminent)
                .tint(Color.thread)
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(uiColor: .systemBackground))
    }
}

extension UIColor {
    static let thread = ShellColors.dynamic("thread", light: 0xc4463c, dark: 0xe0675c)
}

extension Color {
    static let thread = Color(uiColor: .thread)
}
