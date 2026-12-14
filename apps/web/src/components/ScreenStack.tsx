import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import {
  decidesBack,
  setSwipingBack,
  settleMs,
  ScreenActiveContext,
  SLIDE_EASING,
  swipeVelocity,
  VELOCITY_WINDOW,
  type IScreenEntry,
  type ISwipeSample,
} from "../screenStack";
import { isOverlayOpen } from "./ui";

/** 왼쪽 끝에서 이만큼 안쪽에서 시작한 터치만 뒤로 가기로 본다 */
const EDGE = 24;
/** 밑에 깔린 앞 화면은 지금 화면보다 덜 움직여서 iOS처럼 뒤에서 따라 나온다 */
const UNDER_SHIFT = 0.3;
// 두 화면이 같은 종이 색이라 위 화면 왼쪽에 그림자를 드리워 경계를 낸다. 어두운 테마에서는 그림자가 묻혀서 선도 한 줄 긋는다.
const EDGE_SHADOW = "-1px 0 0 var(--color-line), -6px 0 24px rgb(0 0 0 / 0.12)";

/** 붙잡아서 가로로 움직이는 두 화면. x는 위 화면이 오른쪽으로 밀린 거리다 */
interface ISlide {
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
  });
  (screen.firstElementChild as HTMLElement | null)?.style.setProperty("margin-top", `${-scrollY}px`);
};

const release = (screen: HTMLElement) => {
  screen.removeAttribute("style");
  (screen.firstElementChild as HTMLElement | null)?.style.removeProperty("margin-top");
};

const place = ({ active, under, width }: ISlide, x: number) => {
  active.style.transform = `translateX(${x}px)`;
  under.style.transform = `translateX(${(x - width) * UNDER_SHIFT}px)`;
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
 * onBackDecided는 손을 떼서 뒤로 가기로 정해진 순간 돌아갈 주소로 부른다. 돌려준 함수는 뒤로 가지 못하고 제자리로 돌아올 때 부른다
 */
export const ScreenStack = ({
  screens,
  swipeEnabled,
  render,
  onBackDecided,
}: {
  screens: IScreenEntry[];
  swipeEnabled: boolean;
  render: (path: string) => ReactNode;
  onBackDecided?: (path: string) => (() => void) | undefined;
}) => {
  const nodes = useRef(new Map<number, HTMLElement>());
  const shownIdRef = useRef<number | undefined>(undefined);
  const screensRef = useRef(screens);
  screensRef.current = screens;
  const onBackDecidedRef = useRef(onBackDecided);
  onBackDecidedRef.current = onBackDecided;
  /** 붙잡혀 있는 화면. 있는 동안은 새로 밀지 못한다 */
  const slideRef = useRef<ISlide | undefined>(undefined);
  const timerRef = useRef<number | undefined>(undefined);

  /** 붙잡은 화면을 풀어 원래 흐름으로 돌린다. scrollY를 주면 위 화면의 창 스크롤도 되돌린다 */
  const letGo = (scrollY?: number) => {
    window.clearTimeout(timerRef.current);
    slideRef.current = undefined;
    nodes.current.forEach(release);
    setSwipingBack(false);
    if (scrollY !== undefined) window.scrollTo(0, scrollY);
  };

  const hold = (scrollY: number) => {
    const list = screensRef.current;
    const active = list.at(-1);
    const under = list.at(-2);
    const activeNode = active && nodes.current.get(active.id);
    const underNode = under && nodes.current.get(under.id);
    if (!activeNode || !underNode) return undefined;
    setSwipingBack(true);
    freeze(underNode, under.scrollY, 1);
    freeze(activeNode, scrollY, 2);
    activeNode.style.boxShadow = EDGE_SHADOW;
    const slide: ISlide = { active: activeNode, under: underNode, underPath: under.path, width: window.innerWidth, scrollY };
    slideRef.current = slide;
    return slide;
  };

  /** 손을 뗀 자리에서 끝까지 보낸다. goesBack이면 다 빠진 뒤 앞 화면으로 돌아가고, 아니면 제자리로 돌아와 푼다 */
  const settle = (slide: ISlide, goesBack: boolean, ms: number) => {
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

  // 보이는 화면이 바뀌면 그리기 전에 붙잡아 둔 것을 풀고, 숨겨 뒀다 다시 보이는 화면은 떠날 때의 스크롤로 되돌린다.
  const drawnIdsRef = useRef(new Set<number>());
  useLayoutEffect(() => {
    const active = screens.at(-1);
    const drawnIds = drawnIdsRef.current;
    drawnIdsRef.current = new Set(screens.map(entry => entry.id));
    if (!active || shownIdRef.current === active.id) return;
    const isFirst = shownIdRef.current === undefined;
    shownIdRef.current = active.id;
    letGo();
    if (isFirst) return;
    // 새로 만든 화면은 맨 위에서, 숨겨 뒀던 화면은 떠날 때의 스크롤에서 시작한다.
    window.scrollTo(0, drawnIds.has(active.id) ? active.scrollY : 0);
  }, [screens]);

  useEffect(() => {
    // 뒤로 가기에서 브라우저가 스크롤을 따로 되돌리면 위에서 되돌린 값과 다투어서 직접 맡는다.
    history.scrollRestoration = "manual";
    return () => letGo();
  }, []);

  // touchmove를 막을 수 있게 들으면 화면 어디를 끌든 스크롤이 이 리스너의 답을 기다렸다가 시작한다. 밀어서 돌아갈 화면이 있을 때만 듣는다.
  useEffect(() => {
    if (!swipeEnabled) return;
    let start: { x: number; y: number; scrollY: number } | undefined;
    let drag: { slide: ISlide; originX: number; samples: ISwipeSample[] } | undefined;

    const onStart = (event: TouchEvent) => {
      start = undefined;
      if (slideRef.current || isOverlayOpen() || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      if (touch.clientX > EDGE) return;
      start = { x: touch.clientX, y: touch.clientY, scrollY: window.scrollY };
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
        const slide = hold(start.scrollY);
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
      if (!current) return;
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
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onCancel);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
      // 끌고 있는 중에 팝업이 떠서 밀 수 없게 되면 손을 떼도 알 길이 없어서 바로 제자리로 돌린다.
      if (drag) letGo(drag.slide.scrollY);
    };
  }, [swipeEnabled]);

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
