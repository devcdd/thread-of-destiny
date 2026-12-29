import EventKit
import UIKit

/// 휴대폰 캘린더의 일정을 읽어 웹에 넘긴다. 읽기만 하고 고치지 않으며, 앱도 웹도 서버로 보내지 않는다.
/// 메시지 형식은 apps/web/src/shared/lib/nativeApp.ts의 phoneCalendar와 맞춘다.
@MainActor
final class DeviceCalendar {
    private let store = EKEventStore()
    private let emit: (String, [String: Any]) -> Void

    init(emit: @escaping (String, [String: Any]) -> Void) {
        self.emit = emit
        // 앱이 켜져 있는 동안 계속 살아 있어서 듣기를 멈추지 않는다.
        NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.emit("calendar", ["event": "changed"]) }
        }
    }

    func handle(_ message: [String: Any]) async throws -> Any? {
        switch message["action"] as? String {
        case "status":
            return Self.status
        case "request":
            if Self.status == "undetermined" {
                _ = try await store.requestFullAccessToEvents()
                // 허락받기 전에 만든 저장소는 비어 있는 채로 남을 수 있다.
                store.reset()
            }
            return Self.status
        case "list":
            try requireAccess()
            return store.calendars(for: .event).map { calendar in
                [
                    "id": calendar.calendarIdentifier,
                    "title": calendar.title,
                    "account": calendar.source?.title ?? "",
                    "color": Self.hex(calendar.cgColor),
                ]
            }
        case "events":
            try requireAccess()
            guard let from = Self.day(message["from"]), let to = Self.day(message["to"]), from <= to else {
                throw BridgeError("from, to가 필요합니다")
            }
            let ids = Set(message["calendarIds"] as? [String] ?? [])
            let events = await Self.events(from: from, to: to, calendarIds: ids)
            return events.map(\.payload)
        default:
            throw BridgeError("모르는 캘린더 동작입니다")
        }
    }

    private static var status: String {
        switch EKEventStore.authorizationStatus(for: .event) {
        case .fullAccess: "granted"
        // 쓰기만 허락한 상태에서는 전체 접근을 다시 물을 수 있다.
        case .notDetermined, .writeOnly: "undetermined"
        default: "denied"
        }
    }

    private func requireAccess() throws {
        guard Self.status == "granted" else { throw BridgeError("캘린더 접근을 허용하지 않았습니다") }
    }

    private struct Event: Sendable {
        let id: String
        let calendarId: String
        let uid: String
        let title: String
        let location: String
        let start: Date
        let end: Date
        /// 종일 일정일 때만 있다. 마지막 날을 포함한다
        let days: (startsOn: String, endsOn: String)?

        var payload: [String: Any] {
            var payload: [String: Any] = [
                "id": id, "calendarId": calendarId, "uid": uid, "title": title, "location": location, "isAllDay": days != nil,
            ]
            if let days {
                payload["startsOn"] = days.startsOn
                payload["endsOn"] = days.endsOn
            } else {
                payload["startAt"] = (start.timeIntervalSince1970 * 1000).rounded()
                payload["endAt"] = (end.timeIntervalSince1970 * 1000).rounded()
            }
            return payload
        }
    }

    /// 반복 일정은 회차마다 하나씩 나온다. 시간대 때문에 가장자리 날이 빠지지 않게 앞뒤로 하루씩 넓혀 찾고, 웹이 날짜로 다시 거른다
    @concurrent
    private nonisolated static func events(from: Date, to: Date, calendarIds: Set<String>) async -> [Event] {
        // 메인 스레드가 쓰는 저장소는 넘겨받을 수 없어서 따로 연다.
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
                start: start,
                end: end,
                days: event.isAllDay ? allDayRange(start, end) : nil)
        }
    }

    private nonisolated static func isDeclined(_ event: EKEvent) -> Bool {
        event.attendees?.contains { $0.isCurrentUser && $0.participantStatus == .declined } ?? false
    }

    /// 종일 일정은 기기 시간대의 날짜로 온다. 끝이 다음 날 0시로 오는 것도 마지막 날로 맞춘다
    private nonisolated static func allDayRange(_ start: Date, _ end: Date) -> (startsOn: String, endsOn: String) {
        let last = max(start, end.addingTimeInterval(-1))
        return (dayString(start), dayString(last))
    }

    private nonisolated static func dayString(_ date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// YYYY-MM-DD를 한국 시간 0시로 읽는다
    private static func day(_ value: Any?) -> Date? {
        guard let value = value as? String else { return nil }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(identifier: "Asia/Seoul")
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.date(from: value)
    }

    private static func hex(_ color: CGColor?) -> String {
        guard let color, let space = CGColorSpace(name: CGColorSpace.sRGB),
              let parts = color.converted(to: space, intent: .defaultIntent, options: nil)?.components, parts.count >= 3 else { return "#888888" }
        let bytes = parts.prefix(3).map { Int((min(max($0, 0), 1) * 255).rounded()) }
        return String(format: "#%02x%02x%02x", bytes[0], bytes[1], bytes[2])
    }
}
