import AppIntents
import SwiftUI
import WidgetKit

/// 위젯 편집 화면의 캐릭터 고르기에 나오는 한 줄. 이름은 캐릭터 이름이고, 아직 짓지 않았으면 닉네임이다.
struct PetChoice: AppEntity {
    /// mine은 상대가 돌보는 내 캐릭터, partner는 내가 돌보는 상대 캐릭터다
    let id: String
    let name: String

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "캐릭터"
    static let defaultQuery = PetChoiceQuery()

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct PetChoiceQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [PetChoice] {
        try await suggestedEntities().filter { identifiers.contains($0.id) }
    }

    /// 내가 돌보는 상대 캐릭터를 먼저 둔다
    func suggestedEntities() async throws -> [PetChoice] {
        let pets = await WidgetAPI.content().summary?.pets ?? [:]
        return [
            PetChoice(id: "partner", name: pets["partner"]?.name ?? "상대 캐릭터"),
            PetChoice(id: "mine", name: pets["mine"]?.name ?? "내 캐릭터"),
        ]
    }

    func defaultResult() async -> PetChoice? {
        try? await suggestedEntities().first
    }
}

struct PetWidgetIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "연인 키우기"
    static let description = IntentDescription("작은 위젯에 보여 줄 캐릭터를 골라요.")

    @Parameter(title: "캐릭터")
    var character: PetChoice?
}

struct PetEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
    /// 작은 위젯에 보여 줄 캐릭터(mine, partner)
    let choice: String
    /// 방금 새로 고침을 눌러서 버튼에 체크 표시를 보여 주는 동안
    var refreshed = false
}

struct PetProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PetEntry {
        PetEntry(date: Date(), content: .ready(.sample), choice: "partner")
    }

    func snapshot(for configuration: PetWidgetIntent, in context: Context) async -> PetEntry {
        PetEntry(date: Date(), content: await SummaryProvider.previewable(context.isPreview), choice: configuration.character?.id ?? "partner")
    }

    func timeline(for configuration: PetWidgetIntent, in context: Context) async -> Timeline<PetEntry> {
        let choice = configuration.character?.id ?? "partner"
        let content = await WidgetAPI.content()
        let now = Date()
        let done = WidgetRefresh.doneUntil(at: now)
        var entries = [PetEntry(date: now, content: content, choice: choice, refreshed: done != nil)]
        if let done { entries.append(PetEntry(date: done, content: content, choice: choice)) }
        return Timeline(entries: entries, policy: .after(now.addingTimeInterval(SummaryProvider.refreshSeconds(content))))
    }
}

/// 캐릭터의 배부름, 기운, 기분. 작은 위젯은 고른 캐릭터 하나, 가로 위젯은 둘 다 보여 준다. 오른쪽 위 버튼으로 바로 새로 받는다.
struct PetWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "PetWidget", intent: PetWidgetIntent.self, provider: PetProvider()) { entry in
            PetWidgetView(entry: entry).widgetCard(opens: PetWidgetView.path(entry.choice, entry.content))
        }
        .configurationDisplayName("연인 키우기")
        .description("캐릭터의 배부름, 기운, 기분을 보여 줘요.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct PetWidgetView: View {
    @Family private var family
    let entry: PetEntry

    static func path(_ who: String, _ content: WidgetContent) -> String {
        who == "mine" ? content.link("pet.mine", "/gifts/pet?view=mine") : content.link("pet.partner", "/gifts/pet")
    }

    var body: some View {
        if let summary = entry.content.summary, let pets = summary.pets {
            Group {
                if family == .systemMedium {
                    HStack(spacing: 14) {
                        // 앱처럼 내 것을 왼쪽에, 상대 것을 오른쪽에 둔다.
                        ForEach(["mine", "partner"], id: \.self) { who in
                            if who == "partner" { Rectangle().fill(Color.line).frame(width: 1).padding(.vertical, 6) }
                            Link(destination: appLink(Self.path(who, entry.content))) {
                                PetHalf(who: who, pet: pets[who], caption: caption(who, summary), summary: summary)
                            }
                        }
                    }
                    .padding(EdgeInsets(top: 11, leading: 16, bottom: 12, trailing: 16))
                } else {
                    PetHalf(who: entry.choice, pet: pets[entry.choice], caption: caption(entry.choice, summary), summary: summary)
                        .padding(EdgeInsets(top: 11, leading: 14, bottom: 12, trailing: 14))
                }
            }
            .overlay(alignment: .topTrailing) { RefreshButton(done: entry.refreshed, floats: false) }
        } else {
            WidgetNotice(content: entry.content, title: "연인 키우기")
        }
    }

    private func caption(_ who: String, _ summary: WidgetSummary) -> String {
        who == "mine"
            ? summary.text("pet.caption.mine", "{partner:이/가} 돌봐요", ["partner": summary.partner?.nickname ?? "상대"])
            : summary.text("pet.caption.partner", "내가 돌봐요")
    }
}

