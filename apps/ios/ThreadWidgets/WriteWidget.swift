import SwiftUI
import WidgetKit

/// 오늘 끄적끄적을 누가 썼는지 보여 주고, 누르면 오늘 글쓰기 화면을 연다. 위젯 안에서는 글자를 칠 수 없다.
struct WriteWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "WriteWidget", provider: SummaryProvider()) { entry in
            // 내가 아직 안 썼으면 내 칸을, 썼으면 상대 칸을 연다.
            WriteWidgetView(entry: entry)
                .widgetCard(opens: entry.content.summary?.diary.mine == true ? "/?side=partner" : "/?side=mine")
        }
        .configurationDisplayName("오늘의 끄적끄적")
        .description("오늘 누가 썼는지 보고 바로 쓰러 가요.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

struct WriteWidgetView: View {
    let entry: SummaryEntry

    var body: some View {
        if let summary = entry.content.summary, let me = summary.me, let partner = summary.partner {
            let diary = summary.diary
            VStack(alignment: .leading, spacing: 0) {
                WidgetLabel(text: "오늘의 끄적끄적", symbol: "pencil")
                Text(Day.longLabel(entry.date)).font(.hand(18)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.8).padding(.top, 4)
                // 내 글은 왼쪽, 상대 글은 오른쪽이다.
                ThreadLine(left: Color(hex: me.color), right: Color(hex: partner.color), leftFilled: diary.mine, rightFilled: diary.partner)
                    .frame(height: 34)
                    .padding(.horizontal, -4)
                if diary.mine {
                    written(diary, partner)
                } else {
                    unwritten(diary, partner)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .padding(EdgeInsets(top: 14, leading: 15, bottom: 12, trailing: 15))
        } else {
            WidgetNotice(content: entry.content, title: "오늘의 끄적끄적")
        }
    }

    @ViewBuilder
    private func unwritten(_ diary: WidgetSummary.Diary, _ partner: WidgetSummary.Person) -> some View {
        if diary.partner {
            (Text(partner.nickname).foregroundColor(Color(hex: partner.color)) + Text(josa(partner.nickname, "이", "가").dropFirst(partner.nickname.count) + " 먼저 썼어요"))
                .font(.hand(14))
                .foregroundStyle(Color.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        } else {
            Text("오늘 하루를 남겨 보세요").font(.hand(14)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.8)
        }
        Spacer(minLength: 4)
        HStack(spacing: 5) {
            Image(systemName: "pencil").font(.system(size: 11, weight: .bold))
            Text("쓰러 가기").font(.hand(14))
        }
        .foregroundStyle(Color.card)
        .frame(maxWidth: .infinity)
        .frame(height: 30)
        .background(Capsule().fill(Color.ink))
    }

    @ViewBuilder
    private func written(_ diary: WidgetSummary.Diary, _ partner: WidgetSummary.Person) -> some View {
        if diary.partner {
            Text(diary.partnerBody)
                .font(.hand(13.5))
                .foregroundStyle(Color.ink)
                .lineLimit(2)
                .padding(.leading, 8)
                .overlay(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 1.25).fill(Color(hex: partner.color)).frame(width: 2.5)
                }
            Spacer(minLength: 4)
            Text(diary.comments > 0 ? "둘 다 썼어요 · 댓글 \(diary.comments)" : "둘 다 썼어요").font(.hand(12.5)).foregroundStyle(Color.muted)
        } else {
            Text("\(partner.nickname)의 글을 기다려요").font(.hand(14)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 4)
            Text("내 글은 남겼어요").font(.hand(12.5)).foregroundStyle(Color.muted)
        }
    }
}
