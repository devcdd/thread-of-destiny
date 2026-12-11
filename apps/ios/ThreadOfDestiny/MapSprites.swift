import UIKit
import WebKit

/// 웹이 보낸 마커 HTML을 화면에 없는 웹뷰에서 웹과 같은 CSS와 글꼴로 그려서 지도 SDK에 넣을 그림으로 뜬다.
/// CSS 애니메이션이 있으면 한 바퀴를 여러 장으로 떠서 NativeMap이 차례로 바꿔 보여 준다.
@MainActor
final class MapSprites: NSObject {
    struct Ref {
        let key: String
        let html: String

        init?(_ raw: Any?) {
            guard let raw = raw as? [String: Any], let key = raw["key"] as? String, let html = raw["html"] as? String else { return nil }
            self.key = key
            self.html = html
        }
    }

    final class Sprite {
        let frames: [UIImage]
        /// 지도 좌표에 놓일 곳. 그림 크기에 대한 비율이다
        let anchor: CGPoint
        /// 한 장을 보여 주는 초
        let interval: Double
        /// 웹 문서(head)가 바뀌면 같은 key라도 새로 떠서, 지도 SDK의 스타일 이름이 겹치지 않게 붙인다
        let generation: Int

        init(frames: [UIImage], anchor: CGPoint, interval: Double, generation: Int) {
            self.frames = frames
            self.anchor = anchor
            self.interval = interval
            self.generation = generation
        }
    }

    private static let framesPerSecond = 20
    // 수단 그림의 조각들은 길이가 다른 애니메이션이 같이 돌아서, 한 바퀴가 이보다 길면 가장 긴 것 한 바퀴만 뜬다.
    private static let longestLoop = 4.0
    // box-shadow와 drop-shadow는 요소의 상자 밖으로 번져서 그만큼 넉넉히 뜬다.
    private static let padding = 10.0
    private static let canvas: CGFloat = 2000

    /// 그림을 하나 다 떴을 때 부른다
    var onRender: (() -> Void)?

    private let webView: WKWebView
    private var headKey = ""
    private var generation = 0
    private var isLoaded = false
    private var isRendering = false
    private var sprites: [String: Sprite] = [:]
    private var queue: [Ref] = []

    override init() {
        let configuration = WKWebViewConfiguration()
        // 프로필 사진이 로그인한 사람에게만 열려도 받을 수 있게 앱 웹뷰와 같은 쿠키를 쓴다.
        configuration.websiteDataStore = .default()
        // 화면에 붙이지 않은 웹뷰도 takeSnapshot은 웹 프로세스에서 새로 그려서 뜰 수 있다. 화면에 붙인 채 가리면 오히려 빈 그림이 나온다.
        webView = WKWebView(frame: CGRect(x: 0, y: 0, width: Self.canvas, height: Self.canvas), configuration: configuration)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        super.init()
        webView.navigationDelegate = self
    }

    /// 앱 웹 문서의 스타일시트와 html 속성(테마, 글꼴)을 받아 같은 모습으로 그릴 문서를 연다. 바뀌면 떠 둔 그림을 다 버린다
    func setHead(_ message: [String: Any]) {
        let links = (message["links"] as? [String] ?? []).map { "<link rel=\"stylesheet\" href=\"\(Self.escape($0))\">" }
        let styles = (message["styles"] as? [String] ?? []).map { "<style>\($0.replacingOccurrences(of: "</style", with: "<\\/style"))</style>" }
        let root = (message["root"] as? [String: String] ?? [:]).sorted { $0.key < $1.key }.map { " \($0.key)=\"\(Self.escape($0.value))\"" }.joined()
        let html = """
        <!doctype html><html\(root)><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="sprite-dark" content="\(message["dark"] as? Bool ?? false)">
        \(links.joined())\(styles.joined())
        <style>html, body { background: transparent !important; margin: 0; } #sprite-root > div { position: absolute; }</style>
        </head><body><div id="sprite-root"></div><script>\(Self.script)</script></body></html>
        """
        guard html != headKey else { return }
        headKey = html
        generation += 1
        isLoaded = false
        sprites = [:]
        webView.loadHTMLString(html, baseURL: AppConfig.baseURL)
    }

