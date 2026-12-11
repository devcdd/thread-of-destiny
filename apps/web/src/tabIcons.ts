import type { TTabPath } from "./tabs";

/** 탭 아이콘의 선 하나. 24×24 칸에 그리는 SVG path이고, width가 없으면 TAB_ICON_STROKE 굵기로 긋는다 */
export interface ITabIconStroke {
  d: string;
  width?: number;
}

export const TAB_ICON_STROKE = 1.7;

/** 웹 하단 앱바와 iOS 앱 탭바가 같은 모양을 그린다. 앱은 state 메시지로 받아 경로를 직접 그린다 */
export const TAB_ICONS: Record<TTabPath, ITabIconStroke[]> = {
  "/": [{ d: "M16 4l4 4L8.5 19.5l-5 1 1-5z" }, { d: "M13.5 6.5l4 4" }, { d: "M13 20.5h7.5" }],
  "/calendar": [
    { d: "M6.5 5h11a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" },
    { d: "M3.5 10h17M8 3v4M16 3v4" },
    { d: "M15.5 15h.01", width: 2.6 },
  ],
  // 정하자와 버킷리스트를 같이 두는 탭이라 둘이 나누는 이야기로 하트가 든 말풍선을 쓴다.
  "/decide": [
    { d: "M6.5 4h11a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-6l-4.5 3.5V17h-.5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" },
    { d: "M12 13.8l-3.1-3a1.9 1.9 0 0 1 2.7-2.7l.4.4.4-.4a1.9 1.9 0 0 1 2.7 2.7z", width: 1.5 },
  ],
  // 선물, 먹도감, 지도, 설정처럼 성격이 다른 화면이 모인 탭이라 서로 다른 모양 넷으로 그린다.
  "/gifts": [
    { d: "M7.5 4a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7z" },
    { d: "M14.5 4.5h4a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" },
    { d: "M7.5 13.2l3.7 6.3H3.8z" },
    { d: "M16.5 13.5v6M13.5 16.5h6" },
  ],
};
