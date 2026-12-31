import AppIntents
import SwiftUI
import WidgetKit

/// 캘린더 위젯의 모양. 위젯 편집 화면에서 고른다
enum CalendarStyle: String, AppEnum {
    case labels, dots

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "모양"
    static let caseDisplayRepresentations: [CalendarStyle: DisplayRepresentation] = [.labels: "이름표", .dots: "점과 목록"]
}

struct CalendarWidgetIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "캘린더"
    static let description = IntentDescription("일정을 달력 칸에 이름표로 적을지, 점으로 찍고 목록에 적을지 골라요.")

    @Parameter(title: "모양", default: .labels)
    var style: CalendarStyle
}

struct CalendarEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
    let style: CalendarStyle
    /// 겹쳐 그릴 폰 일정
    var phone: [WidgetSummary.CalendarItem] = []
    /// 일정 이름의 글자와 줄 높이에 곱할 배율
    var labelScale: CGFloat = 1
    /// 한 주를 시작하는 요일. 0이 일요일, 1이 월요일이다
    var weekStart = 0
}

struct CalendarProvider: AppIntentTimelineProvider {
    let span: CalendarSpan

    func placeholder(in context: Context) -> CalendarEntry {
        CalendarEntry(date: Date(), content: .ready(.sample), style: .labels)
    }

    func snapshot(for configuration: CalendarWidgetIntent, in context: Context) async -> CalendarEntry {
        let now = Date()
        let content = await SummaryProvider.previewable(context.isPreview)
        let weekStart = WidgetShared.calendarWeekStart
        return CalendarEntry(date: now, content: content, style: configuration.style, phone: await phone(content, at: [now], weekStart: weekStart), labelScale: WidgetShared.calendarLabelScale, weekStart: weekStart)
    }

    func timeline(for configuration: CalendarWidgetIntent, in context: Context) async -> Timeline<CalendarEntry> {
        let style = configuration.style
        let content = await WidgetAPI.content()
        let plan = SummaryProvider.plan(from: Date(), refresh: SummaryProvider.refreshSeconds(content))
        let weekStart = WidgetShared.calendarWeekStart
        let phone = await phone(content, at: plan.dates, weekStart: weekStart)
        let labelScale = WidgetShared.calendarLabelScale
        return Timeline(entries: plan.dates.map { CalendarEntry(date: $0, content: content, style: style, phone: phone, labelScale: labelScale, weekStart: weekStart) }, policy: .after(plan.reload))
    }

    /// dates에 그릴 달력에 들어가는 폰 일정
    private func phone(_ content: WidgetContent, at dates: [Date], weekStart: Int) async -> [WidgetSummary.CalendarItem] {
        let days = dates.flatMap { span.weeks(at: $0, weekStart: weekStart).joined() }
        guard let summary = content.summary, let first = days.min(), let last = days.max() else { return [] }
        return await PhoneItems.load(first...last, besides: summary.calendar?.items ?? [])
    }
}

/// 이번 주 달력
struct CalendarWeekWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "CalendarWeekWidget", intent: CalendarWidgetIntent.self, provider: CalendarProvider(span: .week)) { entry in
            CalendarWidgetView(entry: entry, span: .week).widgetCard(opens: entry.content.link("calendar", "/calendar"))
        }
        .configurationDisplayName("캘린더 1주")
        .description("이번 주 두 사람의 일정과 달력 꾸미기를 보여 줘요.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

/// 이번 주와 다음 주 달력
struct CalendarTwoWeeksWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "CalendarTwoWeeksWidget", intent: CalendarWidgetIntent.self, provider: CalendarProvider(span: .twoWeeks)) { entry in
            CalendarWidgetView(entry: entry, span: .twoWeeks).widgetCard(opens: entry.content.link("calendar", "/calendar"))
        }
        .configurationDisplayName("캘린더 2주")
        .description("이번 주와 다음 주 일정을 보여 줘요.")
        .supportedFamilies([.systemMedium])
        .contentMarginsDisabled()
    }
}

/// 이번 달 달력
struct CalendarMonthWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "CalendarMonthWidget", intent: CalendarWidgetIntent.self, provider: CalendarProvider(span: .month)) { entry in
            CalendarWidgetView(entry: entry, span: .month).widgetCard(opens: entry.content.link("calendar", "/calendar"))
        }
        .configurationDisplayName("캘린더 한 달")
        .description("이번 달 일정을 한눈에 보여 줘요.")
        .supportedFamilies([.systemLarge])
        .contentMarginsDisabled()
    }
}

enum CalendarSpan {
    case week, twoWeeks, month

