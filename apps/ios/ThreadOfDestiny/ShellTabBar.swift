import SwiftUI
import UIKit

/// 웹이 state의 tabs[].icon으로 보낸 아이콘 선 하나. 웹 apps/web/src/app/tabIcons.ts의 ITabIconStroke와 같다
struct TabIconStroke: Equatable {
    let d: String
    let width: CGFloat

    init?(_ raw: Any) {
        guard let raw = raw as? [String: Any], let d = raw["d"] as? String, !d.isEmpty else { return nil }
        self.d = d
        width = CGFloat(raw["width"] as? Double ?? 1.7)
    }
}

enum TabIconImage {
    // 웹은 24칸 아이콘을 20px로 그린다. iOS 탭바는 기호를 25pt 안팎으로 그려서 그 크기에 맞춘다.
    private static let side: CGFloat = 25

    /// 경로를 하나라도 못 읽으면 nil을 돌려서 SF Symbol로 물러난다
    static func make(_ strokes: [TabIconStroke]) -> UIImage? {
        guard !strokes.isEmpty else { return nil }
        let paths = strokes.compactMap { stroke in SVGPath.parse(stroke.d).map { (path: $0, width: stroke.width) } }
        guard paths.count == strokes.count else { return nil }
        let image = UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { context in
            let cg = context.cgContext
            cg.scaleBy(x: side / 24, y: side / 24)
            cg.setLineCap(.round)
            cg.setLineJoin(.round)
            cg.setStrokeColor(UIColor.black.cgColor)
            for each in paths {
                cg.addPath(each.path)
                cg.setLineWidth(each.width)
                cg.strokePath()
            }
        }
        return image.withRenderingMode(.alwaysTemplate)
    }
}

struct ShellTabBar: UIViewControllerRepresentable {
    let shell: WebShell

    func makeUIViewController(context: Context) -> ScreenSlideController {
        ScreenSlideController(shell: shell)
    }

    func updateUIViewController(_ controller: ScreenSlideController, context: Context) {
        controller.tabs.render(tabs: shell.tabs, selectedPath: shell.selectedTab?.path, showsBar: shell.showsTabBar, showsTopEdge: shell.showsTopEdge)
    }
}

/// iOS 기본 탭바를 웹 위에 띄운다. iOS 26부터는 리퀴드 글래스로 그려진다.
/// 탭마다 빈 화면을 두고, 웹뷰 하나를 고른 탭 화면으로 옮겨 다닌다
final class ShellTabBarController: UITabBarController, UITabBarControllerDelegate {
    private let shell: WebShell
    private var renderedTabs: [WebShell.TabItem] = []
    // UITabBarController는 탭바를 보인 채로 시작한다.
    private var isBarShown = true

