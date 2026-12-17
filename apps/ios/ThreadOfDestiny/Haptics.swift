import UIKit

/// 웹의 haptic(kind)(apps/web/src/shared/lib/haptics.ts)이 보낸 이름을 iOS 햅틱으로 울린다.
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

/// 웹의 shakeForPoke(apps/web/src/features/poke/pokeShake.ts)가 부른다. 웹이 흔들면 앱이 그리는 탭바는 가만히 있어서, 창을 통째로 흔들고 진동도 같은 박자로 울린다.
@MainActor
enum ScreenShake {
    private static let beat: TimeInterval = 0.045
    // 웹이 보낸 자리가 창을 화면 밖으로 밀어내지 않게 막는다(pt).
    private static let farthest: CGFloat = 40
    private static let impact = UIImpactFeedbackGenerator(style: .heavy)
    private static var vibration: Task<Void, Never>?

    /// frames는 창이 durationMs 동안 고르게 지나갈 자리([x, y] pt)다. 웹이 보내지 않으면 amplitude로 앱이 만든다.
    /// beatMs는 진동을 울리는 간격, intensity는 진동의 세기(0~1)다
    static func run(durationMs: Int, amplitude: Double, frames: [[Double]]? = nil, beatMs: Double? = nil, intensity: Double? = nil) {
        let duration = TimeInterval(min(max(durationMs, 100), 5000)) / 1000
        let beat = beatMs.flatMap { $0.isFinite ? min(max($0, 20), 1000) / 1000 : nil } ?? Self.beat
        let intensity = intensity.flatMap { $0.isFinite ? CGFloat(min(max($0, 0.1), 1)) : nil } ?? 1
        vibrate(for: duration, every: beat, intensity: intensity)
        // 동작 줄이기를 켠 사람에게는 진동만 준다.
        guard !UIAccessibility.isReduceMotionEnabled, let window = keyWindow() else { return }
        let animation = CAKeyframeAnimation(keyPath: "position")
        animation.isAdditive = true
        animation.duration = duration
        animation.calculationMode = .linear
        animation.values = (offsets(frames) ?? offsets(duration: duration, amplitude: CGFloat(min(max(amplitude, 1), 20)))).map { NSValue(cgPoint: $0) }
        window.layer.add(animation, forKey: "pokeShake")
    }

    /// 웹이 보낸 자리. 모양이 맞지 않으면 nil이다
    private static func offsets(_ frames: [[Double]]?) -> [CGPoint]? {
        guard let frames, (2...600).contains(frames.count), frames.allSatisfy({ $0.count == 2 && $0[0].isFinite && $0[1].isFinite }) else { return nil }
        return frames.map { CGPoint(x: min(max(CGFloat($0[0]), -farthest), farthest), y: min(max(CGFloat($0[1]), -farthest), farthest)) }
    }

    private static func offsets(duration: TimeInterval, amplitude: CGFloat) -> [CGPoint] {
        let beats = max(2, Int((duration / beat).rounded()))
        return (0...beats).map { i in
            if i == 0 || i == beats { return .zero }
            // 마지막 4분의 1 동안 잦아들어서 뚝 끊기지 않게 멈춘다. 웹 shakeOffsets와 같은 모양이다.
            let fade = min(1, CGFloat(beats - i) / CGFloat(beats) * 4)
            let x = (i % 2 == 0 ? 1 : -1) * amplitude * fade * (0.7 + 0.3 * abs(sin(CGFloat(i) * 1.7)))
            let y = amplitude * 0.35 * fade * sin(CGFloat(i) * 2.3)
            return CGPoint(x: x, y: y)
        }
    }

    private static func vibrate(for duration: TimeInterval, every beat: TimeInterval, intensity: CGFloat) {
        vibration?.cancel()
        impact.prepare()
        let end = Date().addingTimeInterval(duration)
        vibration = Task { @MainActor in
            while Date() < end, !Task.isCancelled {
                impact.impactOccurred(intensity: intensity)
                try? await Task.sleep(for: .seconds(beat))
            }
        }
    }

    private static func keyWindow() -> UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return (scenes.first { $0.activationState == .foregroundActive } ?? scenes.first)?.keyWindow
    }
}
