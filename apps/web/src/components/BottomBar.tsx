import type { ReactNode } from "react";
import { haptic } from "../haptics";
import { navigate, type TRoute } from "../router";
import { CalendarIcon, cx, DecideIcon, DiaryIcon } from "./ui";

type TTabPath = "/" | "/calendar" | "/decide";

/** 웹 하단 앱바와 앱의 자체 탭바가 같은 탭을 쓴다. symbol은 앱 탭바의 SF Symbol 이름이다 */
export const APP_TABS: { path: TTabPath; label: string; symbol: string; activeSymbol: string }[] = [
  { path: "/", label: "일상 기록", symbol: "book", activeSymbol: "book.fill" },
  { path: "/calendar", label: "캘린더", symbol: "calendar", activeSymbol: "calendar" },
  { path: "/decide", label: "우리 이거 정하자", symbol: "checklist", activeSymbol: "checklist.checked" },
];

/** 탭에 없는 화면(패치노트 등)은 앱 탭바처럼 일상 기록 탭에 둔다 */
export const activeTabOf = (route: TRoute): TTabPath => {
  if (route.name === "calendar") return "/calendar";
  if (route.name === "decide" || route.name === "decide-new" || route.name === "question" || route.name === "question-chat") return "/decide";
  return "/";
};

const ICONS: Record<TTabPath, ReactNode> = { "/": <DiaryIcon />, "/calendar": <CalendarIcon />, "/decide": <DecideIcon /> };

/** 웹에서만 쓰는 하단 앱바. 앱은 자체 탭바로 같은 주소를 연다 */
export const BottomBar = ({ route, waiting }: { route: TRoute; waiting: number }) => {
  const active = activeTabOf(route);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t select-none [-webkit-touch-callout:none] border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-3xl">
        {APP_TABS.map(({ path, label }) => {
          const isActive = path === active;
          const badge = path === "/decide" ? waiting : 0;
          return (
            <button
              key={path}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                if (!isActive) haptic("selection");
                // 탭끼리 옮긴 기록을 쌓으면 뒤로 가기가 앞 화면이 아니라 앞 탭으로 가서 바꿔 끼운다.
                navigate(path, { replace: true });
              }}
              className={cx("relative flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[0.8rem]", isActive ? "text-ink" : "text-muted")}
            >
              {ICONS[path]}
              <span className={cx(isActive && "font-bold")}>{label}</span>
              {badge > 0 && (
                <span className="absolute top-2 left-1/2 ml-2.5 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-paper">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
