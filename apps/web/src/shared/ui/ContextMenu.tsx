import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { placeMenu, type IMenuPlace, type IMenuSpot } from "@/shared/lib/menuPlace";
import { cx } from "./ui";

export interface IContextMenuItem {
  label: string;
  act: () => void;
}

/**
 * 길게 누르거나 PC에서 오른쪽 버튼으로 누른 곳 옆에 뜨는 메뉴. 하나를 고르거나 바깥을 누르거나 Esc를 누르면 닫힌다.
 * 바깥을 누른 것은 메뉴만 닫고 그 아래에 있는 것은 누르지 않는다
 */
export const ContextMenu = ({ label, spot, items, onClose }: { label: string; spot: IMenuSpot; items: IContextMenuItem[]; onClose: () => void }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<IMenuPlace>();
  // 길게 눌러 열면 손을 뗄 때 오는 클릭과 Android가 뒤이어 보내는 contextmenu가 바깥에 떨어진다. 바깥에서 누르기 시작했을 때만 닫는다.
  const isPressedOutsideRef = useRef(false);
  useLayoutEffect(() => {
    const menu = menuRef.current;
    // 커지며 나타나는 중이라 getBoundingClientRect는 줄어든 크기를 준다.
    if (menu) setPlace(placeMenu(spot, { width: menu.offsetWidth, height: menu.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
  }, [spot]);
  // 자리를 잡기 전에는 숨겨 둬서 초점을 받지 못한다. 초점이 뒤에 남으면 Enter가 메뉴 대신 뒤의 버튼을 누른다.
  const isPlaced = place !== undefined;
  useEffect(() => {
    if (!isPlaced) return;
    const opener = document.activeElement;
    menuRef.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isPlaced]);
  useEscapeKey(onClose);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Tab") {
      // 초점이 메뉴 뒤의 화면으로 빠져나가지 않게 닫는다.
      event.preventDefault();
      return onClose();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const buttons = [...(menuRef.current?.querySelectorAll("button") ?? [])];
    const next = buttons.indexOf(document.activeElement as HTMLButtonElement) + (event.key === "ArrowDown" ? 1 : -1);
    buttons.at(next % buttons.length)?.focus();
  };

  return (
    <div className="fixed inset-0 z-[45]">
      <div
        aria-hidden
        className="absolute inset-0 touch-none"
        onPointerDown={() => {
          isPressedOutsideRef.current = true;
        }}
        onClick={() => {
          if (isPressedOutsideRef.current) onClose();
        }}
        onContextMenu={event => {
          event.preventDefault();
          if (isPressedOutsideRef.current) onClose();
        }}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label={label}
        onKeyDown={handleKeyDown}
        onContextMenu={event => event.preventDefault()}
        className={cx(
          "absolute flex min-w-40 animate-[popover-in_180ms_ease-out] flex-col overflow-hidden rounded-2xl border border-line bg-card py-1 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)] select-none motion-reduce:animate-none",
          !place && "invisible",
        )}
        style={{ left: place?.left, top: place?.top, transformOrigin: place?.isAbove ? "bottom" : "top" }}
      >
        {items.map(({ label: itemLabel, act }) => (
          <button
            key={itemLabel}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              act();
            }}
            className="min-h-11 px-4 py-2.5 text-left text-[0.95rem] whitespace-nowrap hover:bg-ink/5 active:bg-ink/10"
          >
            {itemLabel}
          </button>
        ))}
      </div>
    </div>
  );
};
