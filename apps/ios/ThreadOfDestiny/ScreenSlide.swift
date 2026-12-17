import UIKit

/// 화면이 옆으로 들어오고 나가는 움직임을 앱이 직접 그린다.
/// WKWebView는 웹이 옮기는 화면을 60Hz로만 그려서, 움직이는 것은 앱이 맡고 웹은 그 안이나 밑의 화면만 바꾼다.
/// 나갈 때는 지금 화면을 그림으로 떠서 탭바까지 덮고 그 그림을 뺀다. 들어올 때는 앞 화면의 그림을 밑에 깔고 웹뷰를 통째로 밀어 넣는다.
/// 밑에 깔린 쪽은 iOS처럼 덜 움직이며 따라간다
final class ScreenSlideController: UIViewController, UIGestureRecognizerDelegate {
    private let shell: WebShell
    let tabs: ShellTabBarController
    /// 탭바와 웹뷰가 같이 들어 있다
    private let stage = UIView()
    private let edgePan = UIScreenEdgePanGestureRecognizer()
    private var exit: Exit?
    private var entrance: Entrance?
    private var dragLink: CADisplayLink?

    /// 지금 화면이 오른쪽으로 빠지는 한 번
    private final class Exit {
        let cover: UIView
        /// 웹이 앞 화면을 밑에 깔았는지. 깔지 못했으면 빼던 것을 제자리로 돌린다
        let held: Task<Bool, Never>
        var isSettling = false

        init(cover: UIView, held: Task<Bool, Never>) {
            self.cover = cover
            self.held = held
        }
    }

    /// 새 화면이 오른쪽에서 들어오는 한 번
    private final class Entrance {
        let under: UIView
        let edge: UIView
        var isDone = false

        init(under: UIView, edge: UIView) {
            self.under = under
            self.edge = edge
        }
    }

    init(shell: WebShell) {
        self.shell = shell
        tabs = ShellTabBarController(shell: shell)
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not supported")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        shell.slideHost = self
        view.backgroundColor = .paper
        stage.frame = view.bounds
        stage.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(stage)
        addChild(tabs)
        tabs.view.frame = stage.bounds
        tabs.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        stage.addSubview(tabs.view)
        tabs.didMove(toParent: self)

        edgePan.edges = .left
        edgePan.delegate = self
        edgePan.addTarget(self, action: #selector(handlePan))
        view.addGestureRecognizer(edgePan)
    }

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        // 들어오는 중에 뜬 그림에는 덜 들어온 화면이 찍혀서 그동안은 밀지 않는다.
        shell.allowsSwipeBack && exit == nil && entrance == nil
    }

