import SwiftUI
import UIKit
import WidgetKit

// 색은 웹 index.css의 --color-* 값과 맞춘다.
extension Color {
    private static func themed(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            UIColor(hex: traits.userInterfaceStyle == .dark ? dark : light)
        })
    }

    static let card = themed(light: 0xfdfdfc, dark: 0x252421)
    static let line = themed(light: 0xe8e6e1, dark: 0x3a3834)
    static let faintLine = themed(light: 0xd5d2cb, dark: 0x55524c)
    static let ink = themed(light: 0x2d2b28, dark: 0xecebe7)
    static let muted = themed(light: 0x736f68, dark: 0x9c988f)
    /// 달력의 일요일과 쉬는 날
    static let redInk = inked("")
    /// 이름표에 적는 시각. 회색 그대로는 이름표 배경 위에서 흐려서 글자색을 섞는다. 웹 CalendarPage.tsx의 TIME_INK와 맞춘다
    static let timeInk = blended(.muted, 0.5, with: .ink)
    static let thread = themed(light: 0xc4463c, dark: 0xe0675c)
    /// 캐릭터 얼굴 뒤에 까는 살구색. 그림 안의 색이라 어두운 화면에서도 같다
    static let cream = Color(uiColor: UIColor(hex: 0xfff6ec))

    /// 카드 위에 color를 amount만큼 칠한 불투명한 색. color를 읽지 못하면 실 색이다
    static func onCard(_ color: String, _ amount: CGFloat) -> Color { blended(Color(hex: color), amount, with: .card) }

    /// 작은 글자도 읽히게 글자색에 섞은 color
    static func inked(_ color: String) -> Color { blended(Color(hex: color), color.isEmpty ? 0.8 : 0.6, with: .ink) }

    private static func blended(_ color: Color, _ amount: CGFloat, with base: Color) -> Color {
        let top = UIColor(color), bottom = UIColor(base)
        return Color(uiColor: UIColor { traits in
            let mixed = zip(top.resolvedColor(with: traits).rgb, bottom.resolvedColor(with: traits).rgb).map { $0 * amount + $1 * (1 - amount) }
            return UIColor(red: mixed[0], green: mixed[1], blue: mixed[2], alpha: 1)
        })
    }

    /// 서버가 주는 #rrggbb. 읽지 못하면 실 색을 쓴다
    init(hex text: String) {
        guard text.hasPrefix("#"), text.count == 7, let value = UInt32(text.dropFirst(), radix: 16) else {
            self = .thread
            return
        }
        self.init(uiColor: UIColor(hex: value))
    }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
    }

    fileprivate var rgb: [CGFloat] {
        var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0
        getRed(&red, green: &green, blue: &blue, alpha: nil)
        return [red, green, blue]
    }
}

extension Font {
    /// 앱의 기본 글꼴인 교보손글씨 2019. 위젯은 칸이 작아서 기기의 글자 크기 설정을 따르지 않는다
    static func hand(_ size: CGFloat) -> Font {
        .custom("KyoboHandwriting2019A1", fixedSize: size)
    }
}

/// 웹이 그려 보낸 그림
@MainActor
enum WidgetAssets {
    /// 홍보 이미지를 뽑을 때(scripts/promo/widgets/main.swift)는 App Group을 못 써서 다른 폴더로 바꾼다
    static var directory = WidgetShared.assetsDirectory

    /// 아직 받지 못했으면 nil이다
    static func image(_ name: String) -> UIImage? {
        guard let path = directory?.appendingPathComponent(name + ".png").path else { return nil }
        return UIImage(contentsOfFile: path)
    }

    /// 달력 꾸미기의 무늬 틀. 이름은 deco-tape2-check-100 같은 꼴이고, 끝의 수는 불투명도에 곱할 비율(%)이다. 웹이 새 무늬를 보내면 앱을 고치지 않아도 찾는다
    static func decoMasks(kind: String, pattern: String) -> [(image: UIImage, scale: Double)] {
        guard let directory, let files = try? FileManager.default.contentsOfDirectory(atPath: directory.path) else { return [] }
        let prefix = "deco-\(kind)-\(pattern)-"
        return files.sorted().compactMap { file in
            guard file.hasPrefix(prefix), file.hasSuffix(".png"), let scale = Double(file.dropFirst(prefix.count).dropLast(4)),
                  let image = image(String(file.dropLast(4)))?.cgImage else { return nil }
            return (UIImage(cgImage: image, scale: 3, orientation: .up), scale / 100)
        }
    }
}

extension EnvironmentValues {
    @Entry var widgetFamilyOverride: WidgetFamily?
}

/// 위젯 크기. widgetFamily는 위젯 밖에서 정할 수 없어서, 홍보 이미지를 뽑을 때는 widgetFamilyOverride로 넘긴다
@propertyWrapper
struct Family: DynamicProperty {
    @Environment(\.widgetFamily) private var actual
    @Environment(\.widgetFamilyOverride) private var override

    var wrappedValue: WidgetFamily { override ?? actual }
}

extension Image {
    /// 홈 화면을 한 가지 색으로 물들여도 캐릭터 그림은 제 색으로 둔다
    @ViewBuilder
    func keepsColor() -> some View {
        if #available(iOS 18.0, *) {
            self.widgetAccentedRenderingMode(.fullColor)
        } else {
            self
        }
    }
}

