import { storage } from "@/shared/lib/storage";

export type TLabelSize = "1" | "2" | "3" | "4";

/** 달력 칸 이름표의 글자 크기. scale을 글꼴마다 정한 기준 크기와 줄 높이에 곱하고, iOS 캘린더 위젯도 같은 값을 곱한다 */
export const LABEL_SIZES: { id: TLabelSize; label: string; scale: number }[] = [
  { id: "1", label: "1", scale: 0.84 },
  { id: "2", label: "2", scale: 0.92 },
  { id: "3", label: "3", scale: 1 },
  { id: "4", label: "4", scale: 1.12 },
];

const LABEL_SIZE_KEY = "tod.calendarLabelSize";

export const findLabelSize = (id: string | null) => LABEL_SIZES.find(size => size.id === id) ?? LABEL_SIZES[1]!;

export const savedLabelSize = () => findLabelSize(storage.get(LABEL_SIZE_KEY));

/** 글자 크기처럼 이 기기에서만 쓰는 취향이라 서버에 두지 않는다 */
export const saveLabelSize = (id: TLabelSize) => storage.set(LABEL_SIZE_KEY, id);