    /// date가 속한 주나 달의 날짜(YYYY-MM-DD)를 weekStart 요일부터 한 주씩 묶는다. 한 달은 앞뒤 달의 날로 빈칸을 채운다
    func weeks(at date: Date, weekStart: Int) -> [[String]] {
        let calendar = Day.calendar
        let today = calendar.startOfDay(for: date)
        func lead(_ day: Date) -> Int { (calendar.component(.weekday, from: day) - 1 - weekStart + 7) % 7 }
        var first = today, count = 1
        switch self {
        case .week: break
        case .twoWeeks: count = 2
        case .month:
            first = calendar.date(from: calendar.dateComponents([.year, .month], from: today)) ?? today
            let days = calendar.range(of: .day, in: .month, for: first)?.count ?? 31
            count = (lead(first) + days + 6) / 7
        }
        let blanks = lead(first)
        return (0..<count).map { week in
            (0..<7).map { day in
                Day.text(calendar.date(byAdding: .day, value: week * 7 + day - blanks, to: first) ?? first)
            }
        }
    }
}

/// 한 주에서 이름표 하나가 놓일 자리
struct CalendarSlot {
    let item: WidgetSummary.CalendarItem
    let from: Int
    let length: Int
    var lane: Int
    /// 한 줄로 이을 수 없는 막대를 빈 줄이 있는 날에만 꺼내 보인 조각인지
    var isExcerpt = false
    /// 이름 아랫줄에 시각을 적어 두 줄을 차지하는지
    var hasTime = false

    var days: Range<Int> { from..<from + length }
}

struct CalendarWeekLayout {
    private typealias Placed = (item: WidgetSummary.CalendarItem, days: ClosedRange<Int>)

    var slots: [CalendarSlot] = []
    /// 날마다 다 넣지 못한 일정 수
    var hidden = Array(repeating: 0, count: 7)

    /// 점으로 그릴 때 날짜 뒤에 까는 띠. 잇지 못한 막대는 점으로 찍어서 뺀다
    var bands: [CalendarSlot] { slots.filter { !$0.isExcerpt } }

    /// 이름표를 lanes줄까지 놓되, 다 넣지 못해 +n을 적을 날만 crowded줄로 줄여 맨 아래를 비운다
    init(week: [String], items: [WidgetSummary.CalendarItem], lanes: Int, crowded: Int) {
        var limits = Array(repeating: lanes, count: 7)
        self.init(week: week, items: items, limits: limits)
        // 한 날의 줄을 줄이면 그날을 지나는 막대가 밀려 다른 날에도 +n이 생길 수 있다.
        while let day = limits.indices.first(where: { hidden[$0] > 0 && limits[$0] > crowded }) {
            limits[day] = crowded
            self.init(week: week, items: items, limits: limits)
        }
    }

    /// 이름표를 날마다 limits줄까지 놓는다. 규칙은 웹 spanLayout.ts의 layoutWeek와 맞춘다.
    /// 이 주에서 한 줄로 이을 수 있는 막대가 먼저 줄을 갖고, 남은 줄을 하루짜리로 채운 뒤에도 비면 잇지 못한 막대를 조각으로 꺼내 보인다
    private init(week: [String], items: [WidgetSummary.CalendarItem], limits: [Int]) {
        let placed: [Placed] = items.compactMap { item in Self.covered(week, item.startsOn, item.endsOn).map { (item, $0) } }
        let bars = placed.filter { $0.item.startsOn < $0.item.endsOn }.sorted { a, b in
            if a.item.isPhone != b.item.isPhone { return b.item.isPhone }
            if a.days.lowerBound != b.days.lowerBound { return a.days.lowerBound < b.days.lowerBound }
            if a.days.count != b.days.count { return a.days.count > b.days.count }
            return a.item.startsOn < b.item.startsOn
        }
        let singles = placed.filter { $0.item.startsOn == $0.item.endsOn }
        let ourSingles = singles.filter { !$0.item.isPhone }

        var whole: [Placed] = [], folded: [Placed] = []
        for bar in bars {
            let fits = bar.days.allSatisfy { day in
                let above = whole.filter { $0.days.contains(day) }
                // 폰 일정의 막대는 그날 우리 일정이 한 줄은 보이게 남긴다.
                let isReserved = bar.item.isPhone && !above.contains { !$0.item.isPhone } && ourSingles.contains { $0.days.contains(day) }
                return above.count + (isReserved ? 1 : 0) < limits[day]
            }
            if fits { whole.append(bar) } else { folded.append(bar) }
        }
        // 우리 막대를 윗줄에 두되, 그러다 끊기는 막대가 생기면 시작하는 순서로 놓는다.
        var stacked = Self.stacked(whole, limits: limits) ?? Self.stacked(whole.sorted { $0.days.lowerBound < $1.days.lowerBound }, limits: limits)
        // 날마다 줄 수가 다르면 막대가 지나는 날마다 자리가 있어도 한 줄로 놓지 못할 때가 있다. 뒤의 막대부터 조각으로 돌린다.
        while stacked == nil, let last = whole.popLast() {
            folded.append(last)
            stacked = Self.stacked(whole, limits: limits)
        }
        slots = stacked ?? []

        for day in week.indices {
            let waiting = (ourSingles + singles.filter(\.item.isPhone)).filter { $0.days.lowerBound == day }.map(\.item)
            let free = (0..<limits[day]).filter { isFree($0, on: day) }
            // items는 중요한 순서라 앞에서부터 남기고, 남긴 것만 시각순으로 놓는다.
            let kept = Self.inDayOrder(waiting.prefix(free.count))
            slots += zip(kept, free).map { item, lane in CalendarSlot(item: item, from: day, length: 1, lane: lane) }
            hidden[day] += waiting.count - kept.count
        }
        for bar in folded {
            var start = bar.days.lowerBound
            while start <= bar.days.upperBound {
                let runs = (0..<limits[start]).map { lane in
                    CalendarSlot(item: bar.item, from: start, length: (start...bar.days.upperBound).prefix { lane < limits[$0] && isFree(lane, on: $0) }.count, lane: lane, isExcerpt: true)
                }
                if let longest = runs.max(by: { $0.length < $1.length }), longest.length > 0 {
                    slots.append(longest)
                    start += longest.length
                } else {
                    hidden[start] += 1
                    start += 1
                }
            }
        }
        for day in week.indices { giveTimes(on: day, limit: limits[day]) }
    }

