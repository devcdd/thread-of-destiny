import WidgetKit

struct SummaryEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
}

/// 요약 하나로 그리는 위젯들이 같이 쓴다. 서버가 정한 간격마다 다시 받고, 날짜가 바뀌는 자정에도 한 번 다시 그린다.
struct SummaryProvider: TimelineProvider {
    /// 요약을 다시 받는 간격. 서버가 정하지 않았으면 15분이다. iOS가 위젯을 새로 그리는 횟수를 하루 단위로 제한해서 5분보다 줄이지 않는다
    static func refreshSeconds(_ content: WidgetContent) -> TimeInterval {
        min(max(content.summary?.refreshSeconds ?? 15 * 60, 5 * 60), 6 * 60 * 60)
    }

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
            let content = await WidgetAPI.content()
            let plan = Self.plan(from: Date(), refresh: Self.refreshSeconds(content))
            completion(Timeline(entries: plan.dates.map { SummaryEntry(date: $0, content: content) }, policy: .after(plan.reload)))
        }
    }

    /// 엔트리를 둘 시각과 다시 받을 시각. 다시 받기 전에 자정이 끼면 자정에도 한 번 그린다.
    static func plan(from now: Date, refresh seconds: TimeInterval) -> (dates: [Date], reload: Date) {
        let midnight = Day.nextMidnight(after: now)
        let refresh = now.addingTimeInterval(seconds)
        return (midnight < refresh ? [now, midnight] : [now], min(refresh, midnight.addingTimeInterval(60)))
    }

    /// 위젯 고르기 화면에서는 로그인하지 않은 사람에게도 본보기를 보여 준다
    static func previewable(_ isPreview: Bool) async -> WidgetContent {
        let content = await WidgetAPI.content()
        if isPreview, content.summary == nil { return .ready(.sample) }
        return content
    }
}
