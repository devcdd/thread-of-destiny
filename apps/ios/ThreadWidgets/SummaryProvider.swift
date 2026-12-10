import WidgetKit

struct SummaryEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
}

/// 요약 하나로 그리는 위젯들이 같이 쓴다. 15분마다 다시 받고, 날짜가 바뀌는 자정에도 한 번 다시 그린다.
struct SummaryProvider: TimelineProvider {
    static let refreshSeconds: TimeInterval = 15 * 60

    func placeholder(in context: Context) -> SummaryEntry {
        SummaryEntry(date: Date(), content: .ready(.sample))
    }

    func getSnapshot(in context: Context, completion: @escaping @Sendable (SummaryEntry) -> Void) {
        let isPreview = context.isPreview
        Task {
            completion(SummaryEntry(date: Date(), content: await Self.previewable(isPreview)))
        }
    }

    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<SummaryEntry>) -> Void) {
        Task {
            let now = Date()
            let content = await WidgetAPI.content()
            let midnight = Day.nextMidnight(after: now)
            let refresh = now.addingTimeInterval(Self.refreshSeconds)
            var entries = [SummaryEntry(date: now, content: content)]
            if midnight < refresh { entries.append(SummaryEntry(date: midnight, content: content)) }
            completion(Timeline(entries: entries, policy: .after(min(refresh, midnight.addingTimeInterval(60)))))
        }
    }

    /// 위젯 고르기 화면에서는 로그인하지 않은 사람에게도 본보기를 보여 준다
    static func previewable(_ isPreview: Bool) async -> WidgetContent {
        let content = await WidgetAPI.content()
        if isPreview, content.summary == nil { return .ready(.sample) }
        return content
    }
}
