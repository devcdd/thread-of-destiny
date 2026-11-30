import SwiftUI

@main
struct ThreadOfDestinyApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    init() {
        KakaoSignIn.configure()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .onAppear(perform: Theme.restore)
        }
    }
}