    /// 그날 남는 줄을 하루짜리 일정의 시각에 윗줄부터 나눠 준다. 보이던 이름표는 빼지 않고 막대의 줄도 옮기지 않는다. 웹 spanLayout.ts의 giveTimes와 맞춘다
    private mutating func giveTimes(on day: Int, limit: Int) {
        let today = slots.indices.filter { slots[$0].days.contains(day) }
        let labels = today.filter { slots[$0].item.startsOn == slots[$0].item.endsOn }.sorted { slots[$0].lane < slots[$1].lane }
        let bars = Set(today.filter { !labels.contains($0) }.map { slots[$0].lane })
        func lanes(timed: Set<Int>) -> [Int]? {
            var next = 0, placed: [Int] = []
            for label in labels {
                let height = timed.contains(label) ? 2 : 1
                while next + height <= limit, (next..<next + height).contains(where: bars.contains) { next += 1 }
                guard next + height <= limit else { return nil }
                placed.append(next)
                next += height
            }
            return placed
        }
        var timed: Set<Int> = []
        for label in labels where slots[label].item.startTime != nil {
            guard let placed = lanes(timed: timed.union([label])) else { continue }
            timed.insert(label)
            for (index, lane) in zip(labels, placed) { slots[index].lane = lane }
        }
        for label in timed { slots[label].hasTime = true }
    }

    /// 기념일과 종일 일정, 이른 시각 순이고 폰 일정은 우리 일정 뒤다. 때가 같으면 받은 순서를 지킨다
    private static func inDayOrder(_ items: some Sequence<WidgetSummary.CalendarItem>) -> [WidgetSummary.CalendarItem] {
        items.enumerated()
            .map { (key: ($1.isPhone ? 1 : 0, $1.startTime ?? "", $0), item: $1) }
            .sorted { $0.key < $1.key }
            .map(\.item)
    }

    private func isFree(_ lane: Int, on day: Int) -> Bool { !slots.contains { $0.lane == lane && $0.days.contains(day) } }

    /// 막대마다 처음부터 끝까지 비어 있는 가장 윗줄을 준다. limits줄을 넘기는 막대가 있으면 nil이다
    private static func stacked(_ bars: [Placed], limits: [Int]) -> [CalendarSlot]? {
        var slots: [CalendarSlot] = []
        for bar in bars {
            let lanes = bar.days.map { limits[$0] }.min() ?? 0
            guard let lane = (0..<lanes).first(where: { lane in !slots.contains { $0.lane == lane && $0.days.overlaps(Range(bar.days)) } }) else { return nil }
            slots.append(CalendarSlot(item: bar.item, from: bar.days.lowerBound, length: bar.days.count, lane: lane))
        }
        return slots
    }

    /// 이 주에서 start부터 end까지가 차지하는 칸
    static func covered(_ week: [String], _ start: String, _ end: String) -> ClosedRange<Int>? {
        let days = week.indices.filter { start <= week[$0] && week[$0] <= end }
        guard let first = days.first, let last = days.last else { return nil }
        return first...last
    }

