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

/// 웹의 shakeForPoke(apps/web/src/pokeShake.ts)가 부른다. 웹이 흔들면 앱이 그리는 탭바는 가만히 있어서, 창을 통째로 흔들고 진동도 같은 박자로 울린다.
@MainActor
enum ScreenShake {
    private static let beat: TimeInterval = 0.045
    private static let impact = UIImpactFeedbackGenerator(style: .heavy)
    private static var vibration: Task<Void, Never>?

    static func run(durationMs: Int, amplitude: Double) {
        let duration = TimeInterval(min(max(durationMs, 100), 5000)) / 1000
        let amplitude = CGFloat(min(max(amplitude, 1), 20))
        vibrate(for: duration)
        // 동작 줄이기를 켠 사람에게는 진동만 준다.
        guard !UIAccessibility.isReduceMotionEnabled, let window = keyWindow() else { return }
        let beats = max(2, Int((duration / beat).rounded()))
        let animation = CAKeyframeAnimation(keyPath: "position")
        animation.isAdditive = true
        animation.duration = duration
        animation.calculationMode = .linear
        animation.values = (0...beats).map { i -> NSValue in
            if i == 0 || i == beats { return NSValue(cgPoint: .zero) }
            // 마지막 4분의 1 동안 잦아들어서 뚝 끊기지 않게 멈춘다. 웹 shakeFrames와 같은 모양이다.
            let fade = min(1, CGFloat(beats - i) / CGFloat(beats) * 4)
            let x = (i % 2 == 0 ? 1 : -1) * amplitude * fade * (0.7 + 0.3 * abs(sin(CGFloat(i) * 1.7)))
            let y = amplitude * 0.35 * fade * sin(CGFloat(i) * 2.3)
            return NSValue(cgPoint: CGPoint(x: x, y: y))
        }
        window.layer.add(animation, forKey: "pokeShake")
    }

    private static func vibrate(for duration: TimeInterval) {
        vibration?.cancel()
        impact.prepare()
        let end = Date().addingTimeInterval(duration)
        vibration = Task { @MainActor in
            while Date() < end, !Task.isCancelled {
                impact.impactOccurred(intensity: 1)
                try? await Task.sleep(for: .seconds(beat))
            }
        }
    }

    private static func keyWindow() -> UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return (scenes.first { $0.activationState == .foregroundActive } ?? scenes.first)?.keyWindow
    }
}
