import AppIntents
import SwiftUI
import WidgetKit

/// 작은 먹도감 위젯의 모양. 위젯 편집 화면에서 고른다.
enum FoodStyle: String, AppEnum {
    case bar, ring

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "모양"
    static let caseDisplayRepresentations: [FoodStyle: DisplayRepresentation] = [.bar: "숫자와 막대", .ring: "동그란 게이지"]
}

struct FoodWidgetIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "먹도감"
    static let description = IntentDescription("작은 위젯의 모양을 골라요.")

    @Parameter(title: "모양", default: .bar)
    var style: FoodStyle
}

struct FoodEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
    let style: FoodStyle
}

struct FoodProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> FoodEntry {
        FoodEntry(date: Date(), content: .ready(.sample), style: .bar)
    }

    func snapshot(for configuration: FoodWidgetIntent, in context: Context) async -> FoodEntry {
        FoodEntry(date: Date(), content: await SummaryProvider.previewable(context.isPreview), style: configuration.style)
    }

    func timeline(for configuration: FoodWidgetIntent, in context: Context) async -> Timeline<FoodEntry> {
        let style = configuration.style
        let content = await WidgetAPI.content()
        let plan = SummaryProvider.plan(from: Date(), refresh: SummaryProvider.refreshSeconds(content))
        return Timeline(entries: plan.dates.map { FoodEntry(date: $0, content: content, style: style) }, policy: .after(plan.reload))
    }
}