    /// 한 주에 그릴 꾸미기. 배경이 테이프를 덮지 않게 앞에 두고, 똑같은 것이 겹친 날은 하나만 그린다. 배경은 투명해서 두 번 그리면 진해진다
    static func decoPieces(_ week: [String], _ decos: [WidgetSummary.Deco]) -> [(deco: WidgetSummary.Deco, days: ClosedRange<Int>)] {
        let sorted = decos.filter { $0.kind == "fill" } + decos.filter { $0.kind == "tape" }
        return sorted.enumerated().flatMap { order, deco in
            let above = sorted[(order + 1)...].filter { $0.looksSame(as: deco) }
            var pieces: [ClosedRange<Int>] = []
            for index in covered(week, deco.startsOn, deco.endsOn).map(Array.init) ?? [] {
                if above.contains(where: { $0.startsOn <= week[index] && week[index] <= $0.endsOn }) { continue }
                if let last = pieces.last, last.upperBound == index - 1 {
                    pieces[pieces.count - 1] = last.lowerBound...index
                } else {
                    pieces.append(index...index)
                }
            }
            return pieces.map { (deco, $0) }
        }
    }
}

struct CalendarWidgetView: View {
    let entry: CalendarEntry
    let span: CalendarSpan

    fileprivate var items: [WidgetSummary.CalendarItem] { (entry.content.summary?.calendar?.items ?? []) + entry.phone }

    fileprivate static let weekdayHeight: CGFloat = 15
    fileprivate static let weekdays = ["일", "월", "화", "수", "목", "금", "토"]

    var body: some View {
        if let summary = entry.content.summary {
            calendar(summary)
        } else {
            WidgetNotice(content: entry.content, title: "캘린더")
        }
    }

    private func calendar(_ summary: WidgetSummary) -> some View {
        let weeks = span.weeks(at: entry.date, weekStart: entry.weekStart)
        let today = Day.text(entry.date)
        return VStack(spacing: 0) {
            if span == .month {
                HStack(alignment: .firstTextBaseline) {
                    Text("\(Int(today.dropFirst(5).prefix(2)) ?? 0)월").font(.hand(17)).foregroundStyle(Color.ink)
                    Spacer()
                    Text(today.prefix(4)).font(.hand(12.5)).foregroundStyle(Color.muted)
                }
                .padding(.horizontal, 5)
                .frame(height: 22)
            }
            if entry.style == .labels {
                grid(weeks, today, summary)
            } else if span == .twoWeeks {
                HStack(spacing: 14) {
                    grid(weeks, today, summary).frame(width: 190)
                    day(today, summary).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                }
            } else {
                GeometryReader { proxy in
                    let items = agenda(today, limit: listLimit(height: proxy.size.height, weeks: weeks.count))
                    VStack(spacing: 0) {
                        grid(weeks, today, summary)
                        // 일정이 적은 날에도 달력 칸의 높이가 그대로이게 목록 자리는 비어도 남겨 둔다.
                        VStack(spacing: 0) {
                            Rectangle().fill(Color.line).frame(height: 1).padding(.bottom, 5)
                            if items.isEmpty { nothing(summary) }
                            ForEach(items.indices, id: \.self) { AgendaRow(item: items[$0], today: today, summary: summary) }
                            Spacer(minLength: 0)
                        }
                        .frame(height: listHeight(listLimit(height: proxy.size.height, weeks: weeks.count)))
                    }
                }
            }
        }
        .padding(.horizontal, 12)
        .padding(.top, span == .month ? 13 : 11)
        .padding(.bottom, 12)
    }
}

