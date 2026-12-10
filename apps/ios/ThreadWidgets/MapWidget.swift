import CryptoKit
import MapKit
import SwiftUI
import WidgetKit

/// 지도 그림 한 장과 그 위에서 두 사람이 놓이는 자리. 위젯에는 움직이는 지도를 넣을 수 없어서 그림으로 찍어 둔다.
struct MapScene: Sendable {
    let light: URL
    let dark: URL
    let mine: CGPoint
    let partner: CGPoint
    let size: CGSize

    /// 얼굴 지름
    static func pin(_ family: WidgetFamily) -> CGFloat {
        switch family {
        case .systemLarge: 46
        case .systemSmall: 34
        default: 36
        }
    }

    /// 두 사람이 겹치는 것(거리 칸, 아래 목록, 새로 고침 버튼)에 가리지 않게 비워 두는 가장자리
    private static func insets(_ family: WidgetFamily) -> UIEdgeInsets {
        switch family {
        case .systemLarge: UIEdgeInsets(top: 78, left: 46, bottom: 142, right: 46)
        case .systemSmall: UIEdgeInsets(top: 30, left: 30, bottom: 40, right: 40)
        default: UIEdgeInsets(top: 34, left: 136, bottom: 34, right: 44)
        }
    }

    /// 실을 그릴 만큼 두 얼굴이 떨어져 있는지
    func isApart(_ family: WidgetFamily) -> Bool {
        hypot(partner.x - mine.x, partner.y - mine.y) > Self.pin(family)
    }

    @MainActor
    static func make(mine: WidgetSummary.Location, partner: WidgetSummary.Location, size: CGSize, family: WidgetFamily) async -> MapScene? {
        let a = MKMapPoint(CLLocationCoordinate2D(latitude: mine.lat, longitude: mine.lng))
        let b = MKMapPoint(CLLocationCoordinate2D(latitude: partner.lat, longitude: partner.lng))
        let insets = insets(family)
        let inner = CGSize(width: size.width - insets.left - insets.right, height: size.height - insets.top - insets.bottom)
        guard inner.width > 0, inner.height > 0 else { return nil }
        // 지도 좌표 몇 칸이 화면 1pt인지. 같은 동네에 살아도 지도가 끝없이 커지지 않게 아래를 둔다(1pt에 약 20m).
        let perPoint = max(abs(a.x - b.x) / inner.width, abs(a.y - b.y) / inner.height, 150)
        let origin = MKMapPoint(x: (a.x + b.x) / 2 - (insets.left + inner.width / 2) * perPoint,
                                y: (a.y + b.y) / 2 - (insets.top + inner.height / 2) * perPoint)
        let rect = MKMapRect(origin: origin, size: MKMapSize(width: size.width * perPoint, height: size.height * perPoint))
        func place(_ point: MKMapPoint) -> CGPoint {
            CGPoint(x: (point.x - origin.x) / perPoint, y: (point.y - origin.y) / perPoint)
        }

        guard let folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
        // 위치와 크기, 여백이 같으면 찍어 둔 그림을 다시 쓴다.
        let key = "\(mine.lat),\(mine.lng),\(partner.lat),\(partner.lng),\(Int(size.width))x\(Int(size.height)),\(insets)"
        let name = SHA256.hash(data: Data(key.utf8)).prefix(8).map { String(format: "%02x", $0) }.joined()
        var urls: [UIUserInterfaceStyle: URL] = [:]
        for style in [UIUserInterfaceStyle.light, .dark] {
            let url = folder.appendingPathComponent("map-\(name)-\(style == .dark ? "dark" : "light").png")
            if !FileManager.default.fileExists(atPath: url.path) {
                let options = MKMapSnapshotter.Options()
                options.mapRect = rect
                options.size = size
                options.traitCollection = UITraitCollection { traits in
                    traits.userInterfaceStyle = style
                    traits.displayScale = 2
                }
                options.pointOfInterestFilter = .excludingAll
                guard let snapshot = try? await MKMapSnapshotter(options: options).start(), let data = snapshot.image.pngData() else { return nil }
                try? data.write(to: url, options: .atomic)
            }
            urls[style] = url
        }
        guard let light = urls[.light], let dark = urls[.dark] else { return nil }
        var mineAt = place(a), partnerAt = place(b)
        // 가까이 살면 얼굴이 포개져서 한 사람이 가린다. 가운데에서 양쪽으로 벌려 나란히 둔다.
        let gap = hypot(partnerAt.x - mineAt.x, partnerAt.y - mineAt.y), least = pin(family) * 0.8
        if gap < least {
            let direction = gap < 0.5 ? CGPoint(x: 1, y: 0) : CGPoint(x: (partnerAt.x - mineAt.x) / gap, y: (partnerAt.y - mineAt.y) / gap)
            let middle = CGPoint(x: (mineAt.x + partnerAt.x) / 2, y: (mineAt.y + partnerAt.y) / 2)
            mineAt = CGPoint(x: middle.x - direction.x * least / 2, y: middle.y - direction.y * least / 2)
            partnerAt = CGPoint(x: middle.x + direction.x * least / 2, y: middle.y + direction.y * least / 2)
        }
        return MapScene(light: light, dark: dark, mine: mineAt, partner: partnerAt, size: size)
    }
}