/// 캐릭터와 손그림 아이콘은 테두리가 먹색이라 어두운 카드 위에서는 윤곽이 묻힌다. 어두운 화면에서만 뒤에 살구색을 깐다
struct DarkBackdrop<S: Shape>: ViewModifier {
    @Environment(\.colorScheme) private var colorScheme
    let shape: S

    func body(content: Content) -> some View {
        content.background { if colorScheme == .dark { shape.fill(Color.cream) } }
    }
}

extension View {
    func darkBackdrop(_ shape: some Shape = Circle()) -> some View {
        modifier(DarkBackdrop(shape: shape))
    }
}

/// 받침이 있으면 first, 없으면 second를 붙인다. 한글로 끝나지 않으면 first를 붙인다
func josa(_ word: String, _ first: String, _ second: String) -> String {
    guard let last = word.unicodeScalars.last, (0xac00...0xd7a3).contains(last.value) else { return word + first }
    return word + ((last.value - 0xac00) % 28 == 0 ? second : first)
}

extension View {
    /// 위젯 바탕을 카드색으로 깔고, 누르면 앱의 path 화면을 연다(threadofdestiny://open?path=…)
    func widgetCard(opens path: String) -> some View {
        containerBackground(Color.card, for: .widget).widgetURL(appLink(path))
    }
}

/// 앱의 path 화면을 여는 주소(threadofdestiny://open?path=…). 앱의 WebShell.open(url:)이 받는다
func appLink(_ path: String) -> URL {
    var components = URLComponents()
    components.scheme = "threadofdestiny"
    components.host = "open"
    components.queryItems = [URLQueryItem(name: "path", value: path)]
    return components.url ?? URL(string: "threadofdestiny://open")!
}

/// 위젯 안쪽 여백. 위젯을 나란히 놓았을 때 이름표와 맨 아랫줄의 높이가 맞게 모든 위젯이 같이 쓴다
enum WidgetInsets {
    static let top: CGFloat = 14
    static let side: CGFloat = 15
    static let bottom: CGFloat = 13
    static let content = EdgeInsets(top: top, leading: side, bottom: bottom, trailing: side)
}

/// 위젯 맨 위의 작은 이름표
struct WidgetLabel: View {
    let text: String
    var symbol: String?

    var body: some View {
        HStack(spacing: 4) {
            if let symbol {
                Image(systemName: symbol).font(.system(size: 10, weight: .semibold))
            }
            Text(text).font(.hand(13))
        }
        .foregroundStyle(Color.muted)
        .lineLimit(1)
    }
}

/// 요약을 못 받았을 때 위젯에 띄우는 안내
struct WidgetNotice: View {
    let content: WidgetContent
    var title: String

    private var message: String {
        switch content {
        case .signedOut: "앱을 열어 로그인하면 보여요"
        case .unlinked: "상대와 이어지면 보여요"
        default: "잠시 뒤에 다시 보여 줄게요"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            WidgetLabel(text: title)
            Spacer(minLength: 0)
            ThreadLine(left: .thread, right: .thread, leftFilled: true, rightFilled: true)
                .frame(height: 26)
            Text(message)
                .font(.hand(15))
                .foregroundStyle(Color.ink)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(WidgetInsets.content)
    }
}

/// 두 점을 잇는 실. 웹 ThreadMark의 THREAD_PATH와 같은 모양이다. 쓰지 않은 쪽은 점을 비우고 실을 흐리게 한다
struct ThreadLine: View {
    let left: Color
    let right: Color
    var leftFilled = true
    var rightFilled = true

    var body: some View {
        Canvas { context, size in
            let sx = size.width / 160, sy = size.height / 40
            func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * sx, y: y * sy) }
            var path = Path()
            path.move(to: point(12, 20))
            path.addCurve(to: point(80, 20), control1: point(40, 4), control2: point(60, 36))
            path.addCurve(to: point(148, 20), control1: point(100, 4), control2: point(120, 4))
            let from = leftFilled ? left : Color.faintLine, to = rightFilled ? right : Color.faintLine
            context.stroke(path, with: .linearGradient(Gradient(colors: [from, to]), startPoint: point(12, 20), endPoint: point(148, 20)),
                           style: StrokeStyle(lineWidth: 2, lineCap: .round))
            for (x, color, filled) in [(12.0, left, leftFilled), (148.0, right, rightFilled)] {
                let dot = Path(ellipseIn: CGRect(x: x * sx - 5, y: 20 * sy - 5, width: 10, height: 10))
                context.fill(dot, with: .color(filled ? color : Color.card))
                context.stroke(dot, with: .color(color), lineWidth: 1.5)
            }
        }
    }
}

/// 사람 색 테두리를 두른 캐릭터 얼굴. 그림이 아직 없으면 색 동그라미만 그린다
struct PersonFace: View {
    /// mine 또는 partner
    let who: String
    let color: Color
    var size: CGFloat = 26

    var body: some View {
        ZStack {
            Circle().fill(Color.cream)
            if let image = WidgetAssets.image("\(who)-head") {
                Image(uiImage: image).resizable().keepsColor().scaledToFit().padding(size * 0.06)
            } else {
                Circle().fill(color.opacity(0.35))
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().strokeBorder(color, lineWidth: max(2, size * 0.07)))
    }
}