private extension CalendarWidgetView {
    func grid(_ weeks: [[String]], _ today: String, _ summary: WidgetSummary) -> some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                ForEach(0..<7, id: \.self) { index in
                    let weekday = (index + entry.weekStart) % 7
                    Text(Self.weekdays[weekday])
                        .font(.hand(11))
                        .foregroundStyle(weekday == 0 ? Color.redInk : Color.muted)
                        .frame(maxWidth: .infinity)
                }
            }
            .frame(height: Self.weekdayHeight)
            // 일정이 몇 개든 칸 높이가 같게, 남은 높이를 주 수로 똑같이 나눠 정한다.
            GeometryReader { proxy in
                let size = CGSize(width: proxy.size.width, height: proxy.size.height / CGFloat(weeks.count))
                VStack(spacing: 0) {
                    ForEach(weeks, id: \.first) { week in
                        CalendarWeekRow(week: week, sundayIndex: (7 - entry.weekStart) % 7, today: today, month: span == .month ? String(today.prefix(7)) : nil, style: entry.style, labelScale: entry.labelScale, summary: summary, items: items, size: size)
                    }
                }
            }
        }
    }

    func listHeight(_ count: Int) -> CGFloat { CGFloat(count) * AgendaRow.height + 6 }

    /// 화면이 작은 기기에서도 날짜와 점이 칸에 들어가게 목록을 줄인다
    func listLimit(height: CGFloat, weeks: Int) -> Int {
        let most = span == .month ? 5 : 3
        return (2...most).last { (height - Self.weekdayHeight - listHeight($0)) / CGFloat(weeks) >= CalendarWeekRow.dotsHeight } ?? 2
    }

    /// 오늘 일정을 이른 시각부터 적고, 자리가 남으면 다가오는 일정을 날짜순으로 잇는다. 폰 일정은 오늘 것만 넣는다
    func agenda(_ today: String, limit: Int) -> [WidgetSummary.CalendarItem] {
        let left = items.filter { $0.endsOn >= today && (!$0.isPhone || $0.startsOn <= today) }
        func key(_ item: WidgetSummary.CalendarItem) -> String { "\(max(item.startsOn, today)) \(item.startsOn < today ? "" : item.startTime ?? "")" }
        return Array(left.enumerated().sorted { (key($0.element), $0.offset) < (key($1.element), $1.offset) }.map(\.element).prefix(limit))
    }

    func nothing(_ summary: WidgetSummary) -> some View {
        Text(summary.text("calendar.none", "다가오는 일정이 없어요"))
            .font(.hand(13.5)).foregroundStyle(Color.muted)
            .frame(maxWidth: .infinity, alignment: .leading).frame(height: AgendaRow.height)
    }

    /// 2주 위젯의 오른쪽. 오늘 날짜와 일정을 적는다
    func day(_ today: String, _ summary: WidgetSummary) -> some View {
        let count = items.filter { $0.startsOn <= today && today <= $0.endsOn }.count
        return GeometryReader { proxy in
            let limit = max(1, Int((proxy.size.height - 34 - 15) / AgendaRow.height))
            let items = agenda(today, limit: limit)
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text("\(Int(today.suffix(2)) ?? 0)").font(.hand(26)).foregroundStyle(Color.thread)
                    Text(Day.longLabel(entry.date).split(separator: " ").last ?? "").font(.hand(13)).foregroundStyle(Color.muted)
                }
                .frame(height: 34, alignment: .top)
                if items.isEmpty { nothing(summary) }
                ForEach(items.indices, id: \.self) { AgendaRow(item: items[$0], today: today, summary: summary, isNarrow: true) }
                if count > limit {
                    Text(summary.text("calendar.more", "{count}개 더", ["count": "\(count - limit)"])).font(.hand(12)).foregroundStyle(Color.muted).padding(.leading, 13)
                }
            }
        }
    }
}

/// 목록의 한 줄
private struct AgendaRow: View {
    static let height: CGFloat = 19

    let item: WidgetSummary.CalendarItem
    let today: String
    let summary: WidgetSummary
    var isNarrow = false

    private func short(_ day: String) -> String { day.split(separator: "-").dropFirst().map { "\(Int($0) ?? 0)" }.joined(separator: "/") }

    private var when: String {
        if item.startsOn > today { return item.endsOn > item.startsOn && !isNarrow ? "\(short(item.startsOn)) ~ \(short(item.endsOn))" : short(item.startsOn) }
        let time = item.startsOn == today ? item.startTime : nil
        if isNarrow { return time ?? "" }
        let label = summary.text("calendar.today", "오늘")
        return time.map { "\(label) \($0)" } ?? label
    }

    var body: some View {
        HStack(spacing: 7) {
            OwnerDot(item: item, summary: summary)
            Text(item.title).font(.hand(14)).foregroundStyle(Color.ink).lineLimit(1).privacySensitive(item.isPhone)
            Spacer(minLength: 4)
            Text(when).font(.hand(12)).foregroundStyle(Color.muted).lineLimit(1).layoutPriority(1)
        }
        .padding(.horizontal, isNarrow ? 0 : 4)
        .frame(height: Self.height)
    }
}

/// 누구 일정인지 색으로 알리는 점. 함께하는 일정은 두 사람 색을 반씩 칠한다
private struct OwnerDot: View {
    let item: WidgetSummary.CalendarItem
    let summary: WidgetSummary

    var body: some View {
        let mine = Color(hex: summary.me?.color ?? ""), partner = Color(hex: summary.partner?.color ?? "")
        let (left, right): (Color, Color) = switch item.owner {
        case "both": (mine, partner)
        case "me": (mine, mine)
        case "partner": (partner, partner)
        case PhoneItems.owner: (Color(hex: item.color ?? ""), Color(hex: item.color ?? ""))
        default: (.thread, .thread)
        }
        HStack(spacing: 0) {
            Rectangle().fill(left)
            Rectangle().fill(right)
        }
        .frame(width: 5.5, height: 5.5)
        .clipShape(Circle())
    }
}