    init(shell: WebShell) {
        self.shell = shell
        super.init(nibName: nil, bundle: nil)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not supported")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        delegate = self
        shell.tabBarHost = self
        view.backgroundColor = .paper
        // iOS 18부터 iPad는 탭을 화면 위에 띄워서, iPhone처럼 아래 탭바를 쓰게 좁은 화면으로 알린다.
        traitOverrides.horizontalSizeClass = .compact
        tabBar.tintColor = .label
        tabBar.unselectedItemTintColor = .secondaryLabel
        if #unavailable(iOS 26) {
            // 스크롤 끝에서 탭바 배경이 투명해지면 웹 내용과 겹쳐 보여서 늘 같은 배경을 쓴다.
            let appearance = UITabBarAppearance()
            appearance.configureWithDefaultBackground()
            tabBar.standardAppearance = appearance
            tabBar.scrollEdgeAppearance = appearance
        }
        shell.webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        if #available(iOS 26, *) {
            // 상태 표시줄 밑을 지나가는 웹 내용을 시스템이 흐리게 가린다. 웹이 state의 edge로 켜기 전에는 웹의 띠와 겹쳐서 꺼 둔다.
            shell.webView.scrollView.topEdgeEffect.style = .soft
            shell.webView.scrollView.topEdgeEffect.isHidden = true
        }
        applyBarMinimize()
    }

    /// 웹의 페이지 머리처럼, 아래로 스크롤하면 탭바를 작게 줄이고 위로 올리면 다시 편다. 웹이 state의 barMinimize로 바꿀 수 있다
    func applyBarMinimize() {
        guard #available(iOS 26, *) else { return }
        tabBarMinimizeBehavior = switch shell.barMinimize {
        case "never": .never
        case "onScrollUp": .onScrollUp
        case "automatic": .automatic
        default: .onScrollDown
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if let selectedViewController { attachWebView(to: selectedViewController) }
    }

    /// 웹뷰를 고른 탭 화면에 넣는다. 탭 화면 밖에 두면 WebKit이 safe area를 웹에 넘기지 않아 env(safe-area-inset-*)가 0이 된다.
    /// 탭 화면 안에서는 보이는 탭바 높이까지 아래 여백에 들어와서, 탭바를 내리면 웹도 그만큼 아래가 줄어든다
    private func attachWebView(to page: UIViewController) {
        let webView = shell.webView
        if webView.superview !== page.view { page.view.addSubview(webView) }
        if webView.frame != page.view.bounds { webView.frame = page.view.bounds }
        // 탭바는 탭 화면에 걸린 스크롤 뷰를 보고 줄어든다. 웹뷰가 탭을 옮겨 다녀서 지금 탭에 다시 건다.
        if page.contentScrollView(for: .bottom) !== webView.scrollView { page.setContentScrollView(webView.scrollView, for: .bottom) }
    }

    func render(tabs: [WebShell.TabItem], selectedPath: String?, showsBar: Bool, showsTopEdge: Bool) {
        if #available(iOS 26, *) {
            let edge = shell.webView.scrollView.topEdgeEffect
            if edge.isHidden == showsTopEdge { edge.isHidden = !showsTopEdge }
        }
        if tabs.map(\.path) != renderedTabs.map(\.path) {
            setViewControllers(tabs.map { _ in Self.emptyPage() }, animated: false)
            renderedTabs = []
        }
        for (index, tab) in tabs.enumerated() where index >= renderedTabs.count || renderedTabs[index] != tab {
            guard let item = viewControllers?[index].tabBarItem else { continue }
            item.title = tab.title
            if let image = TabIconImage.make(tab.icon) {
                item.image = image
                item.selectedImage = image
            } else {
                item.image = UIImage(systemName: tab.symbol)
                item.selectedImage = UIImage(systemName: tab.activeSymbol)
            }
            item.badgeValue = tab.badge > 0 ? String(tab.badge) : nil
            item.badgeColor = .thread
        }
        renderedTabs = tabs
        if let selectedPath, let index = tabs.firstIndex(where: { $0.path == selectedPath }), index != selectedIndex,
           let page = viewControllers?[index] {
            attachWebView(to: page)
            selectedIndex = index
        }
        setBarShown(showsBar, animated: viewIfLoaded?.window != nil && !shell.isSliding)
    }

    private static func emptyPage() -> UIViewController {
        let page = UIViewController()
        page.view.backgroundColor = .clear
        return page
    }

    func setBarShown(_ shown: Bool, animated: Bool) {
        guard shown != isBarShown else { return }
        isBarShown = shown
        if #available(iOS 18, *) {
            setTabBarHidden(!shown, animated: animated)
            return
        }
        if shown { tabBar.isHidden = false }
        let move = {
            self.tabBar.alpha = shown ? 1 : 0
            self.tabBar.transform = shown ? .identity : CGAffineTransform(translationX: 0, y: self.tabBar.bounds.height)
        }
        let finish = { (_: Bool) in
            if !self.isBarShown { self.tabBar.isHidden = true }
        }
        if animated {
            UIView.animate(withDuration: 0.25, delay: 0, options: [.beginFromCurrentState, .curveEaseInOut], animations: move, completion: finish)
        } else {
            move()
            finish(true)
        }
    }

    func tabBarController(_ tabBarController: UITabBarController, shouldSelect viewController: UIViewController) -> Bool {
        guard let index = viewControllers?.firstIndex(of: viewController), renderedTabs.indices.contains(index) else { return false }
        // 바뀌는 순간 빈 화면이 보이지 않게 넘어가기 전에 웹뷰를 옮긴다. 같은 탭을 다시 눌러도 웹이 그 탭의 첫 화면을 연다.
        attachWebView(to: viewController)
        shell.select(renderedTabs[index])
        return true
    }
}