struct MapEntry: TimelineEntry {
    let date: Date
    let content: WidgetContent
    let scene: MapScene?
    /// 방금 새로 고침을 눌러서 버튼에 체크 표시를 보여 주는 동안
    var refreshed = false
}

struct MapProvider: TimelineProvider {
    func placeholder(in context: Context) -> MapEntry {
        MapEntry(date: Date(), content: .ready(.sample), scene: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping @Sendable (MapEntry) -> Void) {
        let size = context.displaySize, family = context.family, isPreview = context.isPreview
        Task {
            let content = await SummaryProvider.previewable(isPreview)
            completion(MapEntry(date: Date(), content: content, scene: await Self.scene(content, size, family)))
        }
    }

    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<MapEntry>) -> Void) {
        let size = context.displaySize, family = context.family
        Task {
            let now = Date()
            let content = await WidgetAPI.content()
            let scene = await Self.scene(content, size, family)
            // 가는 중인 것이 있으면 5분마다 한 칸씩 옮겨 그린다.
            let isMoving = content.summary?.map.trips?.isEmpty == false
            let steps = isMoving ? [0, 5, 10] : [0]
            var entries = steps.map { MapEntry(date: now.addingTimeInterval(Double($0) * 60), content: content, scene: scene) }
            if let until = WidgetRefresh.doneUntil(at: now) {
                entries[0].refreshed = true
                entries.insert(MapEntry(date: until, content: content, scene: scene), at: 1)
            }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(SummaryProvider.refreshSeconds))))
        }
    }

    private static func scene(_ content: WidgetContent, _ size: CGSize, _ family: WidgetFamily) async -> MapScene? {
        guard let map = content.summary?.map, let mine = map.mine, let partner = map.partner else { return nil }
        return await MapScene.make(mine: mine, partner: partner, size: size, family: family)
    }
}

/// 두 사람 자리와 그 사이 운명의 실, 가는 중인 것. 누르면 지도로 간다. 작은 위젯은 새로 고침 버튼이 있다.
struct MapWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MapWidget", provider: MapProvider()) { entry in
            MapWidgetView(entry: entry).widgetCard(opens: "/settings/map")
        }
        .configurationDisplayName("운명의 실 지도")
        .description("두 사람 자리와 거리, 가는 중인 것을 보여 줘요.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .contentMarginsDisabled()
    }
}

struct MapWidgetView: View {
    @Environment(\.colorScheme) private var colorScheme
    @Family private var family
    let entry: MapEntry

    private var isLarge: Bool { family == .systemLarge }
    private var isSmall: Bool { family == .systemSmall }

