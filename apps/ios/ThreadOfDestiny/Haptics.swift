import UIKit

/// 웹의 haptic(kind)(apps/web/src/haptics.ts)이 보낸 이름을 iOS 햅틱으로 울린다.
@MainActor
enum Haptics {
    private static let notification = UINotificationFeedbackGenerator()
    private static let selection = UISelectionFeedbackGenerator()
    private static let impacts: [String: UIImpactFeedbackGenerator] = [
        "light": UIImpactFeedbackGenerator(style: .light),
        "medium": UIImpactFeedbackGenerator(style: .medium),
        "heavy": UIImpactFeedbackGenerator(style: .heavy),
        "soft": UIImpactFeedbackGenerator(style: .soft),
        "rigid": UIImpactFeedbackGenerator(style: .rigid),
    ]

    static func play(_ kind: String) {
        switch kind {
        case "success": notification.notificationOccurred(.success)
        case "warning": notification.notificationOccurred(.warning)
        case "error": notification.notificationOccurred(.error)
        case "selection": selection.selectionChanged()
        default: impacts[kind]?.impactOccurred()
        }
    }
}