    // 웹의 스크롤이 같은 손짓으로 같이 움직이지 않게, 끝에서 시작한 밀기인지 가려질 때까지 다른 끌기를 기다리게 한다.
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy otherGestureRecognizer: UIGestureRecognizer) -> Bool {
        shell.allowsSwipeBack && otherGestureRecognizer is UIPanGestureRecognizer
    }

    @objc private func handlePan(_ recognizer: UIScreenEdgePanGestureRecognizer) {
        switch recognizer.state {
        case .began:
            if beginExit() { startDragLink() } else { cancelPan() }
        case .changed:
            followFinger()
        case .ended:
            stopDragLink()
            let velocity = recognizer.velocity(in: view).x / 1000
            Task { await finishExit(velocity: velocity, isCancelled: false) }
        case .cancelled, .failed:
            stopDragLink()
            Task { await finishExit(velocity: 0, isCancelled: true) }
        default:
            break
        }
    }

    /// 웹의 뒤로 가기 버튼이 부른다(slideBack 메시지). 밀어서 돌아갈 때 손을 뗀 뒤와 같은 움직임으로 지금 화면을 뺀다.
    /// 앱이 맡지 못하면 false를 돌려주고, 웹이 움직임 없이 돌아간다
    func slideBack() async -> Bool {
        // 들어오는 중에 눌렀으면 마저 들어온 것으로 치고 거기서부터 뺀다.
        if let entrance { end(entrance) }
        guard exit == nil, beginExit() else { return false }
        return await finishExit(velocity: 0, isCancelled: false, isForced: true)
    }

    /// 웹이 새 화면을 쌓고 부른다(slideIn 메시지). 웹은 답을 받을 때까지 앞 화면을 그대로 보여 주고 있어서 그 모습을 그림으로 뜬다.
    func slideIn() async -> Bool {
        if let entrance { end(entrance) }
        guard exit == nil, view.window != nil, let under = stage.snapshotView(afterScreenUpdates: false) else { return false }
        let width = view.bounds.width
        under.frame = view.bounds
        view.insertSubview(under, belowSubview: stage)
        stage.transform = CGAffineTransform(translationX: width, y: 0)
        let entrance = Entrance(under: under, edge: Self.addEdge(to: stage))
        self.entrance = entrance
        // 새 화면에서 탭바가 내려가는 것은 화면 밖에서 끝나게 움직임 없이 바꾼다.
        shell.isSliding = true
        // 웹이 새 화면으로 바꿔 그렸다고 답한 뒤에 밀어 넣는다. 먼저 움직이면 앞 화면이 한 번 더 들어오는 것처럼 보인다.
        _ = await shell.slideIn(timeout: 0.4)
        if !entrance.isDone {
            await glide([(stage, 0), (under, -width * SlideMotion.underShift)], duration: SlideMotion.slide)
        }
        end(entrance)
        return true
    }

    private func end(_ entrance: Entrance) {
        guard !entrance.isDone else { return }
        entrance.isDone = true
        stage.layer.removeAnimation(forKey: Self.glideKey)
        entrance.under.layer.removeAnimation(forKey: Self.glideKey)
        stage.transform = .identity
        entrance.under.removeFromSuperview()
        entrance.edge.removeFromSuperview()
        stage.layer.shadowOpacity = 0
        self.entrance = nil
        shell.isSliding = false
    }

    private func beginExit() -> Bool {
        guard let cover = stage.snapshotView(afterScreenUpdates: false) else { return false }
        cover.frame = view.bounds
        _ = Self.addEdge(to: cover)
        view.addSubview(cover)
        shell.isSliding = true
        let shell = shell
        let exit = Exit(cover: cover, held: Task { await shell.swipeBack("begin", timeout: 0.3) })
        self.exit = exit
        place(exit, x: 0)
        Task {
            // 웹이 앞 화면을 깔지 못하면 밑에 같은 화면이 그대로 보여서 더 밀지 않는다.
            if await exit.held.value == false, self.exit === exit, !exit.isSettling { self.cancelPan() }
        }
        return true
    }

    private func cancelPan() {
        edgePan.isEnabled = false
        edgePan.isEnabled = true
    }

    private func place(_ exit: Exit, x: CGFloat) {
        exit.cover.transform = CGAffineTransform(translationX: x, y: 0)
        stage.transform = CGAffineTransform(translationX: (x - view.bounds.width) * SlideMotion.underShift, y: 0)
    }

    @objc private func followFinger() {
        guard let exit, !exit.isSettling else { return }
        place(exit, x: max(0, edgePan.translation(in: view).x))
    }

    // 손가락을 따라 옮기는 것은 애니메이션이 아니라서 화면이 120Hz로 올라가지 않는다. 끄는 동안 120Hz를 바라는 display link를 걸어 둔다.
    private func startDragLink() {
        let link = CADisplayLink(target: self, selector: #selector(followFinger))
        link.preferredFrameRateRange = SlideMotion.frameRate
        link.add(to: .main, forMode: .common)
        dragLink = link
    }

    private func stopDragLink() {
        dragLink?.invalidate()
        dragLink = nil
    }

    /// 손을 뗀 자리에서 끝까지 보낸다. velocity는 오른쪽으로 잰 손 속도(pt/ms)다. isForced면 버튼으로 나가는 것이라 언제나 돌아간다.
    /// 웹이 앞 화면을 깔아서 뺄 수 있었는지를 돌려준다
    @discardableResult
    private func finishExit(velocity: CGFloat, isCancelled: Bool, isForced: Bool = false) async -> Bool {
        guard let exit, !exit.isSettling else { return false }
        exit.isSettling = true
        let width = view.bounds.width
        let x = exit.cover.transform.tx
        let isHeld = await exit.held.value
        let goesBack = isHeld && (isForced || (!isCancelled && SlideMotion.decidesBack(x: x, velocity: velocity, width: width)))
        let target = goesBack ? width : 0
        let duration = isForced
            ? SlideMotion.slide
            : SlideMotion.settleSeconds(distance: abs(target - x), speed: goesBack ? velocity : -velocity, width: width)
        // 화면이 빠지는 동안 웹이 주소를 바꿔 두면, 다 빠졌을 때 앞 화면이 이미 제자리에 있다.
        async let wentBack = goesBack ? shell.swipeBack("back", timeout: 1.2) : false
        if x != target {
            await glide([(exit.cover, target), (stage, (target - width) * SlideMotion.underShift)], duration: duration)
        }
        _ = await wentBack
        // 웹이 원래 화면을 다시 그리고 탭바가 내려간 만큼 아래 여백이 돌아올 때까지 그림으로 덮어 둔다.
        if !goesBack, await shell.swipeBack("stay", timeout: 0.6) {
            try? await Task.sleep(for: .milliseconds(100))
        }
        stage.transform = .identity
        exit.cover.removeFromSuperview()
        if self.exit === exit { self.exit = nil }
        shell.isSliding = false
        return isHeld
    }

    private static let glideKey = "slide"

    /// 뷰들을 가로로 같이 옮긴다. UIView 애니메이션은 프레임 수를 정할 수 없어서 CAAnimation에 120Hz를 바란다고 적는다
    private func glide(_ moves: [(view: UIView, x: CGFloat)], duration: TimeInterval) async {
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            CATransaction.begin()
            CATransaction.setCompletionBlock { continuation.resume() }
            for move in moves {
                let animation = CABasicAnimation(keyPath: "transform.translation.x")
                animation.fromValue = move.view.transform.tx
                animation.toValue = move.x
                animation.duration = duration
                animation.timingFunction = SlideMotion.timing
                animation.preferredFrameRateRange = SlideMotion.frameRate
                move.view.transform = CGAffineTransform(translationX: move.x, y: 0)
                move.view.layer.add(animation, forKey: Self.glideKey)
            }
            CATransaction.commit()
        }
    }

    /// 두 화면이 같은 종이 색이라 위 화면 왼쪽에 선과 그림자로 경계를 낸다. 웹 ScreenStack의 EDGE_SHADOW와 같은 모양이다. 그은 선을 돌려준다
    private static func addEdge(to top: UIView) -> UIView {
        let hairline = 1 / max(top.traitCollection.displayScale, 1)
        let line = UIView(frame: CGRect(x: -hairline, y: 0, width: hairline, height: top.bounds.height))
        line.autoresizingMask = .flexibleHeight
        line.backgroundColor = .line
        top.addSubview(line)
        top.layer.shadowColor = UIColor.black.cgColor
        top.layer.shadowOpacity = 0.12
        top.layer.shadowRadius = 12
        top.layer.shadowOffset = CGSize(width: -6, height: 0)
        top.layer.shadowPath = UIBezierPath(rect: top.bounds).cgPath
        return line
    }
}

