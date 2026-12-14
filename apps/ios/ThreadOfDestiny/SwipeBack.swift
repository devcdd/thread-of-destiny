import UIKit

/// 왼쪽 끝에서 밀어 앞 화면으로 돌아가는 손짓을 앱이 직접 움직인다.
/// WKWebView는 웹이 손가락을 따라 옮기는 화면을 60Hz로만 그려서, 미는 것은 앱이 맡고 웹은 밑에 깔릴 앞 화면만 보여 준다.
/// 지금 화면을 그림으로 떠서 탭바까지 덮고 그 그림을 민다. 밑의 웹뷰와 탭바는 iOS처럼 덜 움직이며 따라 나온다
final class SwipeBackController: UIViewController, UIGestureRecognizerDelegate {
    private let shell: WebShell
    let tabs: ShellTabBarController
    /// 밑에 깔려 덜 움직이는 쪽. 탭바와 웹뷰가 같이 들어 있다
    private let stage = UIView()
    private let edgePan = UIScreenEdgePanGestureRecognizer()
    private var session: Session?

    private final class Session {
        let cover: UIView
        /// 웹이 앞 화면을 밑에 깔았는지. 깔지 못했으면 밀던 것을 제자리로 돌린다
        let held: Task<Bool, Never>
        var isSettling = false

        init(cover: UIView, held: Task<Bool, Never>) {
            self.cover = cover
            self.held = held
        }
    }

    /// 밑에 깔린 화면이 덜 움직이는 비율. 웹 ScreenStack의 UNDER_SHIFT와 같다
    private static let underShift: CGFloat = 0.3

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
        shell.allowsSwipeBack && session == nil
    }

    // 웹의 스크롤이 같은 손짓으로 같이 움직이지 않게, 끝에서 시작한 밀기인지 가려질 때까지 다른 끌기를 기다리게 한다.
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy otherGestureRecognizer: UIGestureRecognizer) -> Bool {
        shell.allowsSwipeBack && otherGestureRecognizer is UIPanGestureRecognizer
    }

    @objc private func handlePan(_ recognizer: UIScreenEdgePanGestureRecognizer) {
        switch recognizer.state {
        case .began:
            begin()
        case .changed:
            guard let session, !session.isSettling else { return }
            place(session, x: max(0, recognizer.translation(in: view).x))
        case .ended:
            settle(velocity: recognizer.velocity(in: view).x / 1000, isCancelled: false)
        case .cancelled, .failed:
            settle(velocity: 0, isCancelled: true)
        default:
            break
        }
    }

    private func begin() {
        guard let cover = stage.snapshotView(afterScreenUpdates: false) else {
            cancelPan()
            return
        }
        cover.frame = view.bounds
        Self.addEdge(to: cover)
        view.addSubview(cover)
        shell.isSwipingBack = true
        let shell = shell
        let session = Session(cover: cover, held: Task { await shell.swipeBack("begin", timeout: 0.3) })
        self.session = session
        place(session, x: 0)
        Task {
            // 웹이 앞 화면을 깔지 못하면 밑에 같은 화면이 그대로 보여서 더 밀지 않는다.
            if await session.held.value == false, self.session === session, !session.isSettling { self.cancelPan() }
        }
    }

    private func cancelPan() {
        edgePan.isEnabled = false
        edgePan.isEnabled = true
    }

    private func place(_ session: Session, x: CGFloat) {
        session.cover.transform = CGAffineTransform(translationX: x, y: 0)
        stage.transform = CGAffineTransform(translationX: (x - view.bounds.width) * Self.underShift, y: 0)
    }

    /// velocity는 오른쪽으로 잰 손 속도(pt/ms)다
    private func settle(velocity: CGFloat, isCancelled: Bool) {
        guard let session, !session.isSettling else { return }
        session.isSettling = true
        let width = view.bounds.width
        let x = session.cover.transform.tx
        Task {
            let isHeld = await session.held.value
            let goesBack = isHeld && !isCancelled && SwipeMotion.decidesBack(x: x, velocity: velocity, width: width)
            let duration = SwipeMotion.settleSeconds(
                distance: goesBack ? width - x : x, speed: goesBack ? velocity : -velocity, width: width)
            // 화면이 빠지는 동안 웹이 주소를 바꿔 두면, 다 빠졌을 때 앞 화면이 이미 제자리에 있다.
            async let wentBack = goesBack ? shell.swipeBack("back", timeout: 1.2) : false
            await glide(session, x: goesBack ? width : 0, duration: duration)
            _ = await wentBack
            if !goesBack {
                // 웹이 원래 화면을 다시 그리고 탭바가 내려간 만큼 아래 여백이 돌아올 때까지 그림으로 덮어 둔다.
                _ = await shell.swipeBack("stay", timeout: 0.6)
                try? await Task.sleep(for: .milliseconds(100))
            }
            stage.transform = .identity
            session.cover.removeFromSuperview()
            if self.session === session { self.session = nil }
            shell.isSwipingBack = false
        }
    }

    private func glide(_ session: Session, x: CGFloat, duration: TimeInterval) async {
        await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
            let animator = UIViewPropertyAnimator(duration: duration, timingParameters: SwipeMotion.timing)
            animator.addAnimations { self.place(session, x: x) }
            animator.addCompletion { _ in continuation.resume() }
            animator.startAnimation()
        }
    }

    // 두 화면이 같은 종이 색이라 위 화면 왼쪽에 선과 그림자로 경계를 낸다. 웹 ScreenStack의 EDGE_SHADOW와 같은 모양이다.
    private static func addEdge(to cover: UIView) {
        let hairline = 1 / max(cover.traitCollection.displayScale, 1)
        let line = UIView(frame: CGRect(x: -hairline, y: 0, width: hairline, height: cover.bounds.height))
        line.autoresizingMask = .flexibleHeight
        line.backgroundColor = .line
        cover.addSubview(line)
        cover.layer.shadowColor = UIColor.black.cgColor
        cover.layer.shadowOpacity = 0.12
        cover.layer.shadowRadius = 12
        cover.layer.shadowOffset = CGSize(width: -6, height: 0)
        cover.layer.shadowPath = UIBezierPath(rect: cover.bounds).cgPath
    }
}

