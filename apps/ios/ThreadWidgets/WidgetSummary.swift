import Foundation

/// 서버 GET /api/widget의 답. server/internal/widget/widget.go의 widgetSummary와 맞춘다.
struct WidgetSummary: Codable, Sendable {
    struct Person: Codable, Sendable {
        let id: String
        let nickname: String
        let color: String
    }

    struct Schedule: Codable, Sendable {
        let title: String
        let startsOn: String
        let endsOn: String
        let startTime: String?
        /// both, anniversary. 예전 서버는 한 사람 일정(me, partner)도 보냈다
        let owner: String
    }

    /// 캘린더 위젯이 그릴 것. 서버 calendar.go의 widgetCalendar와 맞춘다
    struct CalendarInfo: Codable, Sendable {
        let items: [CalendarItem]
        let holidays: [String]
        let decos: [Deco]
    }

    struct CalendarItem: Codable, Sendable {
        let title: String
        let startsOn: String
        let endsOn: String
        /// both, me, partner, anniversary. 폰 일정은 PhoneItems.owner다
        let owner: String
        /// 종일 일정과 기념일에는 없다
        var startTime: String?
        /// 폰 일정에만 있는 원래 캘린더의 색
        var color: String?

        var isPhone: Bool { owner == PhoneItems.owner }

        /// 시작하는 시각. 웹 dates.ts의 formatClock처럼 "오후 7:00"으로 쓴다
        var clockLabel: String? {
            guard let parts = startTime?.split(separator: ":").compactMap({ Int($0) }), parts.count >= 2 else { return nil }
            return "\(parts[0] < 12 ? "오전" : "오후") \(parts[0] % 12 == 0 ? 12 : parts[0] % 12):\(String(format: "%02d", parts[1]))"
        }
    }

    struct Deco: Codable, Sendable {
        /// tape, fill
        let kind: String
        let pattern: String
        let color: String
        /// 불투명도(%)
        let opacity: Int
        let startsOn: String
        let endsOn: String

        func looksSame(as other: Deco) -> Bool {
            kind == other.kind && pattern == other.pattern && color == other.color && opacity == other.opacity
        }
    }

    struct Stats: Codable, Sendable {
        let fullness: Int
        let energy: Int
        let happiness: Int
    }

    struct Pet: Codable, Sendable {
        let name: String
        let level: Int
        let stats: Stats
        let ready: Bool
    }

    struct Diary: Codable, Sendable {
        let mine: Bool
        let partner: Bool
        let partnerBody: String
        let comments: Int
    }

    struct Location: Codable, Sendable {
        let label: String
        let lat: Double
        let lng: Double
    }

    struct Trip: Codable, Sendable {
        let traveler: String
        let name: String
        let fromMe: Bool
        let progress: Double
        let arrivesAt: Date
        /// 지금부터 닿을 때까지 빠르기가 바뀌는 때마다 찍은 자리. 예전 서버는 주지 않는다
        var track: [TrackPoint]?

        /// 만나서 멈춰 있으면 다시 출발하는 때. 이어진 두 점의 몫이 같으면 그 사이는 멈춘 동안이다
        func restsUntil(at date: Date) -> Date? {
            guard let track, let first = track.first else { return nil }
            let date = max(date, first.at)
            for (a, b) in zip(track, track.dropFirst()) where a.at <= date && date < b.at {
                return abs(b.progress - a.progress) < 1e-9 ? b.at : nil
            }
            return nil
        }

        /// date에 실을 따라 간 몫(0~1). received는 요약을 받은 때다
        func progress(at date: Date, received: Date) -> Double {
            guard let track, let first = track.first else {
                // 점이 없으면 받은 때의 자리에서 도착까지 고르게 간다고 본다.
                let whole = arrivesAt.timeIntervalSince(received)
                guard whole > 0 else { return 1 }
                return min(1, max(0, progress + (1 - progress) * date.timeIntervalSince(received) / whole))
            }
            guard date > first.at else { return first.progress }
            for (a, b) in zip(track, track.dropFirst()) where date < b.at {
                return a.progress + (b.progress - a.progress) * date.timeIntervalSince(a.at) / b.at.timeIntervalSince(a.at)
            }
            return track.last?.progress ?? 1
        }
    }

