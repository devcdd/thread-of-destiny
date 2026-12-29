import CoreGraphics
import EventKit

/// 휴대폰 캘린더의 일정 읽기. 앱은 웹에 넘기고(DeviceCalendar.swift) 위젯은 바로 그린다(PhoneItems.swift). 둘 다 읽은 내용을 저장하지 않는다
enum PhoneCalendar {
    struct Event: Sendable {
        let id: String
        let calendarId: String
        let uid: String
        let title: String
        let location: String
        let memo: String
        let url: String
        /// #rrggbb
        let color: String
        let start: Date
        let end: Date
        let isEditable: Bool
        let isRepeating: Bool
        /// 종일 일정일 때만 있다. 마지막 날을 포함한다
        let days: (startsOn: String, endsOn: String)?
    }

    /// 반복 일정은 회차마다 하나씩 나온다. 시간대 때문에 가장자리 날이 빠지지 않게 앞뒤로 하루씩 넓혀 찾고, 받는 쪽이 날짜로 다시 거른다
    @concurrent
    static func events(from: Date, to: Date, calendarIds: Set<String>) async -> [Event] {
        // 앱의 메인 스레드가 쓰는 저장소는 넘겨받을 수 없어서 따로 연다.
        let store = EKEventStore()
        let calendars = store.calendars(for: .event).filter { calendarIds.contains($0.calendarIdentifier) }
        // calendars에 빈 배열을 넘기면 모든 캘린더를 찾을 수 있어서 먼저 끝낸다.
        guard !calendars.isEmpty else { return [] }
        let day: TimeInterval = 86_400
        let predicate = store.predicateForEvents(
            withStart: from.addingTimeInterval(-day), end: to.addingTimeInterval(2 * day), calendars: calendars)
        return store.events(matching: predicate).compactMap { event in
            guard let start = event.startDate, let end = event.endDate, event.status != .canceled, !isDeclined(event) else { return nil }
            return Event(
                id: "\(event.calendarItemIdentifier):\(Int(start.timeIntervalSince1970))",
                calendarId: event.calendar.calendarIdentifier,
                uid: event.calendarItemExternalIdentifier ?? "",
                title: event.title ?? "",
                location: event.location ?? "",
                memo: event.notes ?? "",
                url: event.url?.absoluteString ?? "",
                color: hex(event.calendar.cgColor),
                start: start,
                end: end,
                isEditable: isEditable(event),
                isRepeating: event.hasRecurrenceRules || event.isDetached,
                days: event.isAllDay ? allDayRange(start, end) : nil)
        }
    }

    private static func isDeclined(_ event: EKEvent) -> Bool {
        event.attendees?.contains { $0.isCurrentUser && $0.participantStatus == .declined } ?? false
    }

    /// 종일 일정은 기기 시간대의 날짜로 온다. 끝이 다음 날 0시로 오는 것도 마지막 날로 맞춘다
    private static func allDayRange(_ start: Date, _ end: Date) -> (startsOn: String, endsOn: String) {
        let last = max(start, end.addingTimeInterval(-1))
        return (dayString(start), dayString(last))
    }

    private static func dayString(_ date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// 다른 사람이 초대한 일정은 고쳐도 주최자의 것과 어긋나서 고치지 못하게 한다
    static func isEditable(_ event: EKEvent) -> Bool {
        event.calendar.allowsContentModifications && (event.organizer?.isCurrentUser ?? true)
    }

    static func hex(_ color: CGColor?) -> String {
        guard let color, let space = CGColorSpace(name: CGColorSpace.sRGB),
              let parts = color.converted(to: space, intent: .defaultIntent, options: nil)?.components, parts.count >= 3 else { return "#888888" }
        let bytes = parts.prefix(3).map { Int((min(max($0, 0), 1) * 255).rounded()) }
        return String(format: "#%02x%02x%02x", bytes[0], bytes[1], bytes[2])
    }
}