    var body: some View {
        if let summary = entry.content.summary, let me = summary.me, let partner = summary.partner {
            if let scene = entry.scene, let image = UIImage(contentsOfFile: (colorScheme == .dark ? scene.dark : scene.light).path) {
                map(summary, me, partner, scene, image)
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    WidgetLabel(text: "운명의 실 지도", symbol: "map")
                    Spacer(minLength: 0)
                    Text(summary.map.mine == nil || summary.map.partner == nil ? "두 사람이 위치를 등록하면 지도가 보여요" : "지도를 불러오지 못했어요")
                        .font(.hand(16))
                        .foregroundStyle(Color.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("설정의 내 위치에서 등록해요").font(.hand(12.5)).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.8)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .padding(WidgetInsets.content)
                .overlay(alignment: .topTrailing) {
                    if isSmall { RefreshButton(done: entry.refreshed) }
                }
            }
        } else {
            WidgetNotice(content: entry.content, title: "운명의 실 지도")
        }
    }

    private func map(_ summary: WidgetSummary, _ me: WidgetSummary.Person, _ partner: WidgetSummary.Person, _ scene: MapScene, _ image: UIImage) -> some View {
        let mine = Color(hex: me.color), yours = Color(hex: partner.color)
        let curve = ThreadCurve(from: scene.mine, to: scene.partner)
        // 가로 위젯은 좁아서 먼저 도착하는 것 하나만 그린다.
        let trips = Array((summary.map.trips ?? []).sorted { $0.arrivesAt < $1.arrivesAt }.prefix(isLarge ? 2 : 1))
        let pin = MapScene.pin(family)
        return ZStack(alignment: .topLeading) {
            Image(uiImage: image).resizable().keepsColor()
            if scene.isApart(family) {
                curve.path.stroke(Color.thread, style: StrokeStyle(lineWidth: isLarge ? 2.8 : isSmall ? 2.2 : 2.4, lineCap: .round))
            }
            ForEach([("mine", scene.mine, mine, me.nickname), ("partner", scene.partner, yours, partner.nickname)], id: \.0) { who, point, color, name in
                PersonFace(who: who, color: color, size: pin)
                    .shadow(color: .black.opacity(0.25), radius: 3, y: 2)
                    .position(point)
                if isLarge {
                    chip { Text(name).font(.hand(12.5)).foregroundStyle(Color.ink) }
                        .position(x: point.x, y: point.y + pin / 2 + 11)
                }
            }
            ForEach(Array(trips.enumerated()), id: \.offset) { _, trip in
                traveler(trip, summary, curve, color: trip.fromMe ? mine : yours)
            }
            if isSmall {
                // 작은 위젯은 가는 것의 남은 시간이 실 위에 뜨므로 그때는 거리를 적지 않는다.
                if trips.isEmpty, let km = summary.map.distanceKm {
                    chip { Text(Self.distance(km)).font(.hand(13.5)).foregroundStyle(Color.thread).fixedSize() }
                        .position(distanceSpot(scene, curve, pin))
                }
                RefreshButton(done: entry.refreshed)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    Text("운명의 실").font(.hand(11.5)).foregroundStyle(Color.muted)
                    if let km = summary.map.distanceKm {
                        Text(Self.distance(km)).font(.hand(23)).foregroundStyle(Color.thread)
                    }
                }
                .padding(EdgeInsets(top: 6, leading: 11, bottom: 5, trailing: 11))
                .background(RoundedRectangle(cornerRadius: 13).fill(Color.card).shadow(color: .black.opacity(0.14), radius: 4, y: 2))
                .padding(12)
                bottom(summary, me, partner, trips, mine, yours)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            }
        }
    }

    private static func distance(_ km: Double) -> String {
        km >= 10 ? "\(Int(km.rounded()))km" : String(format: "%.1fkm", km)
    }

    /// 작은 위젯에서 거리를 적는 자리. 실이 길면 실 가운데에, 짧으면 얼굴에 가리지 않게 얼굴 아래에 둔다
    private func distanceSpot(_ scene: MapScene, _ curve: ThreadCurve, _ pin: CGFloat) -> CGPoint {
        let middle = curve.point(at: 0.5)
        if hypot(scene.partner.x - scene.mine.x, scene.partner.y - scene.mine.y) > pin * 2 { return middle }
        return CGPoint(x: middle.x, y: min(max(scene.mine.y, scene.partner.y) + pin / 2 + 14, scene.size.height - 16))
    }

    private func chip(@ViewBuilder _ label: () -> some View) -> some View {
        label()
            .lineLimit(1)
            .padding(.horizontal, 8)
            .padding(.vertical, 1)
            .background(Capsule().fill(Color.card).shadow(color: .black.opacity(0.14), radius: 2, y: 1))
    }

    /// summary를 받은 때의 자리에서 도착할 때까지 고르게 간다고 보고 entry.date의 자리를 구한다
    private func progress(_ trip: WidgetSummary.Trip, _ summary: WidgetSummary) -> Double {
        let whole = trip.arrivesAt.timeIntervalSince(summary.now)
        guard whole > 0 else { return 1 }
        let passed = entry.date.timeIntervalSince(summary.now) / whole
        return min(1, max(0, trip.progress + (1 - trip.progress) * passed))
    }

    private func remaining(_ trip: WidgetSummary.Trip) -> String {
        let minutes = Int((trip.arrivesAt.timeIntervalSince(entry.date) / 60).rounded(.up))
        if minutes <= 0 { return "도착" }
        if minutes >= 60 * 24 { return "\(minutes / 1440)일 \(minutes % 1440 / 60)시간" }
        if minutes >= 60 { return minutes % 60 == 0 ? "\(minutes / 60)시간" : "\(minutes / 60)시간 \(minutes % 60)분" }
        return "\(minutes)분"
    }

    @ViewBuilder
    private func travelerIcon(_ trip: WidgetSummary.Trip, size: CGFloat) -> some View {
        if let image = WidgetAssets.image("traveler-\(trip.traveler)") {
            Image(uiImage: image).resizable().keepsColor().scaledToFit().frame(width: size, height: size)
        } else {
            Image(systemName: Self.symbols[trip.traveler] ?? "heart.fill").font(.system(size: size * 0.6)).foregroundStyle(Color.ink).frame(width: size, height: size)
        }
    }

    private static let symbols = ["turtle": "tortoise.fill", "rabbit": "hare.fill", "bolt": "figure.run", "train": "tram.fill", "plane": "airplane", "rocket": "paperplane.fill", "light": "bolt.fill"]

    private func traveler(_ trip: WidgetSummary.Trip, _ summary: WidgetSummary, _ curve: ThreadCurve, color: Color) -> some View {
        let gone = progress(trip, summary)
        // 내가 보낸 것은 내 자리에서 상대 자리로, 상대가 보낸 것은 거꾸로 간다.
        let point = curve.point(at: trip.fromMe ? gone : 1 - gone)
        let headsLeft = trip.fromMe ? curve.to.x < curve.from.x : curve.from.x < curve.to.x
        let size: CGFloat = isLarge ? 36 : isSmall ? 26 : 30
        return VStack(spacing: -1) {
            Text(remaining(trip))
                .font(.hand(isSmall ? 10.5 : 11.5))
                .foregroundStyle(.white)
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 7)
                .padding(.vertical, 1)
                .background(Capsule().fill(color).shadow(color: .black.opacity(0.2), radius: 1.5, y: 1))
            // 그림은 모두 오른쪽을 보고 있어서 왼쪽으로 갈 때는 뒤집는다.
            travelerIcon(trip, size: size).scaleEffect(x: headsLeft ? -1 : 1)
        }
        .position(x: point.x, y: point.y - 8)
    }

    @ViewBuilder
    private func bottom(_ summary: WidgetSummary, _ me: WidgetSummary.Person, _ partner: WidgetSummary.Person, _ trips: [WidgetSummary.Trip], _ mine: Color, _ yours: Color) -> some View {
        if isLarge {
            VStack(spacing: 0) {
                if trips.isEmpty {
                    row(dot: mine, text: placeLabel(me.nickname, summary.map.mine), trailing: nil) { EmptyView() }
                    Rectangle().fill(Color.line).frame(height: 1)
                    row(dot: yours, text: placeLabel(partner.nickname, summary.map.partner), trailing: nil) { EmptyView() }
                } else {
                    ForEach(Array(trips.enumerated()), id: \.offset) { index, trip in
                        if index > 0 { Rectangle().fill(Color.line).frame(height: 1) }
                        let arrived = trip.arrivesAt <= entry.date
                        row(dot: trip.fromMe ? mine : yours, text: "\((trip.fromMe ? me : partner).nickname)의 \(trip.name)",
                            trailing: arrived ? "도착했어요" : "\(remaining(trip)) 남음") {
                            travelerIcon(trip, size: 24).padding(2).darkBackdrop()
                        }
                    }
                }
            }
            .padding(EdgeInsets(top: 7, leading: 10, bottom: 7, trailing: 12))
            .background(RoundedRectangle(cornerRadius: 16).fill(Color.card).shadow(color: .black.opacity(0.16), radius: 5, y: 2))
            .padding(10)
        } else {
            VStack(alignment: .leading, spacing: 3) {
                ForEach([(mine, placeLabel(me.nickname, summary.map.mine)), (yours, placeLabel(partner.nickname, summary.map.partner))], id: \.1) { color, text in
                    chip {
                        HStack(spacing: 4) {
                            Circle().fill(color).frame(width: 7, height: 7)
                            Text(text).font(.hand(11.5)).foregroundStyle(Color.ink)
                        }
                    }
                    .frame(maxWidth: 118, alignment: .leading)
                }
            }
            .padding(EdgeInsets(top: 0, leading: 12, bottom: 11, trailing: 0))
        }
    }

    private func placeLabel(_ name: String, _ location: WidgetSummary.Location?) -> String {
        guard let label = location?.label, !label.isEmpty else { return name }
        return "\(name) · \(label)"
    }

    private func row(dot: Color, text: String, trailing: String?, @ViewBuilder icon: () -> some View) -> some View {
        HStack(spacing: 7) {
            icon()
            Circle().fill(dot).frame(width: 7, height: 7)
            Text(text).font(.hand(14)).foregroundStyle(Color.ink).lineLimit(1)
            Spacer(minLength: 4)
            if let trailing {
                Text(trailing).font(.hand(13)).foregroundStyle(Color.muted).lineLimit(1).fixedSize()
            }
        }
        .frame(height: 30)
    }
}