    struct TrackPoint: Codable, Sendable {
        let at: Date
        let progress: Double
    }

    struct MapInfo: Codable, Sendable {
        let mine: Location?
        let partner: Location?
        let distanceKm: Double?
        let trips: [Trip]?
    }

    struct Food: Codable, Sendable {
        let no: Int
        let name: String
        let categories: [String]
    }

    struct Foods: Codable, Sendable {
        let today: Food?
        let todo: Int
        let done: Int
    }

    let linked: Bool
    let now: Date
    let today: String
    let me: Person?
    let partner: Person?
    let pokeTotal: Int
    let schedule: Schedule?
    /// 예전 서버는 주지 않는다
    var calendar: CalendarInfo?
    /// mine은 상대가 돌보는 내 캐릭터, partner는 내가 돌보는 상대 캐릭터다
    let pets: [String: Pet]?
    let diary: Diary
    let map: MapInfo
    let foods: Foods
    /// 코드의 문구와 주소 대신 쓸 것(WidgetCopy.swift). 예전 서버는 주지 않는다
    var texts: [String: String]?
    var links: [String: String]?
    /// 요약을 다시 받는 간격(초). 예전 서버는 주지 않는다
    var refreshSeconds: Double?

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let text = try decoder.singleValueContainer().decode(String.self)
            guard let date = parseServerDate(text) else {
                throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "날짜가 아닙니다: \(text)"))
            }
            return date
        }
        return decoder
    }()

    static let encoder: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }()
}

/// Go는 초 밑을 나노초까지 적어서 ISO8601DateFormatter가 읽지 못한다. 초 밑을 떼고 따로 더한다.
private func parseServerDate(_ text: String) -> Date? {
    var whole = text
    var fraction = 0.0
    if let dot = text.firstIndex(of: ".") {
        let rest = text[text.index(after: dot)...]
        let digits = rest.prefix { $0.isNumber }
        fraction = Double("0." + digits) ?? 0
        whole = String(text[..<dot]) + rest.dropFirst(digits.count)
    }
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime]
    return formatter.date(from: whole)?.addingTimeInterval(fraction)
}

/// 위젯이 그릴 것. 요약을 못 받았을 때 왜 못 받았는지도 담는다
enum WidgetContent: Sendable {
    /// 앱에서 로그인하지 않았다
    case signedOut
    /// 로그인했지만 아직 상대와 이어지지 않았다
    case unlinked
    /// 한 번도 받지 못했는데 지금도 연결이 안 된다
    case unavailable
    case ready(WidgetSummary)

    var summary: WidgetSummary? {
        if case .ready(let summary) = self { return summary }
        return nil
    }
}

