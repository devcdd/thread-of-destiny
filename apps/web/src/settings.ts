import { useEffect, useState } from "react";

export type TFont = "hand" | "sans";

export const FONT_OPTIONS: { id: TFont; label: string }[] = [
  { id: "hand", label: "손글씨" },
  { id: "sans", label: "프리텐다드" },
];

const FONT_KEY = "tod.font";

const loadFont = (): TFont => {
  try {
    return localStorage.getItem(FONT_KEY) === "sans" ? "sans" : "hand";
  } catch {
    return "hand";
  }
};

/** 글꼴은 이 기기에서만 쓰는 취향이라 서버에 두지 않는다 */
export const useFont = () => {
  const [font, setFont] = useState<TFont>(loadFont);
  useEffect(() => {
    document.documentElement.dataset.font = font;
    try {
      localStorage.setItem(FONT_KEY, font);
    } catch {
      // 저장하지 못해도 지금 화면에는 적용된다.
    }
  }, [font]);
  return [font, setFont] as const;
};