private struct PetHalf: View {
    let who: String
    let pet: WidgetSummary.Pet?
    let caption: String
    let summary: WidgetSummary

    // 화면 PetPage의 GAUGES와 같은 순서와 색이다. key는 서버가 문구를 바꿀 때 쓰는 이름이다(pet.gauge.<key>, pet.gauge.<key>.low).
    private static let gauges: [(key: String, label: String, low: String, color: UInt32, variant: String, value: KeyPath<WidgetSummary.Stats, Int>)] = [
        ("fullness", "배부름", "배고픔", 0xf5a55a, "hungry", \.fullness),
        ("energy", "기운", "수면부족", 0x8fb4e3, "sleepy", \.energy),
        ("happiness", "기분", "삐짐", 0xf3a6b8, "sulky", \.happiness),
    ]
    private static let lowAt = 10

    var body: some View {
        if let pet, pet.ready {
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 8) {
                    character(pet.stats).frame(width: 64, height: 77).darkBackdrop(RoundedRectangle(cornerRadius: 16, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        HStack(alignment: .firstTextBaseline, spacing: 5) {
                            Text(pet.name).font(.hand(19)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.7)
                            Text("Lv.\(pet.level)").font(.hand(13)).foregroundStyle(Color.muted).lineLimit(1).fixedSize()
                        }
                        Text(caption).font(.hand(12)).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    Spacer(minLength: 0)
                }
                .frame(height: 78)
                VStack(spacing: 0) {
                    ForEach(Self.gauges, id: \.key) { gauge in
                        row(summary.text("pet.gauge.\(gauge.key)", gauge.label), summary.text("pet.gauge.\(gauge.key).low", gauge.low),
                            Color(uiColor: UIColor(hex: gauge.color)), pet.stats[keyPath: gauge.value])
                    }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            VStack(alignment: .leading, spacing: 6) {
                WidgetLabel(text: summary.text("pet.title", "연인 키우기"))
                Spacer(minLength: 0)
                Text(summary.text("pet.none", "아직 캐릭터가 없어요")).font(.hand(15)).foregroundStyle(Color.ink)
                // 내 캐릭터는 상대만 만들 수 있다.
                Text(who == "mine"
                    ? summary.text("pet.create.mine", "{partner:이/가} 고르면 여기에 나와요", ["partner": summary.partner?.nickname ?? "상대"])
                    : summary.text("pet.create", "앱에서 캐릭터를 만들어 주세요"))
                    .font(.hand(12)).foregroundStyle(Color.muted)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }

    /// 화면의 moodFaceOf처럼 셋 다 0이면 엎어진 그림, 10 이하로 떨어진 게이지가 있으면 그 표정을 고른다
    private func variant(_ stats: WidgetSummary.Stats) -> String {
        if stats.fullness <= 0, stats.energy <= 0, stats.happiness <= 0 { return "collapsed" }
        return Self.gauges.first { stats[keyPath: $0.value] <= Self.lowAt }?.variant ?? "normal"
    }

    @ViewBuilder
    private func character(_ stats: WidgetSummary.Stats) -> some View {
        if let image = WidgetAssets.image("\(who)-full-\(variant(stats))") ?? WidgetAssets.image("\(who)-full-normal") {
            Image(uiImage: image).resizable().keepsColor().scaledToFit()
        } else {
            Image(systemName: "figure.stand").font(.system(size: 36)).foregroundStyle(Color.faintLine)
        }
    }

    private func row(_ label: String, _ low: String, _ color: Color, _ value: Int) -> some View {
        HStack(spacing: 6) {
            HStack(spacing: 4) {
                Circle().fill(color).frame(width: 7, height: 7)
                Text(label).font(.hand(13)).foregroundStyle(Color.ink).lineLimit(1).fixedSize()
            }
            .frame(width: 46, alignment: .leading)
            GaugeBar(value: Double(value) / 100, color: color, height: 8)
            if value <= Self.lowAt {
                Text(low)
                    .font(.hand(11))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .fixedSize()
                    .padding(.horizontal, 6)
                    .frame(height: 16)
                    .background(Capsule().fill(Color.thread))
            } else {
                Text("\(value)").font(.hand(12.5)).foregroundStyle(Color.muted).frame(width: 20, alignment: .trailing)
            }
        }
        .frame(height: 20)
    }
}