/// 두 자리를 잇는 살짝 굽은 실. 가는 것도 이 선 위에 놓는다
struct ThreadCurve {
    let from: CGPoint
    let to: CGPoint
    private let control1: CGPoint
    private let control2: CGPoint

    init(from: CGPoint, to: CGPoint) {
        self.from = from
        self.to = to
        let dx = to.x - from.x, dy = to.y - from.y
        // 선에 수직인 쪽으로 길이의 14%만큼 휘게 한다. 앞쪽 절반과 뒤쪽 절반을 반대로 휘어 S자가 된다.
        let bend = 0.14
        control1 = CGPoint(x: from.x + dx / 3 - dy * bend, y: from.y + dy / 3 + dx * bend)
        control2 = CGPoint(x: from.x + dx * 2 / 3 + dy * bend, y: from.y + dy * 2 / 3 - dx * bend)
    }

    var path: Path {
        var path = Path()
        path.move(to: from)
        path.addCurve(to: to, control1: control1, control2: control2)
        return path
    }

    func point(at t: Double) -> CGPoint {
        let u = 1 - t
        let a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
        return CGPoint(x: a * from.x + b * control1.x + c * control2.x + d * to.x,
                       y: a * from.y + b * control1.y + c * control2.y + d * to.y)
    }
}
