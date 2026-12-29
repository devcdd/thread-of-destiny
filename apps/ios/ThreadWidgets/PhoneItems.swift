import EventKit
import Foundation

/// 캘린더 위젯에 겹쳐 그릴 폰 일정. 서버를 거치지 않고 위젯이 휴대폰 캘린더에서 바로 읽는다
enum PhoneItems {
    static let owner = "phone"

    // 날짜로 바꾸고 거르는 규칙은 웹 phoneEvents.ts와 맞춘다.
    private static let ownUID = "@thread-of-destiny"
    private static let titleMax = 50

    /// days의 첫날부터 마지막 날까지. 앱에서 고른 캘린더가 없거나 권한이 없으면 비어 있다
    static func load(_ days: ClosedRange<String>, besides ours: [WidgetSummary.CalendarItem]) async -> [WidgetSummary.CalendarItem] {
        let ids = Set(WidgetShared.phoneCalendarIds)
        guard !ids.isEmpty, EKEventStore.authorizationStatus(for: .event) == .fullAccess,
              let from = Day.date(days.lowerBound), let to = Day.date(days.upperBound) else { return [] }
        return items(await PhoneCalendar.events(from: from, to: to, calendarIds: ids), in: days, besides: ours)
    }

    static func items(_ events: [PhoneCalendar.Event], in days: ClosedRange<String>, besides ours: [WidgetSummary.CalendarItem]) -> [WidgetSummary.CalendarItem] {
        // 우리 일정으로 옮긴 것은 두 번 보이지 않게 뺀다.
        let moved = Set(ours.map(key))
        return events.filter { !$0.uid.hasSuffix(ownUID) }
            .map(item)
            .filter { $0.startsOn <= days.upperBound && days.lowerBound <= $0.endsOn && !moved.contains(key($0)) }
            .sorted { ($0.startsOn, $0.startTime ?? "") < ($1.startsOn, $1.startTime ?? "") }
    }

    private static func item(_ event: PhoneCalendar.Event) -> WidgetSummary.CalendarItem {
        let title = event.title.trimmingCharacters(in: .whitespacesAndNewlines)
        let startsOn = event.days?.startsOn ?? Day.text(event.start)
        // 자정에 끝나는 일정이 다음 날 칸에도 보이지 않게 전날까지로 본다.
        let endsOn = event.days?.endsOn ?? Day.text(max(event.start, event.end.addingTimeInterval(-1)))
        return WidgetSummary.CalendarItem(
            title: title.isEmpty ? "제목 없는 일정" : title, startsOn: startsOn, endsOn: endsOn, owner: owner,
            startTime: event.days == nil ? Day.clock(event.start) : nil, color: event.color)
    }

    private static func key(_ item: WidgetSummary.CalendarItem) -> String {
        let title = item.title.trimmingCharacters(in: .whitespacesAndNewlines).prefix(titleMax).trimmingCharacters(in: .whitespacesAndNewlines)
        return "\(item.startsOn) \(item.startTime ?? "") \(title)"
    }
}
