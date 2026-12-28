import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  decidesBack,
  isUpward,
  setScreenHeld,
  setStackHandle,
  settleMs,
  ScreenActiveContext,
  SLIDE_EASING,
  SLIDE_MOTION,
  SLIDE_MS,
  swipeVelocity,
  takeUpward,
  underScreenOf,
  VELOCITY_WINDOW,
  type IScreenEntry,
  type ISwipeSample,
} from "@/app/screenStack";
import { scrollPageTo } from "@/shared/lib/bodyLock";
import { callNative } from "@/shared/lib/shell";
import { isOverlayOpen } from "@/shared/ui/ui";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

/** 왼쪽 끝에서 이만큼 안쪽에서 시작한 터치만 뒤로 가기로 본다 */
const EDGE = 24;
// 두 화면이 같은 종이 색이라 위 화면 왼쪽에 그림자를 드리워 경계를 낸다. 어두운 테마에서는 그림자가 묻혀서 선도 한 줄 긋는다.
const EDGE_SHADOW = "-1px 0 0 var(--color-line), -6px 0 24px rgb(0 0 0 / 0.12)";

/** 붙잡아서 가로로 움직이는 두 화면. x는 위 화면이 오른쪽으로 밀린 거리다 */
interface ISlide {
  /**
   * in은 새 화면이 들어오는 중, drag는 손으로 끄는 중, out은 손을 뗐거나 버튼을 눌러 마저 움직이는 중이다.
   * peek은 앱이 지금 화면의 그림을 빼고 있어서 앞 화면만 깔아 둔 동안, staged는 앱이 앞 화면의 그림을 뜰 때까지 새 화면을 가려 둔 동안이다
   */
  kind: "in" | "drag" | "out" | "peek" | "staged";
  active: HTMLElement;
  under: HTMLElement;
  underPath: string;
  width: number;
  /** 붙잡기 전 위 화면의 창 스크롤. 제자리로 돌아오면 되돌린다 */
  scrollY: number;
}

/**
 * 화면을 붙잡는다. 창 스크롤로 움직이던 화면을 그 자리에 멈춘 채 화면에 고정해서 가로로 밀 수 있게 한다.
 * 안쪽은 transform 대신 margin으로 올린다. transform이면 화면 안 fixed 머리가 그 안쪽을 기준으로 잡혀 같이 올라간다
 */
const freeze = (screen: HTMLElement, scrollY: number, zIndex: number) => {
  Object.assign(screen.style, {
    display: "block",
    position: "fixed",
    inset: "0",
    overflow: "hidden",
    zIndex: String(zIndex),
    background: "var(--color-paper)",
    willChange: "transform",
    transition: "none",
    opacity: "",
  });
  (screen.firstElementChild as HTMLElement | null)?.style.setProperty("margin-top", `${-scrollY}px`);
};

const release = (screen: HTMLElement) => {
  screen.removeAttribute("style");
  (screen.firstElementChild as HTMLElement | null)?.style.removeProperty("margin-top");
};

const painted = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// 입력칸에 초점이 간 화면을 옆에서 들여오면 iOS가 키보드를 올리며 그 칸을 보여 주려고 움직이는 화면을 따라 스크롤한다.
const hasFocusedField = (screen: HTMLElement) => {
  const focused = document.activeElement;
  return focused instanceof HTMLElement && screen.contains(focused) && focused.matches("input, textarea, select, [contenteditable]");
};

const place = ({ active, under, width }: ISlide, x: number) => {
  active.style.transform = `translateX(${x}px)`;
  under.style.transform = `translateX(${(x - width) * SLIDE_MOTION.underShift}px)`;
};

// transform만 transition으로 움직여서 메인 스레드가 바빠도 끊기지 않는다.
const glide = (slide: ISlide, x: number, ms: number) => {
  const transition = `transform ${ms}ms ${SLIDE_EASING}`;
  slide.active.style.transition = transition;
  slide.under.style.transition = transition;
  place(slide, x);
};