/// 화면이 옆으로 움직이는 빠르기와 손을 뗐을 때 뒤로 갈지 정하는 기준.
/// 웹이 state의 motion으로 보낸 값(apps/web/src/app/screenStack.ts의 SLIDE_MOTION)을 쓰고, 보내지 않는 예전 웹에서는 아래 값을 쓴다
@MainActor
enum SlideMotion {
    private(set) static var slide: TimeInterval = 0.42
    private static var shortest: TimeInterval = 0.16
    /// 손을 뗀 자리가 끝에 닿아 있을 때 걸리는 시간. 멀수록 slide에 가까워진다
    private static var settleBase: TimeInterval = 0.2
    private static var control1 = CGPoint(x: 0.32, y: 0.72)
    private static var control2 = CGPoint(x: 0, y: 1)
    /// 밑에 깔린 화면이 덜 움직이는 비율
    private(set) static var underShift: CGFloat = 0.3
    // 속도는 오른쪽으로 잰 pt/ms다. rejectVelocity보다 빠르게 왼쪽으로 튕기면 돌아가지 않고, flingVelocity보다 빠르게 밀면 flingDistance만 넘어도 돌아간다.
    private static var rejectVelocity: CGFloat = -0.25
    private static var flingVelocity: CGFloat = 0.4
    private static var flingDistance: CGFloat = 20
    private static var distanceRatio: CGFloat = 0.35

