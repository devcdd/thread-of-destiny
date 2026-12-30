import EventKit
import UIKit

/// 휴대폰 캘린더의 일정을 읽어 웹에 넘기고, 웹에서 적거나 지운 것을 휴대폰 캘린더에 반영한다. 앱도 웹도 서버로 보내지 않는다.
/// 메시지 형식은 apps/web/src/shared/lib/nativeApp.ts의 phoneCalendar와 맞춘다.
@MainActor
final class DeviceCalendar {
    private let store = EKEventStore()
    private let emit: (String, [String: Any]) -> Void

    init(emit: @escaping (String, [String: Any]) -> Void) {
        self.emit = emit
        // 앱이 켜져 있는 동안 계속 살아 있어서 듣기를 멈추지 않는다.
        NotificationCenter.default.addObserver(forName: .EKEventStoreChanged, object: store, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.emit("calendar", ["event": "changed"])
                WidgetBridge.reloadCalendars()
            }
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
                    "color": PhoneCalendar.hex(calendar.cgColor),
                    "isWritable": calendar.allowsContentModifications,
                ]
            }
        case "events":
            try requireAccess()
            guard let from = Self.day(message["from"]), let to = Self.day(message["to"]), from <= to else {
                throw BridgeError("from, to가 필요합니다")
            }
            let ids = Set(message["calendarIds"] as? [String] ?? [])
            let events = await PhoneCalendar.events(from: from, to: to, calendarIds: ids)
            return events.map(\.payload)
        case "create":
            try requireAccess()
            guard let calendar = (message["calendarId"] as? String).flatMap(store.calendar(withIdentifier:)), calendar.allowsContentModifications else {
                throw BridgeError("일정을 추가할 수 없는 캘린더입니다")
            }
            let event = EKEvent(eventStore: store)
            event.calendar = calendar
            guard try Self.fill(event, from: message) else { throw BridgeError("일정의 날짜가 필요합니다") }
            try store.save(event, span: .thisEvent, commit: true)
            return nil
        case "update":
            try requireAccess()
            guard let event = (message["id"] as? String).flatMap(find) else { throw BridgeError("일정을 찾지 못했습니다") }
            guard PhoneCalendar.isEditable(event) else { throw BridgeError("고칠 수 없는 일정입니다") }
            _ = try Self.fill(event, from: message)
            do {
                try store.save(event, span: message["span"] as? String == "future" ? .futureEvents : .thisEvent, commit: true)
            } catch {
                // 저장하지 못한 값이 저장소에 남아 다음 저장에 섞이지 않게 되돌린다.
                store.reset()
                throw error
            }
            return nil
        case "delete":
            try requireAccess()
            // 다른 앱에서 먼저 지운 일정은 실패로 보지 않고 웹이 따로 알린다.
            guard let event = (message["id"] as? String).flatMap(find) else { return "gone" }
            guard PhoneCalendar.isEditable(event) else { throw BridgeError("지울 수 없는 일정입니다") }
            do {
                try store.remove(event, span: message["span"] as? String == "future" ? .futureEvents : .thisEvent, commit: true)
            } catch {
                store.reset()
                throw error
            }
            return "deleted"
        default:
            throw BridgeError("모르는 캘린더 동작입니다")
        }
    }

    /// 웹이 보낸 값만 바꾼다. 날짜를 채웠으면 true다
    private static func fill(_ event: EKEvent, from message: [String: Any]) throws -> Bool {
        if let title = message["title"] as? String { event.title = title }
        if let location = message["location"] as? String { event.location = location.isEmpty ? nil : location }
        if let memo = message["memo"] as? String { event.notes = memo.isEmpty ? nil : memo }
        if let text = message["url"] as? String {
            let url = URL(string: text)
            guard text.isEmpty || url != nil else { throw BridgeError("URL의 형식이 올바르지 않습니다") }
            event.url = url
        }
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

    /// YYYY-MM-DD를 그 시간대의 0시로 읽는다. 종일 일정은 기기 시간대로 저장한다
    private static func day(_ value: Any?, in timeZone: TimeZone? = TimeZone(identifier: "Asia/Seoul")) -> Date? {
        guard let value = value as? String else { return nil }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.date(from: value)
    }
}

private extension PhoneCalendar.Event {
    var payload: [String: Any] {
        var payload: [String: Any] = [
            "id": id, "calendarId": calendarId, "uid": uid, "title": title, "location": location, "memo": memo, "url": url, "isAllDay": days != nil,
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
