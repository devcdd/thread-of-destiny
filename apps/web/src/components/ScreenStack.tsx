import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { setSwipingBack, ScreenActiveContext, type IScreenEntry } from "../screenStack";
import { isOverlayOpen } from "./ui";

/** 왼쪽 끝에서 이만큼 안쪽에서 시작한 터치만 뒤로 가기로 본다 */
const EDGE = 24;
const DURATION = 260;
/** 밑에 깔린 앞 화면은 지금 화면보다 덜 움직여서 iOS처럼 뒤에서 따라 나온다 */
const UNDER_SHIFT = 0.3;
/** 밑 화면을 덮는 어둠. 다 밀면 걷힌다 */
const UNDER_DIM = 0.12;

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
  });
  (screen.firstElementChild as HTMLElement | null)?.style.setProperty("margin-top", `${-scrollY}px`);
};

const release = (screen: HTMLElement) => {
  screen.removeAttribute("style");
  delete screen.dataset.dim;
  (screen.firstElementChild as HTMLElement | null)?.style.removeProperty("margin-top");
};

const move = (active: HTMLElement, under: HTMLElement, dx: number, animate: boolean) => {
  const width = window.innerWidth;
  const transition = animate ? `transform ${DURATION}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : "none";
  active.style.transition = transition;
  under.style.transition = animate ? `${transition}, --screen-dim ${DURATION}ms` : "none";
  active.style.transform = `translateX(${dx}px)`;
  active.style.boxShadow = dx > 0 ? "-6px 0 24px rgb(0 0 0 / 0.12)" : "";
  under.style.transform = `translateX(${(dx - width) * UNDER_SHIFT}px)`;
  under.style.setProperty("--screen-dim", String(UNDER_DIM * (1 - Math.min(1, dx / width))));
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
  const swipeEnabledRef = useRef(swipeEnabled);
  swipeEnabledRef.current = swipeEnabled;
  const onBackDecidedRef = useRef(onBackDecided);
  onBackDecidedRef.current = onBackDecided;

  // 보이는 화면이 바뀌면 그리기 전에 붙잡아 둔 것을 풀고, 숨겨 뒀다 다시 보이는 화면은 떠날 때의 스크롤로 되돌린다.
  const drawnIdsRef = useRef(new Set<number>());
  useLayoutEffect(() => {
    const active = screens.at(-1);
    const drawnIds = drawnIdsRef.current;
    drawnIdsRef.current = new Set(screens.map(entry => entry.id));
    if (!active || shownIdRef.current === active.id) return;
    const isFirst = shownIdRef.current === undefined;
    shownIdRef.current = active.id;
    nodes.current.forEach(release);
    setSwipingBack(false);
    if (isFirst) return;
    // 새로 만든 화면은 맨 위에서, 숨겨 뒀던 화면은 떠날 때의 스크롤에서 시작한다.
    window.scrollTo(0, drawnIds.has(active.id) ? active.scrollY : 0);
  }, [screens]);

  useEffect(() => {
    // 뒤로 가기에서 브라우저가 스크롤을 따로 되돌리면 위에서 되돌린 값과 다투어서 직접 맡는다.
    history.scrollRestoration = "manual";
  }, []);

  useEffect(() => {
    let start: { x: number; y: number; scrollY: number } | undefined;
    let dragging: { active: HTMLElement; under: HTMLElement; underPath: string; samples: { x: number; t: number }[] } | undefined;
    let settling = false;

    const elementsOf = () => {
      const list = screensRef.current;
      const active = list.at(-1);
      const under = list.at(-2);
      const activeNode = active && nodes.current.get(active.id);
      const underNode = under && nodes.current.get(under.id);
      return activeNode && underNode && under ? { active: activeNode, under: underNode, underScrollY: under.scrollY, underPath: under.path } : undefined;
    };

    const onStart = (event: TouchEvent) => {
      start = undefined;
      if (settling || dragging || !swipeEnabledRef.current || isOverlayOpen() || event.touches.length !== 1) return;
      const touch = event.touches[0]!;
      if (touch.clientX > EDGE) return;
      start = { x: touch.clientX, y: touch.clientY, scrollY: window.scrollY };
    };

    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0]!;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!dragging) {
        // 세로로 먼저 움직이면 스크롤로 넘긴다.
        if (Math.abs(dy) > 10 && Math.abs(dy) > dx) {
          start = undefined;
          return;
        }
        if (dx < 8) return;
        const found = elementsOf();
        if (!found) {
          start = undefined;
          return;
        }
        setSwipingBack(true);
        freeze(found.under, found.underScrollY, 1);
        found.under.dataset.dim = "";
        freeze(found.active, start.scrollY, 2);
        dragging = { active: found.active, under: found.under, underPath: found.underPath, samples: [] };
      }
      event.preventDefault();
      const x = Math.max(0, dx);
      dragging.samples = [...dragging.samples.slice(-4), { x, t: event.timeStamp }];
      move(dragging.active, dragging.under, x, false);
    };

    const onEnd = () => {
      const current = dragging;
      const scrollY = start?.scrollY ?? 0;
      start = undefined;
      dragging = undefined;
      if (!current) return;
      const { samples } = current;
      const last = samples.at(-1) ?? { x: 0, t: 0 };
      const first = samples[0] ?? last;
      const velocity = last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
      const width = window.innerWidth;
      const goesBack = last.x > width * 0.35 || (velocity > 0.4 && last.x > 30);
      settling = true;
      move(current.active, current.under, goesBack ? width : 0, true);
      const undoBack = goesBack ? onBackDecidedRef.current?.(current.underPath) : undefined;
      window.setTimeout(() => {
        settling = false;
        if (goesBack) {
          // 주소가 바뀌면 위 layout effect가 붙잡은 것을 푼다. 바뀌지 않으면 원래 화면으로 되돌린다.
          history.back();
          window.setTimeout(() => {
            if (!current.active.isConnected || current.active.style.position !== "fixed") return;
            undoBack?.();
            release(current.active);
            release(current.under);
            setSwipingBack(false);
            window.scrollTo(0, scrollY);
          }, 1000);
          return;
        }
        release(current.active);
        release(current.under);
        setSwipingBack(false);
        window.scrollTo(0, scrollY);
      }, DURATION);
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
    };
  }, []);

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
