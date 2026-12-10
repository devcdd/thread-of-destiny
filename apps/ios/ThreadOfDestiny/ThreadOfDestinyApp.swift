import SwiftUI
import WidgetKit

@main
struct ThreadOfDestinyApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase

    init() {
        KakaoSignIn.configure()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .onAppear(perform: Theme.restore)
        }
        // 앱에서 글을 쓰거나 캐릭터를 돌본 것이 홈 화면에 나가자마자 위젯에 보이게 한다.
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { WidgetCenter.shared.reloadAllTimelines() }
        }
    }
}