    /// 떠 둔 그림을 준다. 없으면 뜰 차례에 넣고 nil을 준다
    func sprite(_ ref: Ref) -> Sprite? {
        if let sprite = sprites[ref.key] { return sprite }
        if !queue.contains(where: { $0.key == ref.key }) { queue.append(ref) }
        pump()
        return nil
    }

    /// 지금 쓰는 그림만 남기고, 뜰 차례였어도 이제 쓰지 않는 것은 뜨지 않는다
    func retain(_ keys: Set<String>) {
        sprites = sprites.filter { keys.contains($0.key) }
        queue.removeAll { !keys.contains($0.key) }
    }

    private func pump() {
        guard isLoaded, !isRendering, !queue.isEmpty else { return }
        let ref = queue.removeFirst()
        let generation = generation
        isRendering = true
        Task {
            let sprite = await render(ref, generation: generation)
            isRendering = false
            if let sprite, generation == self.generation {
                sprites[ref.key] = sprite
                onRender?()
            }
            pump()
        }
    }

    private func render(_ ref: Ref, generation: Int) async -> Sprite? {
        let arguments: [String: Any] = ["html": ref.html, "fps": Self.framesPerSecond, "longest": Self.longestLoop, "padding": Self.padding, "limit": Double(Self.canvas)]
        guard let result = try? await webView.callAsyncJavaScript("return await renderSprite(html, fps, longest, padding, limit)", arguments: arguments, contentWorld: .page) as? [String: Any],
              let count = result["count"] as? Int, let columns = result["columns"] as? Int, count > 0, columns > 0,
              let cellWidth = result["cellWidth"] as? Double, let cellHeight = result["cellHeight"] as? Double,
              let anchorX = result["anchorX"] as? Double, let anchorY = result["anchorY"] as? Double else { return nil }
        let rows = (count + columns - 1) / columns
        let configuration = WKSnapshotConfiguration()
        configuration.rect = CGRect(x: 0, y: 0, width: cellWidth * Double(min(count, columns)), height: cellHeight * Double(rows))
        configuration.afterScreenUpdates = false
        guard let sheet = try? await webView.takeSnapshot(configuration: configuration), let cgSheet = sheet.cgImage else { return nil }
        let pixels = CGFloat(cgSheet.width) / configuration.rect.width
        let cell = CGSize(width: cellWidth, height: cellHeight)
        // 지도 SDK는 기본 poiScale(.regular)에서 그림을 1.5배로 키워 그려서, 그만큼 작은 배율로 다시 그려 둬야 웹과 같은 크기로 보인다.
        let format = UIGraphicsImageRendererFormat.preferred()
        format.scale /= 1.5
        let renderer = UIGraphicsImageRenderer(size: cell, format: format)
        let frames = (0..<count).compactMap { index -> UIImage? in
            let origin = CGPoint(x: Double(index % columns) * cellWidth, y: Double(index / columns) * cellHeight)
            let crop = CGRect(origin: origin, size: cell).applying(CGAffineTransform(scaleX: pixels, y: pixels)).integral
            guard let piece = cgSheet.cropping(to: crop) else { return nil }
            return renderer.image { _ in UIImage(cgImage: piece).draw(in: CGRect(origin: .zero, size: cell)) }
        }
        guard frames.count == count else { return nil }
        return Sprite(frames: frames, anchor: CGPoint(x: anchorX, y: anchorY), interval: result["interval"] as? Double ?? 0, generation: generation)
    }

