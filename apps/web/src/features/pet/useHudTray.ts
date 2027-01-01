import { useEffect, useId, useState } from "react";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { haptic } from "@/shared/lib/haptics";

/** 이 속성을 단 것 안을 누르면 바깥을 누른 것으로 치지 않는다. 버튼 줄과 펼친 판에 단다 */
export const HUD_ZONE = { "data-hud-zone": "" };

/** 버튼 묶음 가운데 지금 펼친 것. 한 번에 하나만 펼치고, 바깥을 누르거나 Esc를 누르면 접힌다 */
export const useHudTray = <T extends string>() => {
  const [open, setOpen] = useState<T>();
  const trayId = useId();
  const isOpen = open !== undefined;
  const close = () => setOpen(undefined);

  useEscapeKey(() => {
    // 판 안에 있던 초점은 판과 함께 사라져서, 펼쳤던 버튼으로 돌려놓는다.
    if (document.getElementById(trayId)?.contains(document.activeElement)) document.querySelector<HTMLElement>(`[aria-controls="${trayId}"]`)?.focus();
    close();
  }, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const closeOutside = ({ target }: PointerEvent) => {
      if (target instanceof Element && !target.closest("[data-hud-zone]")) close();
    };
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [isOpen]);

  return {
    open,
    close,
    toggle: (name: T) => {
      haptic("selection");
      setOpen(prev => (prev === name ? undefined : name));
    },
    /** 펼친 판에 달 id */
    trayId,
    /** 펼치는 버튼에 다는 속성 */
    expands: (name: T) => ({ "aria-expanded": open === name, "aria-controls": open === name ? trayId : undefined }),
  };
};

export type THudTray<T extends string> = ReturnType<typeof useHudTray<T>>;
