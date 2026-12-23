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
        case .systemSmall: UIEdgeInsets(top: 40, left: 30, bottom: 30, right: 40)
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
            let done = WidgetRefresh.doneUntil(at: now)
            let refresh = SummaryProvider.refreshSeconds(content)
            var dates = Self.redrawDates(content.summary?.map.trips ?? [], from: now, refresh: refresh)
            if let done { dates.insert(done) }
            let entries = dates.sorted().map { date in
                MapEntry(date: date, content: content, scene: scene, refreshed: done.map { date < $0 } ?? false)
            }
            completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(refresh))))
        }
    }

    /// 받아 둔 요약으로 지도를 다시 그릴 때들. iOS가 새로 받기를 미루기도 해서 새로 받을 때의 두 배까지 잡아 둔다
    static func redrawDates(_ trips: [WidgetSummary.Trip], from now: Date, refresh: TimeInterval) -> Set<Date> {
        var dates: Set<Date> = [now]
        guard !trips.isEmpty else { return dates }
        let end = now.addingTimeInterval(refresh * 2)
        func add(_ date: Date) {
            if date > now, date < end { dates.insert(date) }
        }
        // 가는 중인 것이 있으면 5분마다 한 칸씩 옮겨 그린다.
        for minutes in stride(from: 5.0, to: refresh * 2 / 60, by: 5) { add(now.addingTimeInterval(minutes * 60)) }
        for trip in trips {
            let track = trip.track ?? []
            for (a, b) in zip(track, track.dropFirst()) {
                // 만나서 멈추는 때와 다시 출발하는 때를 놓치지 않는다.
                add(a.at)
                add(b.at)
                guard abs(b.progress - a.progress) < 1e-9 else { continue }
                // 멈춘 동안은 다시 출발할 때까지 남은 분이 바뀔 때마다 그린다.
                var tick = b.at.addingTimeInterval(-60)
                while tick > a.at {
                    add(tick)
                    tick = tick.addingTimeInterval(-60)
                }
            }
        }
        return dates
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
            MapWidgetView(entry: entry).widgetCard(opens: entry.content.link("map", "/settings/map"))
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
                let isRegistered = summary.map.mine != nil && summary.map.partner != nil
                VStack(alignment: .leading, spacing: 6) {
                    WidgetLabel(text: text("map.title", "운명의 실 지도"), symbol: "map")
                    Spacer(minLength: 0)
                    Text(isRegistered ? text("map.failed", "지도를 불러오지 못했어요") : text("map.noLocation", "두 사람이 위치를 등록하면 지도가 보여요"))
                        .font(.hand(16))
                        .foregroundStyle(Color.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(isRegistered ? text("map.retry", "잠시 뒤에 다시 보여 줄게요") : text("map.register", "설정의 내 위치에서 등록해요")).font(.hand(12.5)).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.8)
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

    private func text(_ key: String, _ fallback: String, _ values: [String: String] = [:]) -> String {
        entry.content.text(key, fallback, values)
    }

    private func map(_ summary: WidgetSummary, _ me: WidgetSummary.Person, _ partner: WidgetSummary.Person, _ scene: MapScene, _ image: UIImage) -> some View {
        let mine = Color(hex: me.color), yours = Color(hex: partner.color)
        let curve = ThreadCurve(from: scene.mine, to: scene.partner)
        // 한 사람이 하나씩만 보낼 수 있어서 많아야 둘이고, 서로 마주 보고 간다.
        let trips = Array((summary.map.trips ?? []).sorted { $0.arrivesAt < $1.arrivesAt }.prefix(2))
        let spots = trips.map { spot($0, summary, curve) }
        let resting = trips.compactMap { $0.restsUntil(at: entry.date) }.max()
        // 둘이 가까우면 남은 시간이 포개져서 두 번째 것은 아래에 적는다.
        let isCrowded = spots.count == 2 && hypot(spots[0].x - spots[1].x, spots[0].y - spots[1].y) < 48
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
            ForEach(Array(trips.enumerated()), id: \.offset) { index, trip in
                traveler(trip, at: spots[index], curve, color: trip.fromMe ? mine : yours, labelBelow: isCrowded && index == 1)
            }
            if let resting {
                let rested = zip(trips, spots).filter { $0.0.restsUntil(at: entry.date) != nil }.map(\.1)
                cuddle(at: CGPoint(x: rested.map(\.x).reduce(0, +) / CGFloat(rested.count), y: rested.map(\.y).reduce(0, +) / CGFloat(rested.count)),
                       until: resting, in: scene.size)
            }
            if isSmall {
                // 작은 위젯은 가는 것의 남은 시간이 실 위에 뜨므로 그때는 거리를 적지 않는다.
                if trips.isEmpty, let km = summary.map.distanceKm {
                    chip { Text(Self.distance(km)).font(.hand(13.5)).foregroundStyle(Color.thread).fixedSize() }
                        .position(distanceSpot(scene, curve, pin))
                }
                RefreshButton(done: entry.refreshed)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    Text(text("map.thread", "운명의 실")).font(.hand(11.5)).foregroundStyle(Color.muted)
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

    /// entry.date에 실 위에서 있는 자리. 내가 보낸 것은 내 자리에서 상대 자리로, 상대가 보낸 것은 거꾸로 간다
    private func spot(_ trip: WidgetSummary.Trip, _ summary: WidgetSummary, _ curve: ThreadCurve) -> CGPoint {
        let gone = trip.progress(at: entry.date, received: summary.now)
        return curve.point(at: trip.fromMe ? gone : 1 - gone)
    }

    private func remaining(_ trip: WidgetSummary.Trip) -> String {
        remaining(until: trip.arrivesAt)
    }

    private func remaining(until: Date) -> String {
        let minutes = Int((until.timeIntervalSince(entry.date) / 60).rounded(.up))
        if minutes <= 0 { return text("time.arrived", "도착") }
        let values = ["days": "\(minutes / 1440)", "hours": "\(minutes % 1440 / 60)", "minutes": "\(minutes % 60)"]
        if minutes >= 60 * 24 { return text("time.days", "{days}일 {hours}시간", values) }
        if minutes >= 60 { return minutes % 60 == 0 ? text("time.hours", "{hours}시간", values) : text("time.hoursMinutes", "{hours}시간 {minutes}분", values) }
        return text("time.minutes", "{minutes}분", values)
    }

    @ViewBuilder
    private func travelerIcon(_ trip: WidgetSummary.Trip, size: CGFloat) -> some View {
        if let image = WidgetAssets.image("traveler-\(trip.traveler)") {
            Image(uiImage: image).resizable().keepsColor().scaledToFit().frame(width: size, height: size)
        } else {
            Image(systemName: Self.symbols[trip.traveler] ?? "heart.fill").font(.system(size: size * 0.6)).foregroundStyle(Color.ink).frame(width: size, height: size)
        }
    }

    private static let symbols = ["turtle": "tortoise.fill", "rabbit": "hare.fill", "bolt": "figure.run", "pigeon": "bird.fill", "eagle": "bird.fill", "train": "tram.fill", "plane": "airplane", "rocket": "paperplane.fill", "light": "bolt.fill"]

    private var travelerSize: CGFloat { isLarge ? 36 : isSmall ? 26 : 30 }

    @ViewBuilder
    private func traveler(_ trip: WidgetSummary.Trip, at point: CGPoint, _ curve: ThreadCurve, color: Color, labelBelow: Bool) -> some View {
        let headsLeft = trip.fromMe ? curve.to.x < curve.from.x : curve.from.x < curve.to.x
        // 그림은 모두 오른쪽을 보고 있어서 왼쪽으로 갈 때는 뒤집는다.
        let icon = travelerIcon(trip, size: travelerSize).scaleEffect(x: headsLeft ? -1 : 1)
        if trip.restsUntil(at: entry.date) != nil {
            // 만나서 멈춘 동안은 화면의 지도처럼 온 쪽으로 반 칸 비켜 서서 둘이 마주 보고 서로에게 기댄다.
            icon.rotationEffect(.degrees(headsLeft ? -7 : 7))
                .position(x: point.x + (headsLeft ? 1 : -1) * travelerSize * 0.42, y: point.y - 2)
        } else {
            let label = Text(remaining(trip))
                .font(.hand(isSmall ? 10.5 : 11.5))
                .foregroundStyle(.white)
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 7)
                .padding(.vertical, 1)
                .background(Capsule().fill(color).shadow(color: .black.opacity(0.2), radius: 1.5, y: 1))
            VStack(spacing: -1) {
                if !labelBelow { label }
                icon
                if labelBelow { label }
            }
            .position(x: point.x, y: point.y + (labelBelow ? 8 : -8))
        }
    }

    /// 둘이 만나 멈춘 자리 위의 하트와 다시 출발할 때까지 남은 시간
    private func cuddle(at point: CGPoint, until: Date, in size: CGSize) -> some View {
        let icon = travelerSize
        let hearts: [(x: CGFloat, y: CGFloat, size: CGFloat)] = [(-6, 0.6, 9), (5, 0.86, 11.5), (-2, 1.16, 7.5)]
        return ZStack {
            ForEach(Array(hearts.enumerated()), id: \.offset) { _, heart in
                Image(systemName: "heart.fill")
                    .font(.system(size: heart.size * (isLarge ? 1.2 : 1)))
                    .foregroundStyle(Color.thread)
                    .shadow(color: .white.opacity(0.9), radius: 0.6)
                    .position(x: point.x + heart.x, y: point.y - icon * heart.y)
            }
            Text(text("map.cuddle", "꽁냥꽁냥 · {time} 뒤 출발", ["time": remaining(until: until)]))
                .font(.hand(isSmall ? 10.5 : 11.5))
                .foregroundStyle(.white)
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 7)
                .padding(.vertical, 1)
                .background(Capsule().fill(Color.thread).shadow(color: .black.opacity(0.2), radius: 1.5, y: 1))
                // 가장자리에서 만나도 글자가 잘리지 않게 안쪽으로 당긴다.
                .position(x: min(max(point.x, 58), size.width - 58), y: point.y + icon / 2 + 10)
        }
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
                        row(dot: trip.fromMe ? mine : yours, text: text("map.trip", "{name}의 {traveler}", ["name": (trip.fromMe ? me : partner).nickname, "traveler": trip.name]),
                            trailing: arrived ? text("map.trip.arrived", "도착했어요") : trip.restsUntil(at: entry.date) != nil
                                ? text("map.trip.resting", "꽁냥꽁냥 중") : text("map.trip.left", "{time} 남음", ["time": remaining(trip)])) {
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
