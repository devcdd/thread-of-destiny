import { createContext, useContext } from "react";

/** 버튼과 칸, 아이콘을 볼록한 입체로 그릴지. App이 연인 키우기와 만나기 화면에서만 켜고, 나머지 화면은 2D로 그린다 */
export const ReliefContext = createContext(false);

export const useIsRelief = () => useContext(ReliefContext);