/**
 * 쌓아 둔 화면을 그린다. 맨 끝 화면만 보이고 나머지는 숨긴 채 살아 있다.
 * swipeEnabled면 왼쪽 끝에서 밀어 바로 앞 화면으로 돌아간다. 밀어 넘기면 history.back()을 부르고, 주소가 바뀌면 그 화면이 그대로 남는다.
 * 그때는 goBack()으로 돌아갈 때도 같은 움직임으로 빠진다. slidesIn이면 지금 화면이 새로 쌓일 때 오른쪽에서 들어온다.
 * touchSwipe가 false면 손짓은 앱이 받아서 지금 화면의 그림을 밀고(apps/ios의 ScreenSlide.swift), 여기서는 window.todSwipeBack으로 앞 화면만 깔았다 걷는다.
 * appSlides면 들어오는 것과 버튼으로 나가는 것도 앱이 옮긴다. 들어올 때는 앱이 웹뷰를 통째로 밀어 넣어서, 여기서는 움직임 없이 새 화면으로 바꾸기만 한다.
 * slidesUp이면 markUpward로 알리고 바꿔치기하거나 여러 단계를 되돌아간 윗 단계 화면이 왼쪽에서 나온다.
 * onBackDecided는 뒤로 가기로 정해진 순간 돌아갈 주소로 부른다. 돌려준 함수는 뒤로 가지 못하고 제자리로 돌아올 때 부른다
 */
