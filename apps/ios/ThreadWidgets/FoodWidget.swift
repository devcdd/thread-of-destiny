import SwiftUI
import WidgetKit

/// 먹도감의 안 먹은 음식 가운데 오늘의 메뉴 하나. 누르면 먹도감으로 간다.
struct FoodWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FoodWidget", provider: SummaryProvider()) { entry in
            FoodWidgetView(entry: entry).widgetCard(opens: "/gifts/foods")
        }
        .configurationDisplayName("오늘의 메뉴")
        .description("먹도감에 담아 둔 음식 가운데 하루에 하나를 골라 줘요.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

struct FoodWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SummaryEntry

    // 화면의 FOOD_CATEGORIES와 같다.
    private static let categories = ["korean": "한식", "western": "양식", "chinese": "중식", "japanese": "일식", "asian": "아시안", "dessert": "디저트"]

    var body: some View {
        if let foods = entry.content.summary?.foods {
            HStack(spacing: 0) {
                menu(foods).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                if family == .systemMedium {
                    Rectangle().fill(Color.line).frame(width: 1)
                    progress(foods).frame(width: 150).padding(.leading, 16)
                }
            }
            .padding(EdgeInsets(top: 14, leading: 15, bottom: 12, trailing: 15))
        } else {
            WidgetNotice(content: entry.content, title: "오늘의 메뉴")
        }
    }

    private var book: some View {
        Group {
            if let image = widgetAsset("icon-foodbook") {
                Image(uiImage: image).resizable().keepsColor().scaledToFit()
            } else {
                Image(systemName: "fork.knife").font(.system(size: 22)).foregroundStyle(Color.muted)
            }
        }
        .frame(width: 40, height: 40)
        .padding(3)
        .darkBackdrop()
    }

    private func menu(_ foods: WidgetSummary.Foods) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                WidgetLabel(text: "오늘의 메뉴")
                Spacer(minLength: 0)
                if family == .systemSmall { book.padding(EdgeInsets(top: -8, leading: 0, bottom: 0, trailing: -7)) }
            }
            Spacer(minLength: 0)
            if let food = foods.today {
                Text("No.\(food.no)").font(.hand(13)).foregroundStyle(Color.muted)
                Text(food.name)
                    .font(.hand(family == .systemMedium ? 36 : 31))
                    .foregroundStyle(Color.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                HStack(spacing: 4) {
                    ForEach(food.categories.prefix(3), id: \.self) { category in
                        Text(Self.categories[category] ?? category)
                            .font(.hand(11.5))
                            .foregroundStyle(Color.muted)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 1)
                            .overlay(Capsule().strokeBorder(Color.faintLine, lineWidth: 1))
                    }
                }
                .padding(.top, 5)
            } else {
                Text(foods.done > 0 ? "담은 음식을 다 먹었어요" : "먹고 싶은 음식을 담아 보세요")
                    .font(.hand(17))
                    .foregroundStyle(Color.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            if family == .systemSmall, foods.today != nil {
                Text("먹을 음식 \(foods.todo)개 중 하나").font(.hand(12)).foregroundStyle(Color.muted)
            }
        }
    }

    private func progress(_ foods: WidgetSummary.Foods) -> some View {
        let total = foods.todo + foods.done
        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                Spacer(minLength: 0)
                book.padding(.top, -6)
            }
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text("\(foods.done)").font(.hand(26)).foregroundStyle(Color.ink)
                Text("/ \(total)칸").font(.hand(13)).foregroundStyle(Color.muted)
            }
            GaugeBar(value: total == 0 ? 0 : Double(foods.done) / Double(total), color: Color(uiColor: UIColor(hex: 0x6f9a74)))
                .padding(.vertical, 5)
            Text(foods.todo > 0 ? "먹을 음식 \(foods.todo)개 남았어요" : "먹을 음식을 더 담아 보세요")
                .font(.hand(12))
                .foregroundStyle(Color.muted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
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
