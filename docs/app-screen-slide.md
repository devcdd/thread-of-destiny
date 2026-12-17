# 웹뷰 앱에서 화면 전환을 앱이 직접 움직이기

WKWebView 하나에 SPA를 띄운 iOS 앱에서, 화면이 옆으로 들어오고 나가는 움직임을 120Hz로 보여 주는 방법이다. 운명의 실 1.3.3에 넣은 것을 다른 앱에 옮길 수 있게 정리했다.

2026-12-15에 쓴 글이다. 동작은 시뮬레이터에서 확인했고, 실제 기기에서 120Hz로 보이는지는 이 글을 쓸 때까지 확인하지 못했다.

## 무엇을 푸는가

앱 안의 WKWebView는 웹이 옮기는 화면을 60Hz로만 그린다. 손가락을 따라 `transform`을 바꾸는 것도, CSS transition도 같다. 120Hz 기기에서 네이티브 앱과 나란히 쓰면 화면 전환이 끊겨 보인다. 스크롤은 iOS가 직접 움직여서 120Hz다.

- WebKit에 60Hz 제한을 풀어 달라는 요청이 열려 있다([Bug 294338](https://bugs.webkit.org/show_bug.cgi?id=294338), [Bug 307423](https://www2.webkit.org/show_bug.cgi?id=307423)).
- Safari의 설정으로 푸는 방법은 앱 안 웹뷰에는 먹지 않는다.
- 비공개 API로 제한을 끌 수는 있지만 심사에서 거절될 수 있다.
- 화면마다 웹뷰를 따로 띄워 `UINavigationController`에 맡기면 SPA를 버려야 한다.

그래서 SPA는 그대로 두고 **움직이는 것만 앱이 그린다.** 웹은 움직이지 않고, 움직이는 뷰 안이나 밑의 화면을 바꾸기만 한다.

## 방식

화면 전환은 세 가지고, 모두 같은 생각으로 푼다. 움직이는 쪽은 앱의 `UIView`고, 웹은 그 뷰가 움직이는 동안 가만히 있다.

| 전환 | 앱이 움직이는 것 | 그동안 웹이 하는 일 |
| --- | --- | --- |
| 왼쪽 끝에서 밀어 뒤로 가기 | 지금 화면을 뜬 그림 | 그림 밑에 앞 화면을 보여 준다 |
| 뒤로 가기 버튼 | 위와 같은 그림 | 위와 같다 |
| 새 화면 들어오기 | 웹뷰 전체 | 움직임 없이 새 화면으로 바꾼다 |

나갈 때는 지금 화면을 `snapshotView`로 떠서 화면 전체를 덮고 그 그림을 오른쪽으로 뺀다. 웹은 그림 밑에서 앞 화면으로 바꾼다. 그림이 다 빠지면 밑에 이미 앞 화면이 있다.

들어올 때는 반대다. 앞 화면의 그림을 밑에 깔고, 웹뷰를 오른쪽 화면 밖으로 옮긴 뒤 웹이 새 화면을 그리게 하고, 웹뷰를 통째로 밀어 넣는다. 웹뷰는 살아 있는 채로 움직여서 들어오는 도중에 받은 데이터도 그대로 보인다.

밑에 깔린 쪽은 iOS처럼 30%만 움직인다.

## 옮겨 갈 앱이 갖춰야 할 것

- 웹이 앞 화면을 지우지 않고 숨겨 둔다. 뒤로 갈 때 앞 화면을 새로 그리면 그림 밑이 비어 보인다. 운명의 실은 화면을 스택에 쌓고 맨 끝만 보이게 한다(`screenStack.ts`의 `nextScreens`).
- 숨겨 둔 화면을 지금 화면 밑에 바로 꺼내 보일 수 있다. 운명의 실은 두 화면을 `position: fixed`로 붙잡는다(`ScreenStack.tsx`의 `freeze`). 창 스크롤로 움직이던 화면은 `margin-top`을 음수로 줘서 스크롤한 자리를 유지한다. `transform`으로 올리면 화면 안의 `position: fixed` 머리가 같이 올라간다.
- 화면마다 떠날 때의 스크롤을 기억했다가 돌아올 때 되돌린다. `history.scrollRestoration`은 `manual`로 둔다.
- 앱과 웹이 메시지를 주고받는 통로가 있다. 웹에서 앱은 `WKScriptMessageHandlerWithReply`, 앱에서 웹은 `callAsyncJavaScript`를 쓴다. 둘 다 답을 기다릴 수 있어야 한다.
- 웹이 `history.back()`으로 돌아갈 수 있다. 웹뷰의 `allowsBackForwardNavigationGestures`는 끈다.

## 뷰 구조

웹뷰와 탭바를 `stage`라는 뷰 하나에 담고, 그 위나 아래에 그림을 둔다.

```
ScreenSlideController.view
├─ (들어올 때만) under: 앞 화면의 그림
├─ stage
│   └─ 탭바 컨트롤러의 view
│       ├─ 웹뷰
│       └─ 탭바
└─ (나갈 때만) cover: 지금 화면의 그림
```

- 그림은 `stage.snapshotView(afterScreenUpdates: false)`로 뜬다. 탭바도 `stage`에 들어 있어서 그림에 같이 찍힌다.
- 위에 오는 쪽(나갈 때는 `cover`, 들어올 때는 `stage`)의 왼쪽에 선과 그림자를 드리워 경계를 낸다.
- `cover`는 터치를 받는 보통 뷰라서, 빠지는 동안 밑의 웹이 눌리지 않는다.

## 통로

웹에서 앱으로 보내는 메시지다.

| 메시지 | 언제 | 앱이 하는 일 |
| --- | --- | --- |
| `state`의 `slideBack: boolean` | 화면이 바뀔 때마다 | 왼쪽 끝 손짓을 받을지 정한다 |
| `state`의 `bar: "shown" \| "hidden"` | 탭바가 보일 화면인지 바뀔 때 | 탭바를 보이거나 숨긴다 |
| `slideIn` | 새 화면을 쌓은 직후 | 앞 화면을 그림으로 뜨고 웹뷰를 밀어 넣는다. 맡았으면 `true`로 답한다 |
| `slideBack` | 뒤로 가기 버튼을 눌렀을 때 | 지금 화면의 그림을 끝까지 뺀다. 맡았으면 `true`로 답한다 |

앱에서 웹으로 부르는 함수다. 모두 Promise로 `boolean`을 돌려준다.

| 함수 | 웹이 하는 일 |
| --- | --- |
| `todSwipeBack("begin")` | 앞 화면을 지금 화면 밑에 깐다. 깔 수 없으면 `false` |
| `todSwipeBack("back")` | `history.back()`을 하고, 앞 화면을 그린 뒤 답한다 |
| `todSwipeBack("stay")` | 깔았던 앞 화면을 걷고 원래 화면을 그린 뒤 답한다 |
| `todSlideIn()` | 붙잡아 둔 앞 화면을 걷고 새 화면을 그린 뒤 답한다 |

웹은 답하기 전에 `requestAnimationFrame`을 두 번 기다린다. 한 번만 기다리면 아직 화면에 그려지기 전이다.

앱은 웹을 부를 때마다 timeout을 둔다. 웹이 답하지 않아도 그림이 화면에 남지 않게 하려는 것이다.

```swift
private func asksWeb(_ call: String, arguments: [String: Any] = [:], timeout: TimeInterval) async -> Bool {
    guard isWebReady else { return false }
    return await withCheckedContinuation { continuation in
        var isAnswered = false
        let answer = { (value: Bool) in
            guard !isAnswered else { return }
            isAnswered = true
            continuation.resume(returning: value)
        }
        webView.callAsyncJavaScript("return (await \(call)) === true", arguments: arguments, in: nil, in: .page) { result in
            answer((try? result.get()) as? Bool ?? false)
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { answer(false) }
    }
}
```

운명의 실이 쓰는 timeout은 `begin` 0.3초, `back` 1.2초, `stay` 0.6초, `todSlideIn` 0.4초다.

## 세 가지 흐름

### 왼쪽 끝에서 밀어 뒤로 가기

1. 웹이 돌아갈 앞 화면을 쌓아 뒀으면 `state`의 `slideBack`을 켠다.
2. 앱의 `UIScreenEdgePanGestureRecognizer`가 시작되면 `stage`를 그림으로 떠서 `cover`로 올리고 `todSwipeBack("begin")`을 부른다.
3. 웹은 앞 화면을 제자리에, 지금 화면을 화면 밖에 둔다. 앞 화면이 탭바가 보이는 화면이면 `bar`를 `shown`으로 보낸다.
4. 앱은 `cover`를 손가락만큼 옮기고 `stage`를 `(x - 너비) × 0.3`만큼 옮긴다.
5. 손을 떼면 속도와 거리로 뒤로 갈지 정한다.
6. 뒤로 가면 `cover`를 끝까지 빼면서 동시에 `todSwipeBack("back")`을 부른다. 둘 다 끝나면 `cover`를 걷는다.
7. 안 가면 `cover`를 제자리로 돌린 뒤 `todSwipeBack("stay")`를 부르고, 답을 받은 뒤 0.1초 있다가 걷는다. 탭바가 다시 내려가며 웹의 아래 여백이 바뀌는 시간을 준 것이다.

웹이 `begin`에 `false`로 답하면 밑에 같은 화면이 그대로 있어서, 앱은 손짓을 취소한다.

### 뒤로 가기 버튼

1. 웹이 `slideBack`을 보낸다. 답이 올 때까지는 다시 눌러도 보내지 않는다.
2. 앱은 위 2번처럼 그림을 뜨고 `begin`을 부른 뒤, 손을 뗀 것처럼 6번으로 간다. 속도와 거리는 보지 않고 언제나 돌아간다.
3. 앱이 맡지 못해 `false`를 돌려주면 웹이 움직임 없이 `history.back()`을 한다.

### 새 화면 들어오기

1. 웹이 새 화면을 쌓으면, 그리기 전에(`useLayoutEffect`) 두 화면을 붙잡는다. 새 화면은 `opacity: 0`으로 가려 두고 앞 화면을 그대로 보여 준다.
2. 웹이 `slideIn`을 보낸다.
3. 앱은 `stage`를 그림으로 떠서 `under`로 깔고, `stage`를 오른쪽 화면 밖으로 옮긴 뒤 `todSlideIn()`을 부른다.
4. 웹은 붙잡은 것을 풀어 새 화면을 보이고, 그린 뒤 답한다.
5. 앱은 `stage`를 제자리로, `under`를 왼쪽으로 30%만큼 옮기고, 끝나면 `under`를 걷는다.

1번에서 앞 화면을 그대로 보여 주는 까닭은 순서 때문이다. 웹이 새 화면을 먼저 그리면 앱이 뜬 그림에 새 화면이 찍힌다. 앱이 그림을 떴다고 알릴 때까지 웹이 기다리면 어느 쪽이 먼저 닿든 상관없다.

앱이 `todSlideIn()`을 부르지 않으면 웹은 0.6초 뒤 스스로 새 화면을 보인다.

## 앱 쪽 구현

운명의 실의 `ScreenSlide.swift`에서 뼈대만 옮겼다.

```swift
final class ScreenSlideController: UIViewController, UIGestureRecognizerDelegate {
    private let stage = UIView()
    private let edgePan = UIScreenEdgePanGestureRecognizer()
    private var exit: Exit?          // 나가는 한 번. cover, held(웹이 앞 화면을 깔았는지), isSettling
    private var entrance: Entrance?  // 들어오는 한 번. under, edge, isDone
    private var dragLink: CADisplayLink?
    private static let underShift: CGFloat = 0.3

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        shell.allowsSwipeBack && exit == nil && entrance == nil
    }

    // 웹의 스크롤이 같은 손짓으로 같이 움직이지 않게 한다.
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        shell.allowsSwipeBack && other is UIPanGestureRecognizer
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
            if await exit.held.value == false, self.exit === exit, !exit.isSettling { self.cancelPan() }
        }
        return true
    }

    private func place(_ exit: Exit, x: CGFloat) {
        exit.cover.transform = CGAffineTransform(translationX: x, y: 0)
        stage.transform = CGAffineTransform(translationX: (x - view.bounds.width) * Self.underShift, y: 0)
    }

    private func finishExit(velocity: CGFloat, isCancelled: Bool, isForced: Bool = false) async -> Bool {
        guard let exit, !exit.isSettling else { return false }
        exit.isSettling = true
        let width = view.bounds.width
        let x = exit.cover.transform.tx
        let isHeld = await exit.held.value
        let goesBack = isHeld && (isForced || (!isCancelled && SlideMotion.decidesBack(x: x, velocity: velocity, width: width)))
        let target = goesBack ? width : 0
        let duration = isForced ? SlideMotion.slide
            : SlideMotion.settleSeconds(distance: abs(target - x), speed: goesBack ? velocity : -velocity, width: width)
        async let wentBack = goesBack ? shell.swipeBack("back", timeout: 1.2) : false
        if x != target {
            await glide([(exit.cover, target), (stage, (target - width) * Self.underShift)], duration: duration)
        }
        _ = await wentBack
        if !goesBack, await shell.swipeBack("stay", timeout: 0.6) {
            try? await Task.sleep(for: .milliseconds(100))
        }
        stage.transform = .identity
        exit.cover.removeFromSuperview()
        if self.exit === exit { self.exit = nil }
        shell.isSliding = false
        return isHeld
    }

    func slideBack() async -> Bool {
        if let entrance { end(entrance) }
        guard exit == nil, beginExit() else { return false }
        return await finishExit(velocity: 0, isCancelled: false, isForced: true)
    }

    func slideIn() async -> Bool {
        if let entrance { end(entrance) }
        guard exit == nil, view.window != nil, let under = stage.snapshotView(afterScreenUpdates: false) else { return false }
        let width = view.bounds.width
        under.frame = view.bounds
        view.insertSubview(under, belowSubview: stage)
        stage.transform = CGAffineTransform(translationX: width, y: 0)
        let entrance = Entrance(under: under, edge: Self.addEdge(to: stage))
        self.entrance = entrance
        shell.isSliding = true
        _ = await shell.slideIn(timeout: 0.4)
        if !entrance.isDone {
            await glide([(stage, 0), (under, -width * Self.underShift)], duration: SlideMotion.slide)
        }
        end(entrance)
        return true
    }

    // 들어오는 중에 뒤로 가기를 누르면 여기를 먼저 불러 마저 들어온 것으로 친다.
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
}
```

움직임은 `CABasicAnimation`으로 그린다. `UIView.animate`나 `UIViewPropertyAnimator`는 바라는 프레임 수를 적을 곳이 없다.

```swift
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
```

움직임의 값은 웹과 앱이 같아야 한다. 예전 앱에서는 웹이 CSS로 같은 움직임을 그리기 때문이다.

| 값 | 크기 |
| --- | --- |
| 걸리는 시간 | 0.42초 |
| 곡선 | `cubic-bezier(0.32, 0.72, 0, 1)` |
| 밑 화면이 움직이는 비율 | 0.3 |
| 뒤로 가는 기준 | 왼쪽으로 0.25pt/ms 넘게 되돌리면 안 간다. 오른쪽으로 0.4pt/ms 넘으면 20pt만 밀어도 간다. 그 사이는 너비의 35%를 넘어야 간다 |
| 손을 뗀 뒤 시간 | 남은 거리에 따라 0.2초에서 0.42초. 손 속도가 있으면 `(0.72 / 0.32) × 거리 / 속도`로 맞추고 0.16초보다 짧게는 안 한다 |

마지막 줄의 식은 곡선이 출발할 때의 기울기다. 이렇게 나누면 손을 뗀 속도 그대로 이어져서 놓는 순간 화면이 튀지 않는다.

## 웹 쪽 구현

운명의 실의 `ScreenStack.tsx`에서 앱이 부르는 부분이다. 프레임워크가 달라도 하는 일은 같다.

```ts
// 앞 화면을 밑에 깔고 지금 화면을 화면 밖으로 치운다.
const peek = () => {
  if (slideRef.current || !swipeEnabledRef.current || isOverlayOpen()) return false;
  const slide = hold("peek", window.scrollY); // 두 화면을 position: fixed로 붙잡는다
  if (!slide) return false;
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && slide.active.contains(focused)) focused.blur();
  slide.active.style.boxShadow = "none"; // 그림자는 앱이 그림에 드리운다
  place(slide, slide.width);
  peekUndoRef.current = onBackDecidedRef.current?.(slide.underPath); // 탭바를 먼저 올린다
  return true;
};

const unpeek = (goesBack: boolean) =>
  new Promise<boolean>(resolve => {
    const slide = slideRef.current;
    if (!slide || slide.kind !== "peek") return resolve(false);
    const stay = () => {
      peekUndoRef.current?.();
      letGo(slide.scrollY); // 붙잡은 것을 풀고 스크롤을 되돌린다
    };
    if (!goesBack) {
      stay();
      return resolve(true);
    }
    slide.kind = "out";
    const onPop = () => {
      window.clearTimeout(timerRef.current);
      resolve(true);
    };
    window.addEventListener("popstate", onPop, { once: true });
    // 주소가 바뀌지 않으면 원래 화면으로 되돌린다.
    timerRef.current = window.setTimeout(() => {
      window.removeEventListener("popstate", onPop);
      stay();
      resolve(false);
    }, 1000);
    history.back();
  });

window.todSwipeBack = async phase => {
  if (phase === "begin") return peek();
  const done = await unpeek(phase === "back");
  await painted(); // requestAnimationFrame 두 번
  return done;
};

window.todSlideIn = async () => {
  if (slideRef.current?.kind !== "staged") return false;
  letGo();
  await painted();
  return true;
};
```

새 화면을 쌓았을 때는 그리기 전에 붙잡고 앱에 알린다.

```ts
const slide = hold(appSlides ? "staged" : "in", 0);
if (slide.kind === "staged") {
  slide.active.style.opacity = "0";
  const reveal = () => {
    if (slideRef.current === slide) letGo();
  };
  timerRef.current = window.setTimeout(reveal, 600);
  void callNative<boolean>({ type: "slideIn" })
    .catch(() => false)
    .then(moved => {
      if (!moved) reveal();
    });
  return;
}
```

뒤로 가기 버튼은 앱에 맡기고, 못 맡으면 그냥 돌아간다.

```ts
if (isBackPendingRef.current) return true; // 연달아 눌러도 한 번만 돌아간다
isBackPendingRef.current = true;
void callNative<boolean>({ type: "slideBack" })
  .catch(() => false)
  .then(moved => {
    isBackPendingRef.current = false;
    if (!moved) history.back();
  });
```

## 120Hz로 보이려면

Apple 문서 [Optimizing iPhone and iPad apps to support ProMotion displays](https://developer.apple.com/documentation/quartzcore/optimizing-iphone-and-ipad-apps-to-support-promotion-displays)에 조건이 있다.

- `Info.plist`에 `CADisableMinimumFrameDurationOnPhone`을 `true`로 넣는다. iPhone은 이 값이 없으면 앱의 움직임을 60Hz 넘게 보여 주지 않는다. iPad는 필요 없다.
- 움직임마다 `preferredFrameRateRange`에 `CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)`을 적는다. 화면 전체가 가로지르는 움직임에 Apple이 권하는 범위다.
- 손가락을 따라 옮기는 동안은 애니메이션이 없어서, 같은 범위를 바라는 `CADisplayLink`를 끄는 동안만 걸어 둔다. 콜백에서는 손가락 자리에 그림을 다시 놓는다.

저전력 모드거나 기기가 뜨거우면 iOS가 60Hz로 낮춘다. 시뮬레이터는 언제나 60Hz라서 실제 기기에서 봐야 한다.

## 걸렸던 곳

- 첫 판에는 `Info.plist` 키가 없었다. 손짓을 앱으로 옮겼는데도 60Hz처럼 보였고, Apple 문서를 다시 읽고서야 키와 프레임 수 범위가 빠진 것을 알았다. 움직임을 앱으로 옮기는 것만으로는 부족하다.
- 탭바는 화면을 옮기는 동안 움직임 없이 바꾼다. 덮여 있거나 화면 밖에 있는 탭바가 0.25초 동안 따로 올라오면 그림을 걷을 때 어긋난 채로 드러난다. 앱은 옮기는 동안 받은 `bar`를 SwiftUI가 다시 그리기를 기다리지 않고 바로 반영한다.
- 메시지 순서가 중요하다. 새 화면이 들어올 때 `slideIn`이 `bar` 변경보다 먼저 닿아야 그림에 탭바가 보이는 채로 찍힌다. React에서는 자식의 layout effect가 부모보다 먼저 돌아서, 화면 스택이 자식이고 `state`를 보내는 쪽이 부모면 순서가 맞는다.
- 들어오는 중에는 손짓을 받지 않는다. 그때 뜬 그림에는 덜 들어온 화면이 찍힌다.
- 초점이 간 입력칸은 `begin`에서 `blur`한다. 키보드가 올라온 채로 화면이 바뀌면 iOS가 스크롤을 옮긴다. 같은 까닭으로 입력칸에 자동으로 초점이 가는 화면은 들어오는 움직임을 건너뛴다.
- 끝에 손이 닿을 때 앞 화면을 미리 깐다. 숨겨 둔 화면을 꺼내 배치하는 일이 밀기 시작하는 프레임에 몰리면 출발이 걸린다. 웹은 왼쪽 24px 안의 `touchstart`에서 앞 화면을 `opacity: 0`으로 깔아 두고, 밀지 않으면 0.4초 뒤 걷는다.
- `touchmove`를 막을 수 있게 듣지 않는다. 그렇게 들으면 화면 어디를 끌든 스크롤이 리스너의 답을 기다렸다 시작한다. 손짓을 앱이 받으면 웹은 `touchmove`를 아예 듣지 않아도 된다.
- 팝업이 열렸거나 쓰던 내용이 있는 화면에서는 `slideBack`을 끈다. 밀어서 나가면 나가도 되는지 물어볼 틈이 없어서다.
- 문서가 새로 열리면 `slideBack`을 끈다. 웹이 다시 `state`를 보낼 때까지는 앱이 부를 함수가 아직 안 생겼다.

## 예전 앱과 같이 가기

웹은 앱의 `appInfo`가 돌려주는 `capabilities`를 보고 방식을 고른다. 웹은 스토어 심사 없이 바로 나가서, 예전 앱에서도 돌아야 한다.

| capability | 있을 때 | 없을 때 |
| --- | --- | --- |
| `swipeBack` | 손짓을 앱이 받는다 | 웹이 `touchmove`로 직접 민다 |
| `slideIn`, `slideBack` | 들어오고 버튼으로 나가는 것을 앱이 옮긴다 | 웹이 CSS transition으로 움직인다 |

처음부터 새로 만드는 앱이면 웹의 예전 방식은 만들지 않아도 된다. 그래도 앱이 `false`로 답하거나 답이 없을 때 움직임 없이 화면만 바꾸는 길은 남겨 둔다.

## 확인 방법

- 웹 쪽 순서는 Playwright WebKit으로 본다. `window.webkit.messageHandlers`를 흉내 내고, `slideIn`과 `slideBack`을 받으면 앱의 순서대로 `todSlideIn()`과 `todSwipeBack()`을 불러 준다.
- 앱 쪽은 시뮬레이터에서 직접 누르고 민다. 도중의 모습은 `xcrun simctl io <udid> recordVideo`로 찍어서 `ffmpeg`으로 프레임을 나눠 본다.
- 볼 것은 아래와 같다.
  - 들어올 때 앞 화면이 탭바와 함께 왼쪽으로 밀리는가
  - 나갈 때 탭바가 앞 화면과 같이 보이는가
  - 조금 밀고 놓으면 제자리로 돌아오고 탭바가 다시 숨는가
  - 들어오자마자 뒤로 눌러도 멈추지 않는가
  - 뒤로 가기를 연달아 눌러도 한 번만 돌아가는가
  - 왼쪽 끝에서 세로로 끌면 스크롤이 되는가
- 120Hz는 실제 기기에서만 볼 수 있다.

## 옮길 때 순서

1. 웹이 앞 화면을 숨겨 두고 다시 꺼낼 수 있게 한다. 화면 스택과 스크롤 복원이 먼저다.
2. 앱에서 웹뷰와 탭바를 `stage` 하나에 담는다.
3. `Info.plist`에 `CADisableMinimumFrameDurationOnPhone`을 넣는다.
4. 앱에서 웹의 함수를 timeout과 함께 부르는 통로를 만든다.
5. 왼쪽 끝 손짓부터 붙인다. 웹의 `begin`, `back`, `stay`와 앱의 `beginExit`, `finishExit`다.
6. 뒤로 가기 버튼을 붙인다. 5번을 그대로 쓴다.
7. 들어오는 움직임을 붙인다. 웹의 `staged`와 `todSlideIn`, 앱의 `slideIn`이다.
8. 탭바가 있으면 옮기는 동안 움직임 없이 바뀌게 한다.
9. 웹을 먼저 배포하고 앱을 TestFlight에 올려 기기에서 본다. 웹은 capability가 없는 앱에서 예전처럼 돌아야 한다.

## 남는 한계

- 바텀시트, 팝업, 화면 안의 CSS 움직임은 웹이 그려서 60Hz다.
- 들어올 때는 웹이 새 화면을 그릴 때까지 두 프레임쯤 기다렸다가 움직이기 시작한다.
- 들어오는 0.42초 동안은 왼쪽 끝 손짓을 받지 않는다.
- 그림은 뜬 순간의 모습이라, 나가는 동안 지금 화면의 영상이나 애니메이션은 멈춰 보인다.

## 이 저장소의 파일

| 파일 | 들어 있는 것 |
| --- | --- |
| `apps/ios/ThreadOfDestiny/ScreenSlide.swift` | 그림을 뜨고 옮기는 컨트롤러, 움직임의 값 |
| `apps/ios/ThreadOfDestiny/WebShell.swift` | 웹과 주고받는 메시지, `asksWeb` |
| `apps/ios/ThreadOfDestiny/ShellTabBar.swift` | 탭바와 웹뷰를 담는 컨트롤러, `setBarShown` |
| `apps/ios/Config/Info.plist` | `CADisableMinimumFrameDurationOnPhone` |
| `apps/web/src/app/components/ScreenStack.tsx` | 화면을 붙잡고 푸는 일, `todSwipeBack`, `todSlideIn` |
| `apps/web/src/app/screenStack.ts` | 화면 스택, 뒤로 가는 기준과 시간 |
| `apps/web/src/app/App.tsx` | capability를 보고 방식을 고르는 곳, `state` 메시지 |
| `apps/ios/README.md` | 메시지 표와 "화면이 들어오고 나가는 움직임" 절 |