    private static func escape(_ text: String) -> String {
        text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "\"", with: "&quot;").replacingOccurrences(of: "<", with: "&lt;")
    }

    // 마커 HTML의 맨 바깥은 크기 없는 상자이고, 그 자리가 지도 좌표에 놓인다. 웹 지도의 마커와 같은 자리에서 재도록 웹이 그렇게 감싸 보낸다.
    // 애니메이션은 멈춰 두고 시각을 옮겨 가며 한 장씩 늘어놓아서, 한 번 뜬 그림을 칸마다 잘라 쓴다.
    private static let script = #"""
    const settle = async element => {
      const loads = [];
      for (const node of element.querySelectorAll("*")) {
        const text = [...node.childNodes].filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join("").trim();
        if (text) loads.push(document.fonts.load(getComputedStyle(node).font, text).catch(() => {}));
      }
      for (const image of element.querySelectorAll("img")) loads.push(image.decode().catch(() => {}));
      await Promise.all(loads);
      await document.fonts.ready;
    };
    const seek = (cell, time) => cell.getAnimations({ subtree: true }).forEach(animation => {
      animation.pause();
      animation.currentTime = time;
    });
    const measure = cell => {
      const base = cell.getBoundingClientRect();
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const node of cell.querySelectorAll("*")) {
        if (node.hasAttribute("data-sprite-skip")) continue;
        const box = node.getBoundingClientRect();
        if (!box.width && !box.height) continue;
        left = Math.min(left, box.left - base.left);
        top = Math.min(top, box.top - base.top);
        right = Math.max(right, box.right - base.left);
        bottom = Math.max(bottom, box.bottom - base.top);
      }
      return left === Infinity ? { left: 0, top: 0, right: 1, bottom: 1 } : { left, top, right, bottom };
    };
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    window.renderSprite = async (html, fps, longest, padding, limit) => {
      const root = document.getElementById("sprite-root");
      root.replaceChildren();
      const make = (x, y) => {
        const cell = document.createElement("div");
        cell.style.left = `${x}px`;
        cell.style.top = `${y}px`;
        cell.innerHTML = html;
        root.append(cell);
        return cell;
      };
      const probe = make(limit / 2, limit / 2);
      await settle(probe);
      const loops = probe.getAnimations({ subtree: true }).map(animation => {
        const timing = animation.effect.getComputedTiming();
        return Math.round(timing.duration * (String(animation.effect.getTiming().direction).includes("alternate") ? 2 : 1));
      }).filter(loop => loop > 0 && Number.isFinite(loop));
      let period = 0;
      if (loops.length) {
        const whole = loops.reduce((a, b) => (a * b) / gcd(a, b));
        period = whole <= longest * 1000 ? whole : Math.max(...loops);
      }
      let count = period ? Math.max(1, Math.round((period / 1000) * fps)) : 1;
      let box = null;
      for (let index = 0; index < count; index++) {
        seek(probe, (period * index) / count);
        const next = measure(probe);
        box = box ? { left: Math.min(box.left, next.left), top: Math.min(box.top, next.top), right: Math.max(box.right, next.right), bottom: Math.max(box.bottom, next.bottom) } : next;
      }
      probe.remove();
      const left = Math.floor(box.left - padding), top = Math.floor(box.top - padding);
      const cellWidth = Math.ceil(box.right + padding) - left, cellHeight = Math.ceil(box.bottom + padding) - top;
      const columns = Math.max(1, Math.floor(limit / cellWidth));
      count = Math.min(count, columns * Math.max(1, Math.floor(limit / cellHeight)));
      const cells = [];
      for (let index = 0; index < count; index++) {
        const cell = make((index % columns) * cellWidth - left, Math.floor(index / columns) * cellHeight - top);
        seek(cell, (period * index) / count);
        cells.push(cell);
      }
      await Promise.all(cells.map(settle));
      return { count, columns, cellWidth, cellHeight, anchorX: -left / cellWidth, anchorY: -top / cellHeight, interval: period ? period / count / 1000 : 0 };
    };
    """#
}

extension MapSprites: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isLoaded = true
        pump()
    }
}