export const ScreenStack = ({
  screens,
  swipeEnabled,
  touchSwipe,
  appSlides,
  slidesIn,
  slidesUp,
  render,
  onBackDecided,
}: {
  screens: IScreenEntry[];
  swipeEnabled: boolean;
  touchSwipe: boolean;
  appSlides: boolean;
  slidesIn: boolean;
  slidesUp: boolean;
  render: (path: string) => ReactNode;
  onBackDecided?: (path: string) => (() => void) | undefined;
}) => {
  const nodes = useRef(new Map<number, HTMLElement>());
  const shownIdRef = useRef<number | undefined>(undefined);
  const screensRef = useLatestRef(screens);
  const swipeEnabledRef = useLatestRef(swipeEnabled);
  const slidesInRef = useLatestRef(slidesIn);
  const slidesUpRef = useLatestRef(slidesUp);
  const appSlidesRef = useLatestRef(appSlides);
  const onBackDecidedRef = useLatestRef(onBackDecided);
  /** 붙잡혀 있는 화면. 들어오는 중이 아니면 그동안 새로 밀지 못한다 */
  const slideRef = useRef<ISlide | undefined>(undefined);
  const timerRef = useRef<number | undefined>(undefined);
  /** 밀기 전에 미리 깔아 둔 앞 화면 */
  const warmRef = useRef<HTMLElement | undefined>(undefined);
  const coolTimerRef = useRef<number | undefined>(undefined);
  const peekUndoRef = useRef<(() => void) | undefined>(undefined);
  /** 앱에 버튼으로 나가는 움직임을 맡기고 답을 기다리는 동안 */
  const isBackPendingRef = useRef(false);

  /** 붙잡은 화면을 풀어 원래 흐름으로 돌린다. scrollY를 주면 위 화면의 창 스크롤도 되돌린다 */
  const letGo = (scrollY?: number) => {
    window.clearTimeout(timerRef.current);
    window.clearTimeout(coolTimerRef.current);
    warmRef.current = undefined;
    slideRef.current = undefined;
    nodes.current.forEach(release);
    setScreenHeld(false);
    if (scrollY !== undefined) scrollPageTo(scrollY);
  };

  const hold = (kind: ISlide["kind"], scrollY: number) => {
    const list = screensRef.current;
    const active = list.at(-1);
    const under = list.at(-2);
    const activeNode = active && nodes.current.get(active.id);
    const underNode = under && nodes.current.get(under.id);
    if (!activeNode || !underNode) return undefined;
    window.clearTimeout(coolTimerRef.current);
    warmRef.current = undefined;
    setScreenHeld(true);
    freeze(underNode, under.scrollY, 1);
    freeze(activeNode, scrollY, 2);
    activeNode.style.boxShadow = EDGE_SHADOW;
    const slide: ISlide = { kind, active: activeNode, under: underNode, underPath: under.path, width: window.innerWidth, scrollY };
    slideRef.current = slide;
    return slide;
  };

  // 숨겨 둔 화면을 꺼내 배치하는 일이 밀기 시작하는 프레임에 몰리면 출발이 걸려서, 왼쪽 끝에 손이 닿을 때 보이지 않게 먼저 깔아 둔다.
  const warm = () => {
    const under = underScreenOf(screensRef.current);
    const node = under && nodes.current.get(under.id);
    if (!node || slideRef.current) return;
    window.clearTimeout(coolTimerRef.current);
    freeze(node, under.scrollY, -1);
    node.style.opacity = "0";
    warmRef.current = node;
  };

  // 앱이 손짓을 가져가면 touchcancel이 앱의 밀기 시작 알림보다 먼저 와서 조금 기다렸다 걷는다.
  const cool = () => {
    window.clearTimeout(coolTimerRef.current);
    coolTimerRef.current = window.setTimeout(() => {
      if (!slideRef.current && warmRef.current) release(warmRef.current);
      warmRef.current = undefined;
    }, 400);
  };

  /** 손을 뗀 자리에서 끝까지 보낸다. goesBack이면 다 빠진 뒤 앞 화면으로 돌아가고, 아니면 제자리로 돌아와 푼다 */
  const settle = (slide: ISlide, goesBack: boolean, ms: number) => {
    slide.kind = "out";
    // 미끄러지는 동안 눌린 버튼이 주소를 바꾸면 뒤이은 history.back()이 엉뚱한 화면으로 간다.
    slide.active.style.pointerEvents = "none";
    glide(slide, goesBack ? slide.width : 0, ms);
    const undoBack = goesBack ? onBackDecidedRef.current?.(slide.underPath) : undefined;
    timerRef.current = window.setTimeout(() => {
      if (!goesBack) return letGo(slide.scrollY);
      // 주소가 바뀌면 아래 layout effect가 붙잡은 것을 푼다. 바뀌지 않으면 원래 화면으로 되돌린다.
      history.back();
      timerRef.current = window.setTimeout(() => {
        undoBack?.();
        letGo(slide.scrollY);
      }, 1000);
    }, ms);
  };

  /**
   * 바꿔치기로 올라간 윗 단계 화면을 뒤로 갈 때 밑에서 따라 나오는 화면처럼 왼쪽에서 밀어 넣는다.
   * 떠난 화면은 이미 지워져서 그 자리가 잠깐 비어 보이지만, 오른쪽에서 들어오면 앞으로 가는 것처럼 보여서 이 방향으로 둔다
   */
  const slideUp = (node: HTMLElement, scrollY: number) => {
    const width = window.innerWidth;
    setScreenHeld(true);
    freeze(node, scrollY, 1);
    // 들어오는 중으로 두면 그사이 밀기 시작해도 마저 들어온 것으로 치고 거기서부터 민다.
    slideRef.current = { kind: "in", active: node, under: node, underPath: "", width, scrollY };
    node.style.transform = `translateX(${-width * SLIDE_MOTION.underShift}px)`;
    void node.offsetWidth;
    node.style.transition = `transform ${SLIDE_MS}ms ${SLIDE_EASING}`;
    node.style.transform = "translateX(0px)";
    timerRef.current = window.setTimeout(() => letGo(scrollY), SLIDE_MS);
  };

  // 보이는 화면이 바뀌면 그리기 전에 붙잡아 둔 것을 풀고, 숨겨 뒀다 다시 보이는 화면은 떠날 때의 스크롤로 되돌린다.
  const drawnIdsRef = useRef(new Set<number>());
  useLayoutEffect(() => {
    const active = screens.at(-1);
    const drawnIds = drawnIdsRef.current;
    drawnIdsRef.current = new Set(screens.map(entry => entry.id));
    if (!active || shownIdRef.current === active.id) return;
    const previousId = shownIdRef.current;
    shownIdRef.current = active.id;
    letGo();
    const wentUp = takeUpward(active.path);
    if (previousId === undefined) return;
    // 숨겨 뒀던 화면은 떠날 때의 스크롤에서 시작한다. 새로 만든 화면은 맨 위에서 시작하고, 탭 첫 화면만 그 탭을 떠날 때의 스크롤을 받아 온다.
    const isNew = !drawnIds.has(active.id);
    // 창을 연 채 떠났던 화면은 이보다 먼저 body를 다시 붙잡아서, 창을 닫을 때 돌아갈 자리까지 되돌려야 한다.
    scrollPageTo(active.scrollY);
    if (wentUp && slidesUpRef.current && !isOverlayOpen() && !prefersReducedMotion()) {
      const node = nodes.current.get(active.id);
      if (node) slideUp(node, active.scrollY);
      return;
    }
    // 방금 보던 화면 위에 새로 쌓인 화면만 오른쪽에서 들어온다. 주소를 바꿔치기했거나 팝업이 떠 있으면 바로 바꾼다.
    const under = screens.at(-2);
    if (!isNew || !slidesInRef.current || under?.id !== previousId || isOverlayOpen() || prefersReducedMotion()) return;
    // 머리의 뒤로 가기 버튼이 윗 단계 화면을 새로 연 것이면 앞으로 들어오는 움직임이 방향과 맞지 않는다.
    if (isUpward(under.path, active.path)) return;
    const node = nodes.current.get(active.id);
    if (!node || hasFocusedField(node)) return;
    const slide = hold(appSlidesRef.current ? "staged" : "in", 0);
    if (!slide) return;
    if (slide.kind === "staged") {
      // 앱이 앞 화면의 그림을 뜨기 전에 새 화면이 보이면 새 화면이 찍힌다. 새 화면은 안 보이게 깔아서 배치만 미리 끝낸다.
      slide.active.style.opacity = "0";
      const reveal = () => {
        if (slideRef.current === slide) letGo();
      };
      // 앱은 그림을 뜬 뒤 todSlideIn을 부른다. 맡지 못했거나 부르지 않으면 움직임 없이 새 화면을 보여 준다.
      timerRef.current = window.setTimeout(reveal, 600);
      void callNative<boolean>({ type: "slideIn" })
        .catch(() => false)
        .then(moved => {
          if (!moved) reveal();
        });
      return;
    }
    place(slide, slide.width);
    // 여기서 한 번 계산하게 해야 오른쪽 밖에서 출발한다. 안 하면 처음부터 제자리에 그려진다.
    void node.offsetWidth;
    glide(slide, 0, SLIDE_MS);
    timerRef.current = window.setTimeout(() => letGo(), SLIDE_MS);
  }, [screens]);

  useEffect(() => {
    // 뒤로 가기에서 브라우저가 스크롤을 따로 되돌리면 위에서 되돌린 값과 다투어서 직접 맡는다.
    history.scrollRestoration = "manual";
    setStackHandle({
      slideBack: () => {
        const current = slideRef.current;
        // 이미 빠지는 중에 또 누르면 한 번만 돌아간다.
        if (isBackPendingRef.current || (current && current.kind !== "in")) return true;
        if (!swipeEnabledRef.current || isOverlayOpen() || prefersReducedMotion()) return false;
        if (current) letGo();
        if (appSlidesRef.current) {
          // 앱이 지금 화면의 그림을 빼면서 todSwipeBack으로 앞 화면을 깔고 돌아가게 한다. 앱이 맡지 못하면 움직임 없이 돌아간다.
          isBackPendingRef.current = true;
          void callNative<boolean>({ type: "slideBack" })
            .catch(() => false)
            .then(moved => {
              isBackPendingRef.current = false;
              if (!moved) history.back();
            });
          return true;
        }
        const slide = hold("out", window.scrollY);
        if (!slide) return false;
        place(slide, 0);
        void slide.active.offsetWidth;
        settle(slide, true, SLIDE_MS);
        return true;
      },
      underPath: () => underScreenOf(screensRef.current)?.path,
    });

    const peek = () => {
      // 들어오는 중에 뜬 그림에는 덜 들어온 화면이 찍혀 있어서 그동안은 밀지 않는다.
      if (slideRef.current || !swipeEnabledRef.current || isOverlayOpen()) return false;
      const slide = hold("peek", window.scrollY);
      if (!slide) return false;
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && slide.active.contains(focused)) focused.blur();
      // 지금 화면은 앱이 그림으로 덮어 밀고 있어서 화면 밖으로 치우고, 앞 화면을 제자리에 둔다. 그림자는 앱이 그림에 드리운다.
      slide.active.style.boxShadow = "none";
      place(slide, slide.width);
      peekUndoRef.current = onBackDecidedRef.current?.(slide.underPath);
      return true;
    };
    const unpeek = (goesBack: boolean) =>
      new Promise<boolean>(resolve => {
        const slide = slideRef.current;
        if (!slide || slide.kind !== "peek") return resolve(false);
        const undo = peekUndoRef.current;
        peekUndoRef.current = undefined;
        const stay = () => {
          undo?.();
          letGo(slide.scrollY);
        };
        if (!goesBack) {
          stay();
          return resolve(true);
        }
        slide.kind = "out";
        // 주소가 바뀌면 위 layout effect가 붙잡은 것을 푼다. 바뀌지 않으면 원래 화면으로 되돌린다.
        const onPop = () => {
          window.clearTimeout(timerRef.current);
          resolve(true);
        };
        window.addEventListener("popstate", onPop, { once: true });
        timerRef.current = window.setTimeout(() => {
          window.removeEventListener("popstate", onPop);
          stay();
          resolve(false);
        }, 1000);
        history.back();
      });
    // 앱(WebShell.swipeBack)이 부른다. 다시 그린 뒤에 답해서, 앱이 덮어 둔 그림을 걷을 때 밑이 이미 맞춰져 있다.
    const target = window as { todSwipeBack?: (phase: string) => Promise<boolean>; todSlideIn?: () => Promise<boolean> };
    target.todSwipeBack = async phase => {
      if (phase === "begin") return peek();
      const done = await unpeek(phase === "back");
      await painted();
      return done;
    };
    // 앱(WebShell.slideIn)이 앞 화면의 그림을 뜨고 웹뷰를 화면 밖으로 옮긴 뒤 부른다. 새 화면을 그린 뒤에 답해야 앱이 밀어 넣을 때 새 화면이 들어온다.
    target.todSlideIn = async () => {
      if (slideRef.current?.kind !== "staged") return false;
      letGo();
      await painted();
      return true;
    };
    return () => {
      delete target.todSwipeBack;
      delete target.todSlideIn;
      setStackHandle(undefined);
      letGo();
    };
  }, []);

  // touchmove를 막을 수 있게 들으면 화면 어디를 끌든 스크롤이 이 리스너의 답을 기다렸다가 시작한다. 웹이 직접 밀 때만, 밀어서 돌아갈 화면이 있을 때만 듣는다.
  useEffect(() => {
    if (!swipeEnabled) return;
    let start: { x: number; y: number; scrollY: number } | undefined;
    let drag: { slide: ISlide; originX: number; samples: ISwipeSample[] } | undefined;

    const onStart = (event: TouchEvent) => {
      start = undefined;
      const current = slideRef.current;
      if ((current && current.kind !== "in") || isOverlayOpen() || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      if (touch.clientX > EDGE) return;
      if (!current) warm();
      if (touchSwipe) start = { x: touch.clientX, y: touch.clientY, scrollY: window.scrollY };
    };

    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0]!;
      const dx = touch.clientX - start.x;
      const dy = Math.abs(touch.clientY - start.y);
      if (!drag) {
        // 세로로 먼저 움직이면 스크롤로 넘긴다.
        if (dy > 10 && dy > dx) {
          start = undefined;
          return;
        }
        if (dx < 8 || dx < dy) return;
        // 화면이 아직 들어오는 중이면 마저 들어온 것으로 치고 거기서부터 민다.
        if (slideRef.current) letGo();
        const slide = hold("drag", start.scrollY);
        if (!slide) {
          start = undefined;
          return;
        }
        // 알아채기까지 움직인 만큼은 빼서 화면이 그만큼 튀지 않고 손가락 밑에서 출발한다.
        drag = { slide, originX: touch.clientX, samples: [] };
      }
      if (event.cancelable) event.preventDefault();
      const x = Math.max(0, touch.clientX - drag.originX);
      drag.samples = [...drag.samples.filter(sample => event.timeStamp - sample.t <= VELOCITY_WINDOW), { x, t: event.timeStamp }];
      place(drag.slide, x);
    };

    const finish = (event: TouchEvent, isCancelled: boolean) => {
      const current = drag;
      start = undefined;
      drag = undefined;
      if (!current) return cool();
      const { slide, samples } = current;
      const x = samples.at(-1)?.x ?? 0;
      // 시스템이 터치를 가져가면 손을 뗀 것이 아니라서 제자리로 돌려놓는다.
      const velocity = isCancelled ? 0 : swipeVelocity(samples, event.timeStamp);
      const goesBack = !isCancelled && decidesBack(x, velocity, slide.width);
      settle(slide, goesBack, settleMs(goesBack ? slide.width - x : x, goesBack ? velocity : -velocity, slide.width));
    };
    const onEnd = (event: TouchEvent) => finish(event, false);
    const onCancel = (event: TouchEvent) => finish(event, true);

    document.addEventListener("touchstart", onStart, { passive: true });
    if (touchSwipe) document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onCancel);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
      // 끌고 있는 중에 팝업이 떠서 밀 수 없게 되면 손을 떼도 알 길이 없어서 바로 제자리로 돌린다.
      if (drag) letGo(drag.slide.scrollY);
      else if (!slideRef.current && warmRef.current) letGo();
    };
  }, [swipeEnabled, touchSwipe]);

  return (
    <>
      {screens.map((entry, index) => {
        const isActive = index === screens.length - 1;
        return (
          <div
            key={entry.id}
            data-screen={isActive ? "active" : "hidden"}
            aria-hidden={isActive ? undefined : true}
            inert={!isActive}
            ref={node => {
              if (node) nodes.current.set(entry.id, node);
              else nodes.current.delete(entry.id);
            }}
          >
            <div>
              <ScreenActiveContext value={isActive}>{render(entry.path)}</ScreenActiveContext>
            </div>
          </div>
        );
      })}
    </>
  );
};
