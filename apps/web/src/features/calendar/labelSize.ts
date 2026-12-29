import { useLayoutEffect, useState } from "react";
import { storage } from "@/shared/lib/storage";

export type TLabelSize = "1" | "2" | "3" | "4";

/** 달력 칸 이름표의 글자 크기. scale을 글꼴마다 정한 기준 크기와 줄 높이에 곱한다 */
export const LABEL_SIZES: { id: TLabelSize; label: string; scale: number }[] = [
  { id: "1", label: "1", scale: 0.84 },
  { id: "2", label: "2", scale: 0.92 },
  { id: "3", label: "3", scale: 1 },
  { id: "4", label: "4", scale: 1.12 },
];

const LABEL_SIZE_KEY = "tod.calendarLabelSize";

export const findLabelSize = (id: string | null) => LABEL_SIZES.find(size => size.id === id) ?? LABEL_SIZES[1]!;

/** 글자 크기처럼 이 기기에서만 쓰는 취향이라 서버에 두지 않는다 */
export const useLabelSize = () => {
  const [size, setSize] = useState(() => findLabelSize(storage.get(LABEL_SIZE_KEY)));
  // 기준 크기가 html에 있어서 배율도 html에 넣어야 곱해진다. 처음 그릴 때 크기가 튀지 않게 화면에 나오기 전에 넣는다.
  useLayoutEffect(() => document.documentElement.style.setProperty("--calendar-label-scale", String(size.scale)), [size]);
  const pick = (id: TLabelSize) => {
    storage.set(LABEL_SIZE_KEY, id);
    setSize(findLabelSize(id));
  };
  return [size.id, pick] as const;
};
