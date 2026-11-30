import { useEffect, useState } from "react";
import { applyHandFont, findHandFont } from "./fonts";
import { nativeApp } from "./nativeApp";

export type TFont = "hand" | "sans";

export const FONT_OPTIONS: { id: TFont; label: string }[] = [
  { id: "hand", label: "손글씨" },
  { id: "sans", label: "프리텐다드" },
];

export type TTheme = "system" | "light" | "dark";

export const THEME_OPTIONS: { id: TTheme; label: string }[] = [
  { id: "system", label: "시스템" },
  { id: "light", label: "라이트" },
  { id: "dark", label: "다크" },
];

const THEME_KEY = "tod.theme";
const FONT_KEY = "tod.font";
const HAND_FONT_KEY = "tod.handFont";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장하지 못해도 지금 화면에는 적용된다.
  }
};

/** 글꼴은 이 기기에서만 쓰는 취향이라 서버에 두지 않는다 */
export const useFont = () => {
  const [font, setFont] = useState<TFont>(() => (read(FONT_KEY) === "sans" ? "sans" : "hand"));
  useEffect(() => {
    document.documentElement.dataset.font = font;
    write(FONT_KEY, font);
  }, [font]);
  return [font, setFont] as const;
};

/** 시스템을 고르면 기기 설정을 따른다. 색은 index.css가 data-theme을 보고 바꾼다 */
export const useTheme = () => {
  const [theme, setTheme] = useState<TTheme>(() => {
    const saved = read(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    write(THEME_KEY, theme);
    // 상태 표시줄과 앱 탭바 색도 같이 바꾼다.
    void nativeApp.setTheme(theme).catch(() => undefined);
  }, [theme]);
  return [theme, setTheme] as const;
};

/** 손글씨 모드에서 쓸 글꼴 후보 */
export const useHandFont = () => {
  const [handFont, setHandFont] = useState(() => findHandFont(read(HAND_FONT_KEY)));
  useEffect(() => {
    applyHandFont(handFont);
    write(HAND_FONT_KEY, handFont.id);
  }, [handFont]);
  return [handFont, (id: string) => setHandFont(findHandFont(id))] as const;
};
