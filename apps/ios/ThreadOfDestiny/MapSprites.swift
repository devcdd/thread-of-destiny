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
        let key: String
        let frames: [UIImage]
        /// 지도 좌표에 놓일 곳. 그림 크기에 대한 비율이다
        let anchor: CGPoint
        /// 한 장을 보여 주는 초
        let interval: Double
        /// 뜰 때마다 새로 매기는 번호. 같은 key를 다시 떠도 지도 SDK의 스타일 이름이 겹치지 않게 붙인다
        let serial: Int
        /// 사진을 받지 못해 그 자리를 비우고 뜬 그림이다. 조금 뒤에 다시 떠서 바꾼다
        let isMissingImage: Bool

        init(key: String, frames: [UIImage], anchor: CGPoint, interval: Double, serial: Int, isMissingImage: Bool) {
            self.key = key
            self.frames = frames
            self.anchor = anchor
            self.interval = interval
            self.serial = serial
            self.isMissingImage = isMissingImage
        }
    }

    private enum Outcome {
        case drawn(Sprite)
        /// 웹 스타일시트를 받지 못한 문서라서 뜨지 않았다
        case unstyled
        case failed
    }

    // 한 바퀴를 앞의 빠르기(장/초)부터 떠 보고 maxFrames장을 넘으면 다음 빠르기로 뜬다. 둘 다 60Hz 화면의 2칸, 3칸마다 장이 바뀌어 고르게 보인다.
    private static let frameRates = [30, 20]
    private static let maxFrames = 72
    // 수단 그림의 조각들은 길이가 다른 애니메이션이 같이 돌아서, 이 안에서 조각마다 정수 바퀴를 도는 길이를 골라 한 바퀴로 뜬다.
    private static let longestLoop = 4.0
    // box-shadow와 drop-shadow는 요소의 상자 밖으로 번져서 그만큼 넉넉히 뜬다.
    private static let padding = 10.0
    private static let canvas: CGFloat = 2000
    // 지도 SDK는 기본 poiScale(.regular)에서 그림을 1.5배로 키워 그린다.
    private static let poiScale = 1.5
    // 사진을 받지 못했거나 스타일시트 없이 열린 문서를 다시 떠 보는 간격(초). 끝에 닿으면 마지막 간격으로 계속한다.
    private static let retryDelays: [Double] = [2, 5, 15, 30, 60]

    /// 그림을 하나 다 떴을 때 부른다
    var onRender: (() -> Void)?

    private let webView: WKWebView
    private var headKey = ""
    private var generation = 0
    private var serial = 0
    private var isLoaded = false
    private var isRendering = false
    /// 지금 뜨고 있는 그림. 문서가 바뀌어 결과를 버릴 그림이면 nil이다
    private var rendering: Ref?
    private var sprites: [String: Sprite] = [:]
    private var queue: [Ref] = []
    /// 곧 쓸 그림. queue를 다 뜬 다음에 뜬다
    private var upcoming: [Ref] = []
    /// 다시 뜰 그림의 key와 몇 번째 다시 뜨기인지
    private var retries: [String: (ref: Ref, attempt: Int)] = [:]
    private var unstyledCount = 0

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
        retries = [:]
        unstyledCount = 0
        // 뜨던 그림은 앞 문서로 그린 것이라 버리고 새 문서로 다시 뜬다.
        if let rendering { queue.insert(rendering, at: 0) }
        rendering = nil
        webView.loadHTMLString(html, baseURL: AppConfig.baseURL)
    }

    /// 떠 둔 그림을 준다. 없으면 뜰 차례에 넣고 nil을 준다
    func sprite(_ ref: Ref) -> Sprite? {
        if let sprite = sprites[ref.key] { return sprite }
        upcoming.removeAll { $0.key == ref.key }
        // 뜨는 동안에도 소식마다 같은 그림을 찾아서, 뜨고 있는 그림은 다시 넣지 않는다.
        if !isPending(ref.key) { queue.append(ref) }
        pump()
        return nil
    }

    /// 떠 둔 그림만 찾고, 없어도 뜰 차례에 넣지 않는다
    func cached(_ key: String) -> Sprite? {
        sprites[key]
    }

    /// 곧 쓸 그림을 지금 쓰는 그림을 다 뜬 다음에 미리 떠 둔다. 쓸 때가 되면 기다리지 않고 바로 바뀐다
    func prefetch(_ refs: [Ref]) {
        for ref in refs where sprites[ref.key] == nil && !isPending(ref.key) && !upcoming.contains(where: { $0.key == ref.key }) {
            upcoming.append(ref)
        }
        pump()
    }

    /// 지금 쓰는 그림만 남기고, 뜰 차례였어도 이제 쓰지 않는 것은 뜨지 않는다. spare는 이미 떴으면 남기지만 새로 뜨지는 않는다
    func retain(_ keys: Set<String>, spare: Set<String> = []) {
        sprites = sprites.filter { keys.contains($0.key) || spare.contains($0.key) }
        queue.removeAll { !keys.contains($0.key) }
        upcoming.removeAll { !keys.contains($0.key) }
        retries = retries.filter { keys.contains($0.key) }
    }

    private func isPending(_ key: String) -> Bool {
        key == rendering?.key || queue.contains { $0.key == key }
    }

    private func pump() {
        guard isLoaded, !isRendering else { return }
        let ref: Ref
        if !queue.isEmpty {
            ref = queue.removeFirst()
        } else if !upcoming.isEmpty {
            ref = upcoming.removeFirst()
        } else {
            return
        }
        let generation = generation
        isRendering = true
        rendering = ref
        Task {
            let outcome = await render(ref)
            isRendering = false
            rendering = nil
            if generation == self.generation {
                switch outcome {
                case let .drawn(sprite):
                    unstyledCount = 0
                    sprites[ref.key] = sprite
                    if sprite.isMissingImage { retry(ref) } else { retries[ref.key] = nil }
                    onRender?()
                case .unstyled:
                    // 웹과 딴판인 그림이 앱을 다시 켤 때까지 남지 않게, 뜨지 않고 기다렸다가 문서를 다시 열어 스타일시트를 새로 받는다.
                    queue.insert(ref, at: 0)
                    reopen(after: Self.retryDelays[min(unstyledCount, Self.retryDelays.count - 1)])
                    unstyledCount += 1
                case .failed:
                    // 웹 프로세스가 뜨는 도중에 죽으면 여기로 온다. 핀처럼 소식이 자주 오지 않는 마커도 다시 뜨게 한다.
                    retry(ref)
                }
            }
            pump()
        }
    }

    /// 사진 없이 뜬 그림은 그대로 보여 주다가 조금 뒤에 다시 떠서 바꾼다. 잠깐 끊긴 통신 때문에 빈 사진이 앱을 다시 켤 때까지 남지 않게 한다.
    /// 뜨지 못한 그림도 같은 간격으로 다시 뜬다
    private func retry(_ ref: Ref) {
        let attempt = (retries[ref.key]?.attempt ?? 0) + 1
        retries[ref.key] = (ref, attempt)
        let generation = generation
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.retryDelays[min(attempt, Self.retryDelays.count) - 1]) { [weak self] in
            MainActor.assumeIsolated {
                guard let self, generation == self.generation, let retry = self.retries[ref.key], retry.attempt == attempt else { return }
                if !self.isPending(ref.key) { self.queue.append(retry.ref) }
                self.pump()
            }
        }
    }

    /// 같은 문서를 다시 연다. 떠 둔 그림은 그대로 쓴다
    private func reopen(after delay: Double = 0) {
        guard !headKey.isEmpty else { return }
        isLoaded = false
        let generation = generation
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            MainActor.assumeIsolated {
                guard let self, generation == self.generation else { return }
                self.webView.loadHTMLString(self.headKey, baseURL: AppConfig.baseURL)
            }
        }
    }

    private func render(_ ref: Ref) async -> Outcome {
        let arguments: [String: Any] = ["html": ref.html, "rates": Self.frameRates, "maxFrames": Self.maxFrames, "longest": Self.longestLoop, "padding": Self.padding, "limit": Double(Self.canvas)]
        guard let result = try? await webView.callAsyncJavaScript(
            "return await renderSprite(html, rates, maxFrames, longest, padding, limit)", arguments: arguments, contentWorld: .page) as? [String: Any] else { return .failed }
        if result["unstyled"] as? Bool == true { return .unstyled }
        guard let count = result["count"] as? Int, let columns = result["columns"] as? Int, count > 0, columns > 0,
              let cellWidth = result["cellWidth"] as? Double, let cellHeight = result["cellHeight"] as? Double,
              let anchorX = result["anchorX"] as? Double, let anchorY = result["anchorY"] as? Double else { return .failed }
        let rows = (count + columns - 1) / columns
        let configuration = WKSnapshotConfiguration()
        configuration.rect = CGRect(x: 0, y: 0, width: cellWidth * Double(min(count, columns)), height: cellHeight * Double(rows))
        configuration.afterScreenUpdates = false
        // 지도 SDK가 키워 그리는 만큼 작은 배율로 떠야 웹과 같은 크기로 보인다. 처음부터 그 배율로 떠서 장마다 다시 그리지 않고 잘라 쓰기만 한다.
        configuration.snapshotWidth = NSNumber(value: configuration.rect.width / Self.poiScale)
        guard let sheet = try? await webView.takeSnapshot(configuration: configuration), let cgSheet = sheet.cgImage else { return .failed }
        let pixels = CGFloat(cgSheet.width) / configuration.rect.width
        let cell = CGSize(width: cellWidth, height: cellHeight)
        let frames = (0..<count).compactMap { index -> UIImage? in
            let origin = CGPoint(x: Double(index % columns) * cellWidth, y: Double(index / columns) * cellHeight)
            let crop = CGRect(origin: origin, size: cell).applying(CGAffineTransform(scaleX: pixels, y: pixels)).integral
            return cgSheet.cropping(to: crop).map { UIImage(cgImage: $0, scale: pixels, orientation: .up) }
        }
        guard frames.count == count else { return .failed }
        serial += 1
        return .drawn(Sprite(
            key: ref.key, frames: frames, anchor: CGPoint(x: anchorX, y: anchorY), interval: result["interval"] as? Double ?? 0,
            serial: serial, isMissingImage: result["isMissingImage"] as? Bool ?? false))
    }

    private static func escape(_ text: String) -> String {
        text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "\"", with: "&quot;").replacingOccurrences(of: "<", with: "&lt;")
    }

    // 마커 HTML의 맨 바깥은 크기 없는 상자이고, 그 자리가 지도 좌표에 놓인다. 웹 지도의 마커와 같은 자리에서 재도록 웹이 그렇게 감싸 보낸다.
    // 애니메이션은 멈춰 두고 시각을 옮겨 가며 한 장씩 늘어놓아서, 한 번 뜬 그림을 칸마다 잘라 쓴다.
    // 조각마다 길이가 다른 애니메이션은 한 바퀴 안에 정수 바퀴를 돌도록 조금씩 빠르기를 바꿔서, 마지막 장에서 첫 장으로 넘어갈 때 튀지 않는다.
    // Android 앱의 map_sprites.js가 같은 코드다. 한쪽을 고치면 다른 쪽도 고친다.
    private static let script = #"""
    const settle = async element => {
      const loads = [];
      for (const node of element.querySelectorAll("*")) {
        const text = [...node.childNodes].filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join("").trim();
        if (text) loads.push(document.fonts.load(getComputedStyle(node).font, text).catch(() => {}));
      }
      const images = [...element.querySelectorAll("img")];
      for (const image of images) loads.push(image.decode().catch(() => {}));
      // 사진 주소가 답하지 않아도 다른 마커까지 기다리게 하지 않는다.
      await Promise.race([Promise.all(loads).then(() => document.fonts.ready), new Promise(resolve => setTimeout(resolve, 5000))]);
      // 받지 못한 사진은 깨진 그림 표시가 찍히지 않게 숨기고, 앱이 조금 뒤에 다시 뜬다.
      const missing = images.filter(image => !image.complete || !image.naturalWidth);
      for (const image of missing) image.style.visibility = "hidden";
      return missing.length === 0;
    };
    const timingOf = animation => {
      const timing = animation.effect.getTiming();
      const computed = animation.effect.getComputedTiming();
      return {
        loop: computed.duration * (String(timing.direction).includes("alternate") ? 2 : 1),
        delay: Number(timing.delay) || 0,
        isEndless: computed.iterations === Infinity,
        end: computed.endTime,
      };
    };
    // 한 바퀴(period) 안에서 time만큼 지난 모습으로 멈춘다. 늦게 시작하는 조각(animation-delay)도 웹에서 한참 돌던 때처럼 맞춘다.
    const seek = (cell, time, period) => cell.getAnimations({ subtree: true }).forEach(animation => {
      animation.pause();
      const { loop, delay, isEndless, end } = timingOf(animation);
      if (!isEndless || !(loop > 0 && Number.isFinite(loop)) || !period) {
        animation.currentTime = isEndless ? 0 : end;
        return;
      }
      const rate = (Math.max(1, Math.round(period / loop)) * loop) / period;
      const active = (((time * rate - delay) % loop) + loop) % loop;
      animation.currentTime = delay + active + (delay < 0 ? Math.ceil(-delay / loop) * loop : 0);
    });
    // 100ms씩 늘려 가며 조각마다 정수 바퀴를 돌 때 빠르기가 7%보다 덜 바뀌는 가장 짧은 길이를 고르고, 없으면 가장 덜 바뀌는 길이를 쓴다.
    const periodOf = (loops, longest) => {
      let best = { period: 0, error: Infinity };
      for (let period = 100; loops.length && period <= longest; period += 100) {
        const error = Math.max(...loops.map(loop => Math.abs((Math.max(1, Math.round(period / loop)) * loop) / period - 1)));
        if (error <= 0.07) return period;
        if (error < best.error) best = { period, error };
      }
      return best.period;
    };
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
    window.renderSprite = async (html, rates, maxFrames, longest, padding, limit) => {
      // 스타일시트를 받지 못한 문서로 뜨면 웹과 딴판인 그림이 남는다.
      if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => !link.sheet)) return { unstyled: true };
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
      const hasImages = await settle(probe);
      const loops = probe.getAnimations({ subtree: true }).map(timingOf).filter(timing => timing.isEndless && timing.loop > 0 && Number.isFinite(timing.loop)).map(timing => timing.loop);
      const period = periodOf(loops, longest * 1000);
      const rate = rates.find(candidate => Math.round((period / 1000) * candidate) <= maxFrames) ?? rates[rates.length - 1];
      let count = period ? Math.max(1, Math.round((period / 1000) * rate)) : 1;
      let box = null;
      for (let index = 0; index < count; index++) {
        seek(probe, (period * index) / count, period);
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
        seek(cell, (period * index) / count, period);
        cells.push(cell);
      }
      const loaded = await Promise.all(cells.map(settle));
      return {
        count, columns, cellWidth, cellHeight, anchorX: -left / cellWidth, anchorY: -top / cellHeight,
        interval: period ? period / count / 1000 : 0, isMissingImage: !hasImages || loaded.includes(false),
      };
    };
    """#
}

extension MapSprites: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isLoaded = true
        pump()
    }

    // 화면에 없는 이 웹뷰는 메모리가 모자라면 먼저 죽는데, 다시 열지 않으면 그 뒤로 새 그림을 하나도 뜨지 못한다.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        reopen()
    }
}
