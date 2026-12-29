import EventKit
import UIKit

/// 휴대폰 캘린더의 일정을 읽어 웹에 넘기고, 웹의 일정 폼에서 적은 것을 휴대폰 캘린더에 저장한다. 앱도 웹도 서버로 보내지 않는다.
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
                    "isWritable": calendar.allowsContentModifications,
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
        case "create":
            try requireAccess()
            guard let calendar = (message["calendarId"] as? String).flatMap(store.calendar(withIdentifier:)), calendar.allowsContentModifications else {
                throw BridgeError("일정을 추가할 수 없는 캘린더입니다")
            }
            let event = EKEvent(eventStore: store)
            event.calendar = calendar
            event.notes = (message["memo"] as? String).flatMap { $0.isEmpty ? nil : $0 }
            guard try Self.fill(event, from: message) else { throw BridgeError("일정의 날짜가 필요합니다") }
            try store.save(event, span: .thisEvent, commit: true)
            return nil
        case "update":
            try requireAccess()
            guard let event = (message["id"] as? String).flatMap(find) else { throw BridgeError("일정을 찾지 못했습니다") }
            guard Self.isEditable(event) else { throw BridgeError("고칠 수 없는 일정입니다") }
            _ = try Self.fill(event, from: message)
            do {
                try store.save(event, span: message["span"] as? String == "future" ? .futureEvents : .thisEvent, commit: true)
            } catch {
                // 저장하지 못한 값이 저장소에 남아 다음 저장에 섞이지 않게 되돌린다.
                store.reset()
                throw error
            }
            return nil
        default:
            throw BridgeError("모르는 캘린더 동작입니다")
        }
    }

    /// 웹이 보낸 값만 바꾼다. 날짜를 채웠으면 true다
    private static func fill(_ event: EKEvent, from message: [String: Any]) throws -> Bool {
        if let title = message["title"] as? String { event.title = title }
        if let location = message["location"] as? String { event.location = location.isEmpty ? nil : location }
        guard let isAllDay = message["isAllDay"] as? Bool else { return false }
        if isAllDay {
            guard let start = day(message["startsOn"], in: .current), let end = day(message["endsOn"], in: .current), start <= end else {
                throw BridgeError("startsOn, endsOn이 필요합니다")
            }
            (event.isAllDay, event.startDate, event.endDate) = (true, start, end)
        } else {
            guard let start = message["startAt"] as? Double, let end = message["endAt"] as? Double, start <= end else {
                throw BridgeError("startAt, endAt이 필요합니다")
            }
            event.isAllDay = false
            event.startDate = Date(timeIntervalSince1970: start / 1000)
            event.endDate = Date(timeIntervalSince1970: end / 1000)
        }
        return true
    }

    /// events가 준 id로 그 회차를 찾는다
    private func find(_ id: String) -> EKEvent? {
        guard let colon = id.lastIndex(of: ":"), let seconds = TimeInterval(id[id.index(after: colon)...]) else { return nil }
        let start = Date(timeIntervalSince1970: seconds)
        let predicate = store.predicateForEvents(withStart: start.addingTimeInterval(-1), end: start.addingTimeInterval(86_400), calendars: nil)
        return store.events(matching: predicate).first {
            $0.calendarItemIdentifier == id[..<colon] && Int($0.startDate.timeIntervalSince1970) == Int(seconds)
        }
    }

    /// 다른 사람이 초대한 일정은 고쳐도 주최자의 것과 어긋나서 고치지 못하게 한다
    private nonisolated static func isEditable(_ event: EKEvent) -> Bool {
        event.calendar.allowsContentModifications && (event.organizer?.isCurrentUser ?? true)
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
        let isEditable: Bool
        let isRepeating: Bool
        /// 종일 일정일 때만 있다. 마지막 날을 포함한다
        let days: (startsOn: String, endsOn: String)?

        var payload: [String: Any] {
            var payload: [String: Any] = [
                "id": id, "calendarId": calendarId, "uid": uid, "title": title, "location": location, "isAllDay": days != nil,
                "isEditable": isEditable, "isRepeating": isRepeating,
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
                isEditable: isEditable(event),
                isRepeating: event.hasRecurrenceRules || event.isDetached,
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

    /// YYYY-MM-DD를 그 시간대의 0시로 읽는다. 종일 일정은 기기 시간대로 저장한다
    private static func day(_ value: Any?, in timeZone: TimeZone? = TimeZone(identifier: "Asia/Seoul")) -> Date? {
        guard let value = value as? String else { return nil }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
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