/// 먹도감에 추가한 음식 가운데 몇 개를 먹었는지와 오늘의 메뉴. 누르면 먹도감으로 간다.
struct FoodWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "FoodWidget", intent: FoodWidgetIntent.self, provider: FoodProvider()) { entry in
            FoodWidgetView(entry: entry).widgetCard(opens: entry.content.link("food", "/gifts/foods"))
        }
        .configurationDisplayName("먹도감")
        .description("추가한 음식 가운데 몇 개를 먹었는지와 오늘의 메뉴를 보여 줘요.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct FoodWidgetView: View {
    @Family private var family
    let entry: FoodEntry

    // 화면의 FOOD_CATEGORIES와 같다. 화면에 더한 카테고리는 서버가 food.category.<id>로 이름을 보낸다.
    private static let categories = ["korean": "한식", "western": "양식", "chinese": "중식", "japanese": "일식", "asian": "아시안", "dessert": "디저트"]
    private static let green = Color(uiColor: UIColor(hex: 0x6f9a74))

    var body: some View {
        if let foods = entry.content.summary?.foods {
            Group {
                if family == .systemMedium {
                    HStack(spacing: 0) {
                        menu(foods).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(.trailing, 10)
                        Rectangle().fill(Color.line).frame(width: 1)
                        progress(foods).frame(width: 150).padding(.leading, 16)
                    }
                } else if entry.style == .ring {
                    ringCard(foods)
                } else {
                    barCard(foods)
                }
            }
            .padding(WidgetInsets.content)
        } else {
            WidgetNotice(content: entry.content, title: "먹도감")
        }
    }

    private func book(_ size: CGFloat) -> some View {
        Group {
            if let image = WidgetAssets.image("icon-foodbook") {
                Image(uiImage: image).resizable().keepsColor().scaledToFit()
            } else {
                Image(systemName: "fork.knife").font(.system(size: size * 0.55)).foregroundStyle(Color.muted)
            }
        }
        .frame(width: size, height: size)
        .padding(size > 34 ? 3 : 2)
        .darkBackdrop()
    }

    private func ratio(_ foods: WidgetSummary.Foods) -> Double {
        let total = foods.done + foods.todo
        return total == 0 ? 0 : Double(foods.done) / Double(total)
    }

    private func text(_ key: String, _ fallback: String, _ values: [String: String] = [:]) -> String {
        entry.content.text(key, fallback, values)
    }

    private func emptyText(_ foods: WidgetSummary.Foods) -> String {
        foods.done > 0 ? text("food.allDone", "추가한 음식을 다 먹었어요") : text("food.empty", "먹고 싶은 음식을 추가해 보세요")
    }

    private func emptyLine(_ foods: WidgetSummary.Foods) -> some View {
        Text(emptyText(foods))
            .font(.hand(12.5))
            .foregroundStyle(Color.muted)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
    }

    private func barCard(_ foods: WidgetSummary.Foods) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                WidgetLabel(text: text("food.title", "먹도감"))
                Spacer(minLength: 0)
                book(32).padding(EdgeInsets(top: -6, leading: 0, bottom: 0, trailing: -5))
            }
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text("\(foods.done)").font(.hand(46)).foregroundStyle(Color.ink)
                Text("/ \(foods.done + foods.todo)").font(.hand(17.5)).foregroundStyle(Color.muted)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            GaugeBar(value: ratio(foods), color: Self.green, height: 8).padding(.top, 2)
            Spacer(minLength: 0)
            if let food = foods.today {
                Text(text("food.today", "오늘의 메뉴")).font(.hand(11.5)).foregroundStyle(Color.muted)
                Text(food.name).font(.hand(16)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.7)
            } else {
                emptyLine(foods)
            }
        }
    }

    private func ringCard(_ foods: WidgetSummary.Foods) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            WidgetLabel(text: text("food.title", "먹도감"))
            Spacer(minLength: 0)
            GaugeRing(value: ratio(foods), color: Self.green, line: 9.5)
                .frame(width: 86, height: 86)
                .overlay {
                    VStack(spacing: -3) {
                        Text("\(foods.done)").font(.hand(31)).foregroundStyle(Color.ink)
                        Text("/ \(foods.done + foods.todo)").font(.hand(13)).foregroundStyle(Color.muted)
                    }
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .padding(.horizontal, 19)
                }
                .frame(maxWidth: .infinity)
            Spacer(minLength: 0)
            if let food = foods.today {
                HStack(spacing: 5) {
                    Text(text("food.today", "오늘의 메뉴"))
                        .font(.hand(11))
                        .foregroundStyle(Color.muted)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 1)
                        .overlay(Capsule().strokeBorder(Color.faintLine, lineWidth: 1))
                        .fixedSize()
                    Text(food.name).font(.hand(15)).foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.7)
                }
            } else {
                emptyLine(foods)
            }
        }
    }

    private func menu(_ foods: WidgetSummary.Foods) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            WidgetLabel(text: text("food.today", "오늘의 메뉴"))
            Spacer(minLength: 0)
            if let food = foods.today {
                Text("No.\(food.no)").font(.hand(13)).foregroundStyle(Color.muted)
                Text(food.name)
                    .font(.hand(36))
                    .foregroundStyle(Color.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                HStack(spacing: 4) {
                    ForEach(food.categories.prefix(3), id: \.self) { category in
                        Text(text("food.category.\(category)", Self.categories[category] ?? category))
                            .font(.hand(11.5))
                            .foregroundStyle(Color.muted)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 1)
                            .overlay(Capsule().strokeBorder(Color.faintLine, lineWidth: 1))
                    }
                }
                .padding(.top, 5)
            } else {
                Text(emptyText(foods))
                    .font(.hand(17))
                    .foregroundStyle(Color.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
    }

    private func progress(_ foods: WidgetSummary.Foods) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Spacer(minLength: 0)
                book(40).padding(.top, -6)
            }
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text("\(foods.done)").font(.hand(26)).foregroundStyle(Color.ink)
                Text(text("food.slots", "/ {count}칸", ["count": "\(foods.todo + foods.done)"])).font(.hand(13)).foregroundStyle(Color.muted)
            }
            GaugeBar(value: ratio(foods), color: Self.green).padding(.vertical, 5)
            Text(foods.todo > 0 ? text("food.left", "먹을 음식 {count}개 남았어요", ["count": "\(foods.todo)"]) : text("food.more", "먹을 음식을 더 추가해 보세요"))
                .font(.hand(12))
                .foregroundStyle(Color.muted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
    }
}

/// 0~1을 채우는 동그란 게이지
struct GaugeRing: View {
    let value: Double
    let color: Color
    var line: CGFloat = 9

    var body: some View {
        ZStack {
            Circle().stroke(Color.line, lineWidth: line)
            // 끝이 둥글어서 0이어도 점이 찍히므로 0일 때는 그리지 않는다.
            if value > 0 {
                Circle()
                    .trim(from: 0, to: min(1, value))
                    .stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round))
                    .rotationEffect(.degrees(-90))
            }
        }
        .padding(line / 2)
    }
}

/// 0~1을 채우는 둥근 막대
struct GaugeBar: View {
    let value: Double
    let color: Color
    var height: CGFloat = 7

    var body: some View {
        GeometryReader { geometry in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.line)
                Capsule().fill(color).frame(width: max(0, min(1, value)) * geometry.size.width)
            }
        }
        .frame(height: height)
    }
}
