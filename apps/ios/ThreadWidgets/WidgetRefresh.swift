import AppIntents
import SwiftUI
import WidgetKit

/// 새로 고침 버튼을 누른 때를 적어 둔다. 받아 온 것이 앞과 같아도 눌린 것이 보이게 잠깐 체크 표시를 띄우려는 것이다.
enum WidgetRefresh {
    /// 누른 뒤 체크 표시를 보여 주는 시간
    static let doneSeconds: TimeInterval = 2.5

    private static var defaults: UserDefaults { UserDefaults(suiteName: WidgetShared.appGroup) ?? .standard }

    static var lastAt: Date? { defaults.object(forKey: "refresh.lastAt") as? Date }

    static func mark(at now: Date) {
        defaults.set(now, forKey: "refresh.lastAt")
    }

    /// 체크 표시를 거둘 때. 지났으면 nil이다
    static func doneUntil(at now: Date) -> Date? {
        guard let until = lastAt?.addingTimeInterval(doneSeconds), now < until else { return nil }
        return until
    }
}

/// 요약을 지금 다시 받아 모든 위젯을 새로 그린다
struct RefreshIntent: AppIntent {
    static let title: LocalizedStringResource = "새로 고침"
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        _ = await WidgetAPI.content(fresh: true)
        WidgetRefresh.mark(at: Date())
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct RefreshButton: View {
    /// 방금 새로 고쳐서 체크 표시를 보여 줄 때
    let done: Bool
    /// 지도처럼 그림 위에 띄울 때. 아니면 카드 바탕에 놓이게 그림자 없이 옅게 칠한다
    var floats = true

    static let size: CGFloat = 24
    static let margin: CGFloat = 7

    var body: some View {
        Button(intent: RefreshIntent()) {
            Image(systemName: done ? "checkmark" : "arrow.clockwise")
                .font(.system(size: 10.5, weight: .bold))
                .foregroundStyle(done ? Color.thread : Color.ink)
                .frame(width: Self.size, height: Self.size)
                .background(Circle().fill(floats ? Color.card : Color.line).shadow(color: .black.opacity(floats ? 0.2 : 0), radius: 3, y: 1))
                // 보이는 동그라미보다 넓게 눌리게 한다.
                .padding(Self.margin)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
