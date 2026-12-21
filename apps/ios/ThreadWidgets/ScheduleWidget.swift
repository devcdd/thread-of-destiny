import SwiftUI
import WidgetKit

/// 가장 가까운 함께하는 일정이나 기념일과 남은 날. 누르면 서버가 준 주소(links의 schedule)로 그날의 캘린더를 연다.
struct ScheduleWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ScheduleWidget", provider: SummaryProvider()) { entry in
            ScheduleWidgetView(entry: entry).widgetCard(opens: entry.content.link("schedule", "/calendar"))
        }
        .configurationDisplayName("다가오는 일정")
        .description("가장 가까운 함께하는 일정이나 기념일까지 남은 날을 보여 줘요.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

struct ScheduleWidgetView: View {
    let entry: SummaryEntry

    var body: some View {
        if let summary = entry.content.summary {
            if let schedule = summary.schedule {
                found(schedule, summary)
            } else {
                empty(summary)
            }
        } else {
            WidgetNotice(content: entry.content, title: "다가오는 일정")
        }
    }

    private func empty(_ summary: WidgetSummary) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            WidgetLabel(text: summary.text("schedule.title", "다가오는 일정"), symbol: "calendar")
            Spacer(minLength: 0)
            Text(summary.text("schedule.none", "다가오는 일정이 없어요")).font(.hand(16)).foregroundStyle(Color.ink)
            Text(summary.text("schedule.hint", "캘린더에서 일정을 남겨 보세요")).font(.hand(12.5)).foregroundStyle(Color.muted).padding(.top, 2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(WidgetInsets.content)
    }

    private func found(_ schedule: WidgetSummary.Schedule, _ summary: WidgetSummary) -> some View {
        // 이미 시작한 일정은 오늘 일정으로 친다.
        let left = Day.daysLeft(until: schedule.startsOn, at: entry.date)
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                WidgetLabel(text: summary.text("schedule.title", "다가오는 일정"), symbol: "calendar")
                Spacer(minLength: 4)
                owners(schedule.owner, summary).padding(.top, -3)
            }
            Text(left == 0 ? summary.text("schedule.today", "오늘") : summary.text("schedule.dday", "D-{days}", ["days": "\(left)"]))
                .font(.hand(left == 0 ? 44 : 50))
                .foregroundStyle(Color.thread)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
                .padding(.top, 4)
            Spacer(minLength: 0)
            Text(ownerLabel(schedule.owner, summary)).font(.hand(12)).foregroundStyle(Color.muted)
            Text(schedule.title).font(.hand(20)).foregroundStyle(Color.ink).lineLimit(1)
            Text(dateLabel(schedule)).font(.hand(13)).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        // 얼굴 표시는 이름표보다 커서 오른쪽을 조금 더 붙인다.
        .padding(WidgetInsets.content)
        .padding(.trailing, -2)
    }

    @ViewBuilder
    private func owners(_ owner: String, _ summary: WidgetSummary) -> some View {
        let mine = Color(hex: summary.me?.color ?? ""), partner = Color(hex: summary.partner?.color ?? "")
        switch owner {
        case "both":
            HStack(spacing: -8) {
                PersonFace(who: "mine", color: mine)
                PersonFace(who: "partner", color: partner)
            }
        case "me": PersonFace(who: "mine", color: mine)
        case "partner": PersonFace(who: "partner", color: partner)
        default:
            Image(systemName: "heart.fill")
                .font(.system(size: 12))
                .foregroundStyle(.white)
                .frame(width: 26, height: 26)
                .background(Circle().fill(Color.thread))
        }
    }

    private func ownerLabel(_ owner: String, _ summary: WidgetSummary) -> String {
        switch owner {
        case "both": summary.text("schedule.owner.both", "함께하는 일정")
        case "me": summary.text("schedule.owner.me", "{me} 일정", ["me": summary.me?.nickname ?? "내"])
        case "partner": summary.text("schedule.owner.partner", "{partner} 일정", ["partner": summary.partner?.nickname ?? "상대"])
        default: summary.text("schedule.owner.anniversary", "기념일")
        }
    }

    private func dateLabel(_ schedule: WidgetSummary.Schedule) -> String {
        var label = Day.label(schedule.startsOn)
        if let time = schedule.startTime {
            label += " \(time)"
        } else if schedule.endsOn != schedule.startsOn, let end = Day.date(schedule.endsOn) {
            let parts = Day.calendar.dateComponents([.month, .day], from: end)
            let sameMonth = schedule.startsOn.prefix(7) == schedule.endsOn.prefix(7)
            label += sameMonth ? " ~ \(parts.day ?? 0)일" : " ~ \(parts.month ?? 0)월 \(parts.day ?? 0)일"
        }
        return label
    }
}
