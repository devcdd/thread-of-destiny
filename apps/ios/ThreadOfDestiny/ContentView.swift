import SwiftUI
import WebKit

struct ContentView: View {
    @State private var shell = WebShell()

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                WebView(webView: shell.webView)
                    // 웹이 env(safe-area-inset-*)로 상단 여백을 직접 잡는다. 탭바가 없을 때는 아래까지 웹이 채운다.
                    .ignoresSafeArea(edges: shell.showsTabBar ? .top : .vertical)
                if let message = shell.loadError {
                    LoadErrorView(message: message, onRetry: shell.reload)
                }
            }
            if shell.showsTabBar {
                TabBar(tabs: shell.tabs, selected: shell.selectedTab, onSelect: shell.select)
                    .overlay {
                        // 웹 팝업의 배경이 서서히 어두워지는 시간(fade-in 150ms)에 맞춰 같이 어두워진다.
                        Color.black
                            .opacity(shell.tabBarDim)
                            .animation(.easeOut(duration: 0.15), value: shell.tabBarDim)
                            .ignoresSafeArea(edges: .bottom)
                            .contentShape(Rectangle())
                            .onTapGesture {}
                            .allowsHitTesting(shell.tabBarDim > 0)
                    }
            }
        }
        // 키보드는 WKWebView가 알아서 피한다. SwiftUI가 화면을 줄이면 탭바가 키보드 위로 따라 올라온다.
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .onOpenURL { url in
            if !shell.open(url: url) { KakaoSignIn.handle(url) }
        }
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
            if let url = activity.webpageURL { _ = shell.open(url: url) }
        }
    }
}

private struct WebView: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

private struct TabBar: View {
    let tabs: [WebShell.TabItem]
    let selected: WebShell.TabItem?
    let onSelect: (WebShell.TabItem) -> Void

    var body: some View {
        HStack(spacing: 0) {
            ForEach(tabs) { tab in
                let isActive = tab.path == selected?.path
                Button {
                    onSelect(tab)
                } label: {
                    VStack(spacing: 3) {
                        // 기호마다 폭이 달라서, 선택 아이콘으로 갈아 끼울 때 자리가 바뀌어 라벨까지 다시 그려지지 않게 크기를 고정한다.
                        Image(systemName: isActive ? tab.activeSymbol : tab.symbol)
                            .font(.system(size: 20))
                            .frame(width: 32, height: 24)
                            .contentTransition(.identity)
                            .overlay(alignment: .topTrailing) {
                                if tab.badge > 0 {
                                    Badge(count: tab.badge).offset(x: 14, y: -6)
                                }
                            }
                        // 굵기가 바뀌어도 글자 폭이 흔들리지 않게 두 굵기 중 넓은 쪽 폭을 잡아 둔다.
                        // 한글은 보통 굵기가 semibold보다 조금 넓어서, semibold 폭만 잡으면 보통 굵기 글자 끝이 잘린다.
                        // 탭이 넷이라 좁은 iPhone에서 "우리 이거 정하자"가 잘리지 않게 한 줄로 두고 글자를 조금 줄인다.
                        ZStack {
                            Text(tab.title).font(.system(size: 11, weight: .semibold)).hidden()
                            Text(tab.title).font(.system(size: 11, weight: .regular)).hidden()
                            Text(tab.title).font(.system(size: 11, weight: isActive ? .semibold : .regular))
                        }
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                    }
                    .frame(maxWidth: .infinity, minHeight: 50)
                    .foregroundStyle(isActive ? Color.primary : Color.secondary)
                    .contentShape(Rectangle())
                }
                .buttonStyle(TabButtonStyle())
                .accessibilityAddTraits(isActive ? .isSelected : [])
            }
        }
        .padding(.top, 4)
        // 선택이 바뀔 때 글자가 서서히 바뀌며 번지지 않게 애니메이션을 끈다.
        .transaction { $0.animation = nil }
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
    }
}

/// .plain은 누르는 동안 글자와 아이콘을 흐리게 해서, 탭을 누르면 꺼졌다 켜지는 것처럼 보인다.
/// iOS 기본 탭바처럼 누를 때 모양을 바꾸지 않는다
private struct TabButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
    }
}

private struct Badge: View {
    let count: Int

    var body: some View {
        Text("\(count)")
            .font(.system(size: 11, weight: .semibold))
            .monospacedDigit()
            .foregroundStyle(.white)
            .padding(.horizontal, 5)
            .frame(minWidth: 18, minHeight: 18)
            .background(Capsule().fill(Color.thread))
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

extension Color {
    /// 웹 index.css의 --color-thread와 맞춘다.
    static let thread = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0xe0 / 255, green: 0x67 / 255, blue: 0x5c / 255, alpha: 1)
            : UIColor(red: 0xc4 / 255, green: 0x46 / 255, blue: 0x3c / 255, alpha: 1)
    })
}
