// 홈 화면 위젯을 시뮬레이터 안에서 PNG로 그린다. 위젯은 simctl로 홈 화면에 올릴 수 없어서,
// 위젯 타깃의 화면 코드(apps/ios/ThreadWidgets)를 같이 컴파일해 ImageRenderer로 직접 그린다.
//   xcrun simctl spawn <기기> widgets <글꼴> <그림 폴더> <요약 JSON> <출력 폴더>
// 그릴 때마다 "이름\t폭\t높이"(pt)를 한 줄씩 적는다.
// 지도의 지명은 시뮬레이터의 시스템 언어와 지역을 따른다.

import CoreText
import SwiftUI
import UIKit
import WidgetKit

let arguments = CommandLine.arguments
guard arguments.count >= 5 else {
    FileHandle.standardError.write(Data("사용법: widgets <글꼴> <그림 폴더> <요약 JSON> <출력 폴더>\n".utf8))
    exit(2)
}
let fontURL = URL(fileURLWithPath: arguments[1])
let assetsURL = URL(fileURLWithPath: arguments[2])
let summaryURL = URL(fileURLWithPath: arguments[3])
let outURL = URL(fileURLWithPath: arguments[4])

// 포스터에서 작은 위젯 둘과 가로 위젯 하나의 폭이 맞게, 간격 24를 두고 큰 위젯은 작은 위젯 두 줄 높이로 그린다.
let small = CGSize(width: 170, height: 170)
let medium = CGSize(width: 364, height: 170)
let large = CGSize(width: 364, height: 364)
let cornerRadius: CGFloat = 26
let scale: CGFloat = 3

@MainActor
func draw(_ name: String, _ family: WidgetFamily, _ size: CGSize, _ view: some View) {
    let content = view
        .frame(width: size.width, height: size.height)
        .background(Color.card)
        .clipShape(RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
        .environment(\.widgetFamilyOverride, family)
        .environment(\.colorScheme, .light)
    let renderer = ImageRenderer(content: content)
    renderer.scale = scale
    guard let data = renderer.uiImage?.pngData() else {
        FileHandle.standardError.write(Data("\(name)을 그리지 못했습니다\n".utf8))
        exit(1)
    }
    do {
        try data.write(to: outURL.appendingPathComponent("\(name).png"))
    } catch {
        FileHandle.standardError.write(Data("\(name)을 저장하지 못했습니다: \(error)\n".utf8))
        exit(1)
    }
    print("\(name)\t\(Int(size.width))\t\(Int(size.height))")
}

Task { @MainActor in
    guard CTFontManagerRegisterFontsForURL(fontURL as CFURL, .process, nil) else {
        FileHandle.standardError.write(Data("글꼴을 등록하지 못했습니다: \(fontURL.path)\n".utf8))
        exit(1)
    }
    WidgetAssets.directory = assetsURL
    // 위젯은 찍어 둔 지도 그림을 다시 쓴다. 시뮬레이터에 남은 예전 그림이 섞이지 않게 지우고 새로 찍는다.
    if let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first,
       let files = try? FileManager.default.contentsOfDirectory(at: caches, includingPropertiesForKeys: nil) {
        for file in files where file.lastPathComponent.hasPrefix("map-") { try? FileManager.default.removeItem(at: file) }
    }
    let summary: WidgetSummary
    do {
        summary = try WidgetSummary.decoder.decode(WidgetSummary.self, from: Data(contentsOf: summaryURL))
    } catch {
        FileHandle.standardError.write(Data("요약을 읽지 못했습니다: \(error)\n".utf8))
        exit(1)
    }
    let now = summary.now
    let content = WidgetContent.ready(summary)
    let entry = SummaryEntry(date: now, content: content)

    draw("poke", .systemSmall, small, PokeWidgetView(entry: PokeEntry(date: now, content: content, hits: 0, total: summary.pokeTotal)))
    draw("schedule", .systemSmall, small, ScheduleWidgetView(entry: entry))
    draw("calendar-week", .systemMedium, medium, CalendarWidgetView(entry: CalendarEntry(date: now, content: content, style: .labels), span: .week))
    draw("calendar-week-dots", .systemMedium, medium, CalendarWidgetView(entry: CalendarEntry(date: now, content: content, style: .dots), span: .week))
    draw("calendar-two-weeks", .systemMedium, medium, CalendarWidgetView(entry: CalendarEntry(date: now, content: content, style: .labels), span: .twoWeeks))
    draw("calendar-two-weeks-dots", .systemMedium, medium, CalendarWidgetView(entry: CalendarEntry(date: now, content: content, style: .dots), span: .twoWeeks))
    draw("calendar-month", .systemLarge, large, CalendarWidgetView(entry: CalendarEntry(date: now, content: content, style: .labels), span: .month))
    draw("calendar-month-dots", .systemLarge, large, CalendarWidgetView(entry: CalendarEntry(date: now, content: content, style: .dots), span: .month))
    draw("write", .systemSmall, small, WriteWidgetView(entry: entry))
    draw("food", .systemSmall, small, FoodWidgetView(entry: FoodEntry(date: now, content: content, style: .bar)))
    draw("food-medium", .systemMedium, medium, FoodWidgetView(entry: FoodEntry(date: now, content: content, style: .bar)))
    draw("pet", .systemSmall, small, PetWidgetView(entry: PetEntry(date: now, content: content, choice: "partner")))
    draw("pet-medium", .systemMedium, medium, PetWidgetView(entry: PetEntry(date: now, content: content, choice: "partner")))
    for (name, family, size) in [("map-medium", WidgetFamily.systemMedium, medium), ("map-large", .systemLarge, large)] {
        var scene: MapScene?
        if let mine = summary.map.mine, let partner = summary.map.partner {
            scene = await MapScene.make(mine: mine, partner: partner, size: size, family: family)
        }
        draw(name, family, size, MapWidgetView(entry: MapEntry(date: now, content: content, scene: scene)))
    }
    exit(0)
}
RunLoop.main.run()