/// 손을 뗀 뒤의 움직임. 웹 apps/web/src/screenStack.ts의 decidesBack, settleMs, SLIDE_EASING과 같은 값이다
enum SwipeMotion {
    private static let slide: TimeInterval = 0.42
    private static let shortest: TimeInterval = 0.16
    private static let control1 = CGPoint(x: 0.32, y: 0.72)
    private static let control2 = CGPoint(x: 0, y: 1)

    @MainActor static var timing: UITimingCurveProvider {
        UICubicTimingParameters(controlPoint1: control1, controlPoint2: control2)
    }

    /// 왼쪽으로 되돌려 튕기면 얼마나 밀었든 제자리로 돌아간다. velocity는 pt/ms다
    static func decidesBack(x: CGFloat, velocity: CGFloat, width: CGFloat) -> Bool {
        if velocity < -0.25 { return false }
        if velocity > 0.4 { return x > 20 }
        return x > width * 0.35
    }

    /// 남은 거리를 가는 시간. 곡선이 출발할 때의 기울기로 나눠서 손을 뗀 속도 그대로 이어진다
    static func settleSeconds(distance: CGFloat, speed: CGFloat, width: CGFloat) -> TimeInterval {
        let longest = 0.2 + (slide - 0.2) * min(1, max(0, distance / max(width, 1)))
        guard speed > 0 else { return longest }
        let matched = TimeInterval(control1.y / control1.x * distance / speed) / 1000
        return min(longest, max(shortest, matched))
    }
}

extension UIColor {
    /// 웹 index.css의 --color-line과 맞춘다.
    static let line = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 0x3a / 255, green: 0x38 / 255, blue: 0x34 / 255, alpha: 1)
            : UIColor(red: 0xe8 / 255, green: 0xe6 / 255, blue: 0xe1 / 255, alpha: 1)
    }
}
