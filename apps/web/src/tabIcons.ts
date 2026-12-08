import type { TTabPath } from "./tabs";

/** 탭 아이콘의 선 하나. 24×24 칸에 그리는 SVG path이고, width가 없으면 TAB_ICON_STROKE 굵기로 긋는다 */
export interface ITabIconStroke {
  d: string;
  width?: number;
}

export const TAB_ICON_STROKE = 1.7;

/** 웹 하단 앱바와 iOS 앱 탭바가 같은 모양을 그린다. 앱은 state 메시지로 받아 경로를 직접 그린다 */
export const TAB_ICONS: Record<TTabPath, ITabIconStroke[]> = {
  "/": [{ d: "M6 3.5h10.5A1.5 1.5 0 0 1 18 5v15.5H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 1-2z" }, { d: "M5 18.5a2 2 0 0 1 2-2h11M9 8h5" }],
  "/calendar": [{ d: "M6.5 5h11a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" }, { d: "M3.5 10h17M8 3v4M16 3v4" }],
  // 정하자와 버킷리스트를 같이 두는 탭이라 둘이 나누는 이야기로 말풍선 두 개를 쓴다.
  "/decide": [
    { d: "M3.5 5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2V11a2 2 0 0 1-2 2H9l-3.5 3v-3a2 2 0 0 1-2-2z" },
    { d: "M18 8h.5a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2v3l-3.5-3h-4a2 2 0 0 1-2-2V16" },
    { d: "M7 8.3h.01M9.5 8.3h.01M12 8.3h.01", width: 2.2 },
  ],
  "/gifts": [{ d: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" }],
};
