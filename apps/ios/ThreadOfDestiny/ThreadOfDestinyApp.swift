import SwiftUI

@main
struct ThreadOfDestinyApp: App {
    init() {
        KakaoSignIn.configure()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .onOpenURL(perform: KakaoSignIn.handle)
        }
    }
}