extension WidgetSummary {
    /// 위젯 고르기 화면과 자리표시에 쓰는 본보기. 로그인하지 않은 사람에게도 위젯이 어떻게 생겼는지 보여 준다
    static let sample = WidgetSummary(
        linked: true,
        now: Date(),
        today: Day.text(Date()),
        me: Person(id: "me", nickname: "도윤", color: "#5b7fa6"),
        partner: Person(id: "partner", nickname: "서연", color: "#c4697c"),
        pokeTotal: 12,
        schedule: Schedule(title: "제주도 여행", startsOn: Day.text(Date().addingTimeInterval(12 * 86400)), endsOn: Day.text(Date().addingTimeInterval(14 * 86400)), startTime: nil, owner: "both"),
        calendar: sampleCalendar,
        pets: [
            "mine": Pet(name: "도윤", level: 11, stats: Stats(fullness: 54, energy: 63, happiness: 72), ready: true),
            "partner": Pet(name: "서연", level: 12, stats: Stats(fullness: 82, energy: 46, happiness: 91), ready: true),
        ],
        diary: Diary(mine: false, partner: true, partnerBody: "퇴근길에 붕어빵 샀는데 네 생각나서 두 개 더 샀어", comments: 0),
        map: MapInfo(
            mine: Location(label: "서울", lat: 37.5665, lng: 126.978),
            partner: Location(label: "부산", lat: 35.1796, lng: 129.0756),
            distanceKm: 325,
            trips: [Trip(traveler: "rabbit", name: "토끼", fromMe: true, progress: 0.56, arrivesAt: Date().addingTimeInterval(80 * 60))]
        ),
        foods: Foods(today: Food(no: 23, name: "마라탕", categories: ["chinese", "asian"]), todo: 37, done: 43)
    )

    private static var sampleCalendar: CalendarInfo {
        func day(_ offset: Int) -> String { Day.text(Date().addingTimeInterval(Double(offset) * 86400)) }
        func item(_ title: String, _ from: Int, _ to: Int, _ owner: String, _ time: String? = nil) -> CalendarItem {
            CalendarItem(title: title, startsOn: day(from), endsOn: day(to), owner: owner, startTime: time)
        }
        return CalendarInfo(
            items: [
                item("300일", 5, 5, "anniversary"), item("제주도 여행", 12, 14, "both"), item("저녁 약속", 0, 0, "both", "19:00"), item("영화", 3, 3, "both", "14:30"), item("전시", -6, -6, "both"),
                item("치과", 0, 0, "me", "10:00"), item("회식", 1, 1, "partner", "18:30"), item("필라테스", -2, -2, "partner", "07:30"), item("헬스", 6, 6, "me"),
            ],
            holidays: [],
            decos: [
                Deco(kind: "fill", pattern: "solid", color: "#f5cf4f", opacity: 17, startsOn: day(12), endsOn: day(14)),
                Deco(kind: "tape", pattern: "check", color: "#e57aa5", opacity: 100, startsOn: day(0), endsOn: day(2)),
            ]
        )
    }
}

/// 서버는 날짜를 한국 시간 기준 YYYY-MM-DD로 준다
enum Day {
    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Asia/Seoul") ?? .current
        calendar.locale = Locale(identifier: "ko_KR")
        return calendar
    }()

    static func date(_ text: String) -> Date? {
        let parts = text.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    static func text(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// HH:MM
    static func clock(_ date: Date) -> String {
        let parts = calendar.dateComponents([.hour, .minute], from: date)
        return String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
    }

    /// at이 속한 날부터 day까지 남은 날. 지났으면 0이다
    static func daysLeft(until day: String, at: Date) -> Int {
        guard let target = date(day) else { return 0 }
        let from = calendar.startOfDay(for: at)
        return max(0, calendar.dateComponents([.day], from: from, to: target).day ?? 0)
    }

    static func nextMidnight(after date: Date) -> Date {
        calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: date)) ?? date.addingTimeInterval(86400)
    }

    private static let weekdays = ["일", "월", "화", "수", "목", "금", "토"]

    /// "12월 22일 (화)"
    static func label(_ day: String) -> String {
        guard let date = date(day) else { return day }
        let parts = calendar.dateComponents([.month, .day, .weekday], from: date)
        return "\(parts.month ?? 0)월 \(parts.day ?? 0)일 (\(weekdays[(parts.weekday ?? 1) - 1]))"
    }

    /// "12월 10일 목요일"
    static func longLabel(_ date: Date) -> String {
        let parts = calendar.dateComponents([.month, .day, .weekday], from: date)
        return "\(parts.month ?? 0)월 \(parts.day ?? 0)일 \(weekdays[(parts.weekday ?? 1) - 1])요일"
    }
}
