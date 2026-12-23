import { useLayoutEffect, useRef, type ReactNode } from "react";

/** 막대에서 남은 폭을 채우고 값을 같이 적는 버튼. 좁은 화면이나 큰 글자에서는 값이 다음 줄로 내려간다 */
export const PRICED_BUTTON = "h-full! min-w-0 flex-1 flex-wrap gap-y-0! px-3! leading-tight font-bold break-keep whitespace-normal!";

/**
 * 방과 시트가 만나는 줄에 뜨는 버튼 막대. 미리 보기 바로 아래라 목록을 가리지 않고, 그동안 쓰지 않는 게이지 줄을 덮는다.
 * 목록과 같이 밀리지 않게 스크롤 칸이 아니라 PetSheet에 맞춰 놓는다. 그래서 스크롤 칸(PanelScroll)에는 position을 주지 않는다
 */
export const FloatingBar = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const hasFocusRef = useRef(false);
  // 저장이나 되돌리기를 누르면 막대째 사라져서, 키보드로 쓰던 사람은 다음 Tab에 화면 밖으로 나간다. 남아 있는 탭으로 초점을 옮긴다.
  useLayoutEffect(() => {
    const bar = ref.current;
    const page = bar?.closest("main");
    return () => {
      const focused = document.activeElement;
      if (!hasFocusRef.current || (focused !== document.body && !bar?.contains(focused))) return;
      requestAnimationFrame(() => [...(page?.querySelectorAll<HTMLElement>('[role="tab"][aria-selected="true"]') ?? [])].at(-1)?.focus({ preventScroll: true }));
    };
  }, []);
  return (
    // 어두운 화면에서는 ink가 밝은 색이라 그림자가 빛처럼 보인다. 그래서 늘 검정으로 드리운다.
    <div
      ref={ref}
      onFocus={() => (hasFocusRef.current = true)}
      // 저장하는 동안 꺼진 버튼은 누르지 않아도 초점을 잃는다. 그때는 막대에 있던 것으로 친다.
      onBlur={({ target }) => (hasFocusRef.current = target.matches(":disabled"))}
      className="absolute inset-x-3 -top-2.5 z-20 flex h-14 items-center gap-2 rounded-full border border-line bg-card p-1.5 shadow-lg shadow-black/20 motion-safe:animate-[gift-open_220ms_ease-out]"
    >
      {children}
    </div>
  );
};
