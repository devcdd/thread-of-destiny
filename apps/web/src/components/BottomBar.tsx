import { haptic } from "../haptics";
import { navigate, type TRoute } from "../router";
import { cx, DecideIcon, DiaryIcon } from "./ui";

/** 웹에서만 쓰는 하단 앱바. 앱은 자체 탭바로 같은 주소(/, /decide)를 연다 */
export const BottomBar = ({ route, waiting }: { route: TRoute; waiting: number }) => {
  // 앱 탭바처럼 우리 이거 정하자 밖의 화면(패치노트 등)은 일상 기록 탭에 둔다.
  const isDecide = route.name === "decide" || route.name === "decide-new" || route.name === "question" || route.name === "question-chat";
  const tabs = [
    { path: "/", label: "일상 기록", icon: <DiaryIcon />, isActive: !isDecide, badge: 0 },
    { path: "/decide", label: "우리 이거 정하자", icon: <DecideIcon />, isActive: isDecide, badge: waiting },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t select-none [-webkit-touch-callout:none] border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-3xl">
        {tabs.map(({ path, label, icon, isActive, badge }) => (
          <button
            key={path}
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => {
              if (!isActive) haptic("selection");
              navigate(path);
            }}
            className={cx("relative flex h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[0.8rem]", isActive ? "text-ink" : "text-muted")}
          >
            {icon}
            <span className={cx(isActive && "font-bold")}>{label}</span>
            {badge > 0 && (
              <span className="absolute top-2 left-1/2 ml-2.5 min-w-4.5 rounded-full bg-thread px-1 text-center font-sans text-[11px] leading-[18px] font-semibold text-white">
                {badge}
              </span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
};
