import Foundation

/// 앱과 위젯 익스텐션이 App Group으로 나눠 쓰는 것.
/// 위젯은 웹뷰의 로그인 정보를 못 읽어서, 앱이 웹에서 받은 위젯 토큰과 캐릭터 그림을 여기 두고 위젯이 읽는다.
enum WidgetShared {
    static let appGroup = "group.kr.co.cdd.threadofdestiny"

    /// 캘린더 위젯의 kind. ThreadWidgets/CalendarWidget.swift와 맞춘다
    static let calendarKinds = ["CalendarWeekWidget", "CalendarTwoWeeksWidget", "CalendarMonthWidget"]

    private static var defaults: UserDefaults { UserDefaults(suiteName: appGroup) ?? .standard }

    /// 서버의 /api/widget을 부를 때 쓰는 토큰. 로그아웃하면 nil이다
    static var token: String? {
        get { defaults.string(forKey: "widget.token") }
        set { defaults.set(newValue, forKey: "widget.token") }
    }

    /// 지금 들어 있는 그림이 어떤 캐릭터로 그린 것인지. 웹이 같은 값이면 그림을 다시 보내지 않는다
    static var assetsKey: String? {
        get { defaults.string(forKey: "widget.assetsKey") }
        set { defaults.set(newValue, forKey: "widget.assetsKey") }
    }

    /// 캘린더 위젯에 겹쳐 보일 휴대폰 캘린더의 id. 일정은 여기 두지 않고 위젯이 그릴 때마다 읽는다
    static var phoneCalendarIds: [String] {
        get { defaults.stringArray(forKey: "widget.phoneCalendars") ?? [] }
        set { defaults.set(newValue, forKey: "widget.phoneCalendars") }
    }

    /// 캘린더 위젯의 일정 이름에 곱할 배율. 웹의 캘린더 설정에서 고른 단계이고, 받은 적이 없으면 1이다.
    /// 사람이 아니라 기기의 취향이라 로그아웃해도 지우지 않는다
    static var calendarLabelScale: Double {
        get { defaults.object(forKey: "widget.calendarLabelScale") as? Double ?? 1 }
        set { defaults.set(newValue, forKey: "widget.calendarLabelScale") }
    }

    /// 캘린더 위젯의 한 주를 시작하는 요일. 0이 일요일, 1이 월요일이고 배율처럼 기기의 취향이다
    static var calendarWeekStart: Int {
        get { defaults.integer(forKey: "widget.calendarWeekStart") }
        set { defaults.set(newValue, forKey: "widget.calendarWeekStart") }
    }

    private static var container: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
    }

    static var assetsDirectory: URL? { container?.appendingPathComponent("widget-assets", isDirectory: true) }

    /// 웹이 그려 보낸 그림(PNG). 이름은 영문 소문자, 숫자, 하이픈만 쓴다
    static func assetURL(_ name: String) -> URL? {
        assetsDirectory?.appendingPathComponent(name + ".png")
    }

    /// 위젯이 마지막으로 받은 요약. 연결이 끊겼을 때 이것을 보여 준다
    static var summaryURL: URL? { container?.appendingPathComponent("widget-summary.json") }

    /// 로그아웃하면 다음 사람이 앞사람의 것을 보지 않게 모두 지운다
    static func clear() {
        token = nil
        assetsKey = nil
        phoneCalendarIds = []
        for url in [assetsDirectory, summaryURL].compactMap({ $0 }) {
            try? FileManager.default.removeItem(at: url)
        }
    }
}