private struct CalendarWeekRow: View {
    let week: [String]
    let sundayIndex: Int
    let today: String
    /// 한 달 위젯이 보여 주는 달(YYYY-MM). 이 달이 아닌 날은 흐리게 그린다
    let month: String?
    let style: CalendarStyle
    let labelScale: CGFloat
    let summary: WidgetSummary
    let items: [WidgetSummary.CalendarItem]
    let size: CGSize

    /// 점으로 그릴 때 날짜와 점이 차지하는 높이
    static let dotsHeight: CGFloat = 28
    private static let dateHeight: CGFloat = 21
    /// 오늘을 알리는 동그라미의 아래 끝. 이름표는 여기부터 쌓는다
    private static let labelsTop: CGFloat = 19.5
    private static let laneGap: CGFloat = 1
    /// 이름표 아래에 +n을 적는 높이
    private static let moreHeight: CGFloat = 6.5

    /// 글자 크기 10.5에서 받침과 획이 실제로 차지하는 높이다. 줄여서 일정을 한 줄이라도 더 넣는다
    private var labelHeight: CGFloat { 10 * labelScale }
    private var laneHeight: CGFloat { labelHeight + Self.laneGap }
    private var cell: CGFloat { size.width / 7 }

    private func lanes(above bottom: CGFloat) -> Int { max(1, Int((size.height - Self.labelsTop - bottom + Self.laneGap) / laneHeight)) }

    /// 이름표를 다 쌓고 남은 높이의 가운데에 +n을 둔다. 칸 끝에 붙이면 다음 주의 날짜에 딸린 것처럼 보인다
    private var moreTop: CGFloat {
        let labelsBottom = Self.labelsTop + CGFloat(lanes(above: Self.moreHeight)) * laneHeight - Self.laneGap
        let lowest = size.height - Self.moreHeight
        return min(lowest, (labelsBottom + lowest) / 2)
    }

    private func isOutside(_ day: String) -> Bool { month.map { !day.hasPrefix($0) } ?? false }

    var body: some View {
        let isDots = style == .dots
        // 점으로 그릴 때는 여러 날 일정 한 줄만 날짜 뒤의 띠로 잇고, 나머지는 점으로 찍는다.
        let layout = isDots
            ? CalendarWeekLayout(week: week, items: items.filter { !$0.isPhone && $0.startsOn < $0.endsOn }, lanes: 1, crowded: 1)
            : CalendarWeekLayout(week: week, items: items, lanes: lanes(above: 0), crowded: lanes(above: Self.moreHeight))
        let top = isDots ? max(0, (size.height - Self.dotsHeight) / 2) : 0
        let pieces = CalendarWeekLayout.decoPieces(week, summary.calendar?.decos ?? [])
        ZStack(alignment: .topLeading) {
            decos(pieces.filter { $0.deco.kind != "tape" }, top)
            if isDots {
                ForEach(layout.bands.indices, id: \.self) { index in band(layout.bands[index]).offset(y: top) }
            } else {
                Rectangle().fill(Color.line).frame(width: size.width, height: 1)
            }
            // 웹 달력처럼 테이프가 칸 경계선에 끊기지 않게 그 위에 붙인다. 여러 날 일정의 띠는 불투명해서 밑에 두면 테이프가 가려진다.
            decos(pieces.filter { $0.deco.kind == "tape" }, top)
            ForEach(0..<7, id: \.self) { index in
                date(week[index], isSunday: index == sundayIndex)
                    .frame(width: cell, height: Self.dateHeight)
                    .overlay(alignment: .bottom) { if isDots { dots(week[index], index, layout).offset(y: 7) } }
                    .opacity(isOutside(week[index]) ? 0.4 : 1)
                    .offset(x: cell * CGFloat(index), y: top)
            }
            ForEach(isDots ? 0..<0 : layout.slots.indices, id: \.self) { index in
                let slot = layout.slots[index]
                label(slot)
                    .frame(width: cell * CGFloat(slot.length) - 3, height: labelHeight + (slot.hasTime ? laneHeight : 0))
                    .opacity(slot.days.allSatisfy { isOutside(week[$0]) } ? 0.4 : 1)
                    .offset(x: cell * CGFloat(slot.from) + 1.5, y: Self.labelsTop + CGFloat(slot.lane) * laneHeight)
            }
            ForEach(isDots ? [] : week.indices.filter { layout.hidden[$0] > 0 }, id: \.self) { index in
                Text("+\(layout.hidden[index])")
                    .font(.hand(9))
                    .foregroundStyle(Color.ink.opacity(0.75))
                    .modifier(Halo(isOn: true))
                    .fixedSize()
                    .frame(width: cell, height: Self.moreHeight)
                    .opacity(isOutside(week[index]) ? 0.4 : 1)
                    .offset(x: cell * CGFloat(index), y: moreTop)
                    .accessibilityHidden(true)
            }
            HStack(spacing: 0) {
                ForEach(week, id: \.self) { day in
                    Link(destination: appLink("\(summary.link("calendar", "/calendar"))?day=\(day)")) { Color.clear.contentShape(Rectangle()) }
                        .accessibilityLabel(spoken(day))
                }
            }
        }
        .frame(width: size.width, height: size.height, alignment: .topLeading)
        .clipped()
    }

