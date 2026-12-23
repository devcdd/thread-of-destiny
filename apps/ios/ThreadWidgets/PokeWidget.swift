import AppIntents
import SwiftUI
import WidgetKit

/// 위젯에서 누른 찌르기를 기기에 적어 둔다. 서버의 누적 횟수는 모아 보낸 뒤에야 오르고 요약도 늦게 와서,
/// 누르자마자 숫자가 오르게 하려고 따로 센다.
enum PokeTaps {
    /// 이 시간 안에 다시 누르면 같은 연타로 친다
    static let burstSeconds: TimeInterval = 3
    /// 누른 뒤 찔린 그림을 보여 주는 시간
    static let hitSeconds: TimeInterval = 1.2
    /// 보내지 못했다고 알려 주는 시간
    static let failSeconds: TimeInterval = 4

    private static var defaults: UserDefaults { UserDefaults(suiteName: WidgetShared.appGroup) ?? .standard }

    static var lastAt: Date? { defaults.object(forKey: "poke.lastAt") as? Date }
    static var failedAt: Date? { defaults.object(forKey: "poke.failedAt") as? Date }
    static var burst: Int { defaults.integer(forKey: "poke.burst") }
    private static var total: Int { defaults.integer(forKey: "poke.total") }

    static func add(at now: Date) {
        let continues = lastAt.map { now.timeIntervalSince($0) < burstSeconds } ?? false
        defaults.set(continues ? burst + 1 : 1, forKey: "poke.burst")
        defaults.set(total + 1, forKey: "poke.total")
        defaults.set(now, forKey: "poke.lastAt")
        defaults.removeObject(forKey: "poke.failedAt")
    }

    /// 서버가 받지 못한 한 번을 도로 뺀다
    static func takeBack(at now: Date) {
        defaults.set(max(burst - 1, 0), forKey: "poke.burst")
        defaults.set(max(total - 1, 0), forKey: "poke.total")
        defaults.set(now, forKey: "poke.failedAt")
    }

    /// 서버가 센 횟수와 기기가 센 횟수 가운데 큰 쪽. 서버가 따라오면 서버 값에 맞춘다
    static func total(server: Int) -> Int {
        if server >= total { defaults.set(server, forKey: "poke.total") }
        return max(server, total)
    }
}

struct PokeIntent: AppIntent {
    static let title: LocalizedStringResource = "콕 찌르기"
    static let description = IntentDescription("상대를 한 번 콕 찔러요.")

    func perform() async throws -> some IntentResult {
        PokeTaps.add(at: Date())
        if await !WidgetAPI.poke() { PokeTaps.takeBack(at: Date()) }
        return .result()
    }
}

struct PokeEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
    /// 방금 눌러서 찔린 그림을 보여 주는 동안의 연타 횟수. 평소에는 0이다
    let hits: Int
    let total: Int
    /// 방금 누른 것이 서버에 닿지 못해서 알려 주는 동안
    var failed = false
}

struct PokeProvider: TimelineProvider {
    func placeholder(in context: Context) -> PokeEntry {
        PokeEntry(date: Date(), content: .ready(.sample), hits: 0, total: 12)
    }

    func getSnapshot(in context: Context, completion: @escaping @Sendable (PokeEntry) -> Void) {
        let isPreview = context.isPreview
        Task {
            let content = await SummaryProvider.previewable(isPreview)
            completion(PokeEntry(date: Date(), content: content, hits: 0, total: content.summary?.pokeTotal ?? 0))
        }
    }

    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<PokeEntry>) -> Void) {
        Task {
            let now = Date()
            let content = await WidgetAPI.content()
            let total = PokeTaps.total(server: content.summary?.pokeTotal ?? 0)
            var entries: [PokeEntry] = []
            if let failedAt = PokeTaps.failedAt, now.timeIntervalSince(failedAt) < PokeTaps.failSeconds {
                entries.append(PokeEntry(date: now, content: content, hits: 0, total: total, failed: true))
                entries.append(PokeEntry(date: failedAt.addingTimeInterval(PokeTaps.failSeconds), content: content, hits: 0, total: total))
            // 누른 직후에는 찔린 그림을 잠깐 보여 주고 평소 그림으로 돌아간다.
            } else if let lastAt = PokeTaps.lastAt, now.timeIntervalSince(lastAt) < PokeTaps.hitSeconds {
                entries.append(PokeEntry(date: now, content: content, hits: PokeTaps.burst, total: total))
                entries.append(PokeEntry(date: lastAt.addingTimeInterval(PokeTaps.hitSeconds), content: content, hits: 0, total: total))
            } else {
                entries.append(PokeEntry(date: now, content: content, hits: 0, total: total))
            }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(30 * 60))))
        }
    }
}

/// 누르면 앱을 열지 않고 그 자리에서 상대를 콕 찌른다. 연달아 누르면 누른 만큼 찌른다.
struct PokeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PokeWidget", provider: PokeProvider()) { entry in
            PokeWidgetView(entry: entry).widgetCard(opens: entry.content.link("poke", "/"))
        }
        .configurationDisplayName("콕 찌르기")
        .description("누를 때마다 상대를 한 번씩 콕 찔러요.")
        .supportedFamilies([.systemSmall])
        .contentMarginsDisabled()
    }
}

struct PokeWidgetView: View {
    let entry: PokeEntry

    var body: some View {
        if let summary = entry.content.summary {
            Button(intent: PokeIntent()) {
                ZStack(alignment: .topLeading) {
                    art
                    WidgetLabel(text: summary.text("poke.title", "{partner} 콕 찌르기", ["partner": summary.partner?.nickname ?? "상대"])).padding(WidgetInsets.content)
                    footer.padding(WidgetInsets.content).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
                }
            }
            .buttonStyle(.plain)
        } else {
            WidgetNotice(content: entry.content, title: "콕 찌르기")
        }
    }

    /// 그림은 양 끝이 위젯 끝에 닿게 그려져 있어서, 찌르는 팔이 위젯 밖에서 들어오는 것처럼 보인다(apps/web/src/features/widget/components/widgetAssets.tsx의 POKE)
    private var art: some View {
        GeometryReader { geometry in
            let width = geometry.size.width
            if let image = WidgetAssets.image(entry.hits > 0 ? "poke-hit" : "poke-idle") {
                Image(uiImage: image)
                    .resizable()
                    .keepsColor()
                    .frame(width: width, height: width * 160 / 210)
                    .offset(y: geometry.size.height * 0.085)
            } else {
                Image(systemName: "hand.point.left.fill")
                    .font(.system(size: 54))
                    .foregroundStyle(Color.thread)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }

    @ViewBuilder
    private var footer: some View {
        if entry.failed {
            Text(entry.content.text("poke.failed", "보내지 못했어요")).font(.hand(15)).foregroundStyle(Color.thread)
        } else if entry.hits > 0 {
            Text(entry.hits > 1 ? entry.content.text("poke.hits", "콕! {count}번", ["count": "\(entry.hits)"]) : entry.content.text("poke.hit", "콕!")).font(.hand(15)).foregroundStyle(Color.thread)
        } else {
            Text(entry.total > 0 ? entry.content.text("poke.total", "지금까지 {count}번 찔렀어요", ["count": "\(entry.total)"]) : entry.content.text("poke.hint", "눌러서 콕 찔러 보세요"))
                .font(.hand(13))
                .foregroundStyle(Color.muted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }
}