    /// 숫자가 아니거나 범위를 벗어난 값은 버리고 앞의 값을 둔다
    static func apply(_ raw: Any?) {
        guard let raw = raw as? [String: Any] else { return }
        func number(_ value: Any?, _ range: ClosedRange<Double>) -> Double? {
            guard let value = value as? Double, value.isFinite, range.contains(value) else { return nil }
            return value
        }
        if let ms = number(raw["slideMs"], 100...1500) { slide = ms / 1000 }
        if let ms = number(raw["shortestMs"], 50...1500) { shortest = ms / 1000 }
        if let ms = number(raw["settleBaseMs"], 50...1500) { settleBase = ms / 1000 }
        // CSS cubic-bezier처럼 x는 0과 1 사이여야 한다.
        if let easing = raw["easing"] as? [Double], easing.count == 4, easing.allSatisfy(\.isFinite),
           (0...1).contains(easing[0]), (0...1).contains(easing[2]) {
            control1 = CGPoint(x: easing[0], y: easing[1])
            control2 = CGPoint(x: easing[2], y: easing[3])
        }
        if let ratio = number(raw["underShift"], 0...1) { underShift = ratio }
        let back = raw["back"] as? [String: Any]
        if let velocity = number(back?["rejectVelocity"], -10...0) { rejectVelocity = velocity }
        if let velocity = number(back?["flingVelocity"], 0...10) { flingVelocity = velocity }
        if let distance = number(back?["flingDistance"], 0...500) { flingDistance = distance }
        if let ratio = number(back?["distanceRatio"], 0.05...0.95) { distanceRatio = ratio }
    }

    static var timing: CAMediaTimingFunction {
        CAMediaTimingFunction(controlPoints: Float(control1.x), Float(control1.y), Float(control2.x), Float(control2.y))
    }

    /// 화면 전체가 가로지르는 움직임이라 Apple이 권하는 가장 높은 범위를 쓴다. Info.plist의 CADisableMinimumFrameDurationOnPhone이 있어야 60Hz를 넘는다
    static var frameRate: CAFrameRateRange { CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120) }

    /// 왼쪽으로 되돌려 튕기면 얼마나 밀었든 제자리로 돌아간다. velocity는 pt/ms다
    static func decidesBack(x: CGFloat, velocity: CGFloat, width: CGFloat) -> Bool {
        if velocity < rejectVelocity { return false }
        if velocity > flingVelocity { return x > flingDistance }
        return x > width * distanceRatio
    }

    /// 남은 거리를 가는 시간. 곡선이 출발할 때의 기울기로 나눠서 손을 뗀 속도 그대로 이어진다
    static func settleSeconds(distance: CGFloat, speed: CGFloat, width: CGFloat) -> TimeInterval {
        let base = min(settleBase, slide)
        let longest = base + (slide - base) * min(1, max(0, distance / max(width, 1)))
        guard speed > 0, control1.x > 0 else { return longest }
        let matched = TimeInterval(control1.y / control1.x * distance / speed) / 1000
        return min(longest, max(min(shortest, longest), matched))
    }
}

extension UIColor {
    static let line = ShellColors.dynamic("line", light: 0xe8e6e1, dark: 0x3a3834)
}