    /// 테이프는 날짜 숫자 위쪽인 칸 맨 위에 붙이고, 배경은 칸 전체에 깐다
    private func decos(_ pieces: [(deco: WidgetSummary.Deco, days: ClosedRange<Int>)], _ top: CGFloat) -> some View {
        ForEach(pieces.indices, id: \.self) { index in
            let (deco, days) = pieces[index]
            let isTape = deco.kind == "tape"
            DecoFill(deco: deco)
                .frame(width: cell * CGFloat(days.count) - (isTape ? 2 : 0), height: isTape ? DecoFill.tapeHeight : size.height)
                .offset(x: cell * CGFloat(days.lowerBound) + (isTape ? 1 : 0), y: isTape ? top : 0)
        }
    }

    private func dots(_ day: String, _ index: Int, _ layout: CalendarWeekLayout) -> some View {
        let isBanded = layout.bands.first { $0.days.contains(index) }
        let left = items.filter { item in
            guard item.startsOn <= day, day <= item.endsOn else { return false }
            return isBanded.map { $0.item.title != item.title || $0.item.startsOn != item.startsOn || $0.item.owner != item.owner } ?? true
        }
        return HStack(spacing: 2.5) {
            ForEach(left.prefix(3).indices, id: \.self) { OwnerDot(item: left[$0], summary: summary) }
        }
        .frame(height: 5.5)
    }

    /// 여러 날 일정을 날짜 뒤에 잇는 띠. 이 주에서 시작하거나 끝나는 쪽만 둥글게 닫는다
    private func band(_ slot: CalendarSlot) -> some View {
        let starts = slot.item.startsOn >= week[slot.from], ends = slot.item.endsOn <= week[slot.from + slot.length - 1]
        let inset = max(0, cell / 2 - 12)
        let mine = summary.me?.color ?? "", partner = summary.partner?.color ?? ""
        let colors: [Color] = slot.item.owner == "both" ? [.onCard(mine, 0.24), .onCard(partner, 0.24)] : [.onCard(slot.item.owner == "me" ? mine : partner, 0.2)]
        return UnevenRoundedRectangle(
            topLeadingRadius: starts ? 10.5 : 0, bottomLeadingRadius: starts ? 10.5 : 0, bottomTrailingRadius: ends ? 10.5 : 0, topTrailingRadius: ends ? 10.5 : 0)
            .fill(LinearGradient(colors: colors, startPoint: .leading, endPoint: .trailing))
            .frame(width: cell * CGFloat(slot.length) - (starts ? inset : 0) - (ends ? inset : 0), height: 21)
            .opacity(slot.days.allSatisfy { isOutside(week[$0]) } ? 0.4 : 1)
            .offset(x: cell * CGFloat(slot.from) + (starts ? inset : 0))
    }

    private func date(_ day: String, isSunday: Bool) -> some View {
        let isToday = day == today
        let isRed = isSunday || (summary.calendar?.holidays.contains(day) ?? false)
        let number = Int(day.suffix(2)) ?? 0
        // 1주와 2주 위젯에는 달 이름이 없어서 1일에 몇 월인지 적는다.
        let text = month == nil && number == 1 ? "\(Int(day.dropFirst(5).prefix(2)) ?? 0)/1" : "\(number)"
        return Text(text)
            .font(.hand(13.5))
            .foregroundStyle(isToday ? Color.card : isRed ? Color.redInk : Color.ink)
            .modifier(Halo(isOn: !isToday))
            .frame(width: 26, height: 18)
            .background { if isToday { Circle().fill(Color.thread).frame(width: 18, height: 18) } }
            .frame(maxWidth: .infinity)
            .accessibilityHidden(true)
    }

    /// 이모지는 손글씨보다 키가 커서 이름표 밖으로 잘린다. 이모지만 작게 그린다
    private func title(_ text: String) -> AttributedString {
        let size = 10.5 * labelScale
        return text.reduce(into: AttributedString()) { result, character in
            var piece = AttributedString(String(character))
            piece.font = character.isPicture ? .system(size: size * 0.72) : .hand(size)
            result += piece
        }
    }

