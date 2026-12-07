import type { ReactNode } from "react";
import { haptic } from "../haptics";
import { openTab, type TRoute } from "../router";
import { CalendarIcon, cx, DecideIcon, DiaryIcon, MoreIcon } from "./ui";

type TTabPath = "/" | "/calendar" | "/decide" | "/gifts";

/** 웹 하단 앱바와 앱의 자체 탭바가 같은 탭을 쓴다. symbol은 앱 탭바의 SF Symbol 이름이다 */
export const APP_TABS: { path: TTabPath; label: string; symbol: string; activeSymbol: string }[] = [
  { path: "/", label: "끄적끄적", symbol: "book", activeSymbol: "book.fill" },
  { path: "/calendar", label: "캘린더", symbol: "calendar", activeSymbol: "calendar" },
  // checklist.checked는 채움 버전이 아니라 다른 기호라서, 앱 탭바가 갈아 끼울 때 라벨까지 한 번 깜빡인다.
  { path: "/decide", label: "정하자", symbol: "checklist", activeSymbol: "checklist" },
  // line.3.horizontal은 채움 버전이 없어서 고른 탭도 같은 기호를 쓴다.
  { path: "/gifts", label: "이것저것", symbol: "line.3.horizontal", activeSymbol: "line.3.horizontal" },
];

/** 탭에 없는 화면(패치노트 등)은 앱 탭바처럼 끄적끄적 탭에 둔다 */
export const activeTabOf = (route: TRoute): TTabPath => {
  if (route.name === "calendar") return "/calendar";
  if (route.name === "decide" || route.name === "decide-new" || route.name === "question" || route.name === "question-chat") return "/decide";
  if (["gifts", "gift-box", "pet", "settings", "stats", "map"].includes(route.name)) return "/gifts";
  return "/";
};

const ICONS: Record<TTabPath, ReactNode> = {
  "/": <DiaryIcon />,
  "/calendar": <CalendarIcon />,
  "/decide": <DecideIcon />,
  "/gifts": <MoreIcon />,
};

/** 탭에 붙는 숫자. 정하자는 내가 답할 질문 수, 이것저것은 열어 보지 않은 선물과 실타래 수다 */
export const tabBadgeOf = (path: TTabPath, counts: { waiting: number; unopened: number }) =>
  path === "/decide" ? counts.waiting : path === "/gifts" ? counts.unopened : 0;

/** 웹에서만 쓰는 하단 앱바. 앱은 자체 탭바로 같은 주소를 연다 */
export const BottomBar = ({ route, waiting, unopened }: { route: TRoute; waiting: number; unopened: number }) => {
  const active = activeTabOf(route);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t select-none [-webkit-touch-callout:none] border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-3xl">
        {APP_TABS.map(({ path, label }) => {
          const isActive = path === active;
          const badge = tabBadgeOf(path, { waiting, unopened });
          return (
            <button
              key={path}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                if (!isActive) haptic("selection");
                openTab(path);
              }}
              className={cx("relative flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[0.8rem]", isActive ? "text-ink" : "text-muted")}
            >
              {ICONS[path]}
              {/* 탭이 넷이라 좁은 화면에서 이름이 두 줄로 꺾이지 않게 줄을 막고 글자를 조금 줄인다. */}
              <span className={cx("whitespace-nowrap max-[400px]:text-[0.72rem] max-[400px]:tracking-tight", isActive && "font-bold")}>{label}</span>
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