    private func time(_ text: String) -> some View {
        Text(text).font(.hand(9.7 * labelScale)).foregroundStyle(Color.timeInk).lineLimit(1)
    }

    private func label(_ slot: CalendarSlot) -> some View {
        let item = slot.item
        // 여러 날 일정은 가로로 길어서 시작하는 날에만 이름 뒤에 시각을 잇는다.
        let barTime = item.startsOn < item.endsOn && item.startsOn == week[slot.from] ? item.clockLabel : nil
        let mine = summary.me?.color ?? "", partner = summary.partner?.color ?? ""
        let shape = RoundedRectangle(cornerRadius: 3.5, style: .continuous)
        let (ink, fill): (Color, LinearGradient) = switch item.owner {
        case "both": (.ink, LinearGradient(colors: [.onCard(mine, 0.36), .onCard(partner, 0.36)], startPoint: .leading, endPoint: .trailing))
        case "me": (.inked(mine), .flat(.onCard(mine, 0.16)))
        case "partner": (.inked(partner), .flat(.onCard(partner, 0.16)))
        case PhoneItems.owner: (.inked(item.color ?? ""), .flat(.onCard(item.color ?? "", 0.16)))
        default: (.redInk, .flat(.onCard("", 0.14)))
        }
        return VStack(alignment: .leading, spacing: Self.laneGap) {
            HStack(spacing: 3) {
                Text(title(item.title)).foregroundStyle(ink).lineLimit(1)
                if let barTime { time(barTime) }
            }
            .fixedSize()
            .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
            .frame(height: labelHeight)
            if slot.hasTime, let clock = item.clockLabel {
                // 좁은 칸에서 시각의 끝자리가 잘리지 않게 글자를 줄인다.
                time(clock).minimumScaleFactor(0.7).frame(height: labelHeight)
            }
        }
            .padding(.leading, 2.5)
            // 최솟값이 없으면 긴 제목만큼 넓어져 옆 칸으로 넘치고, 글꼴의 줄 높이만큼 높아져 아랫줄과 겹친다.
            .frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity, alignment: .leading)
            .privacySensitive(item.isPhone)
            .background(shape.fill(fill))
            .clipShape(shape)
            .accessibilityHidden(true)
    }

    private func spoken(_ day: String) -> String {
        let titles = items.filter { $0.startsOn <= day && day <= $0.endsOn }.map { [$0.startsOn == day ? $0.clockLabel : nil, $0.title].compactMap { $0 }.joined(separator: " ") }
        return ([Day.label(day)] + titles).joined(separator: ", ")
    }
}

/// 테이프와 배경 위에서도 날짜 숫자가 읽히게 글자 둘레에 카드색을 두른다
private struct Halo: ViewModifier {
    let isOn: Bool

    func body(content: Content) -> some View {
        let color = isOn ? Color.card : .clear
        content.shadow(color: color, radius: 1).shadow(color: color, radius: 1)
    }
}

/// 달력 꾸미기 한 조각. 웹이 넘긴 무늬 틀에 색을 입혀 이어 붙인다
private struct DecoFill: View {
    /// 웹 decoMasks.ts의 테이프 그림 높이와 같다
    static let tapeHeight: CGFloat = 6

    let deco: WidgetSummary.Deco

    var body: some View {
        // deco-tape-…는 테이프를 숫자 뒤에 높이 9pt로 깔던 앱에 맞춘 틀이라, 지금 테이프는 deco-tape2-…를 찾는다.
        let masks = WidgetAssets.decoMasks(kind: deco.kind == "tape" ? "tape2" : deco.kind, pattern: deco.pattern)
        let color = Color(hex: deco.color)
        ZStack {
            if masks.isEmpty {
                // 앱을 열어 새 무늬를 받기 전이다.
                color.opacity(deco.kind == "tape" ? 0.35 : Double(deco.opacity) / 100)
            }
            ForEach(masks.indices, id: \.self) { index in
                Image(uiImage: masks[index].image)
                    .resizable(resizingMode: .tile)
                    .renderingMode(.template)
                    .foregroundStyle(color)
                    .opacity(min(1, Double(deco.opacity) * masks[index].scale / 100))
            }
        }
        .accessibilityHidden(true)
    }
}

private extension Character {
    /// 그림으로 그려지는 이모지인지. 숫자나 ©처럼 글자로도 쓰는 것은 그림으로 바꾸는 표시(FE0F)가 붙었을 때만이다
    var isPicture: Bool {
        unicodeScalars.contains { $0.properties.isEmojiPresentation || $0.value == 0xFE0F }
    }
}

private extension LinearGradient {
    static func flat(_ color: Color) -> LinearGradient {
        LinearGradient(colors: [color], startPoint: .leading, endPoint: .trailing)
    }
}
