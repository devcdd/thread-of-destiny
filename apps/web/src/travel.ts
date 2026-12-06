export type TTravelerId = "turtle" | "rabbit" | "bolt" | "train" | "plane" | "rocket" | "light";

export interface ITraveler {
  id: TTravelerId;
  name: string;
  /** 시속(km/h) */
  kmh: number;
  /** 목록에서 속도 옆에 붙이는 설명 */
  note: string;
}

// 거북이는 육지 거북이 걷는 빠르기, 토끼는 산토끼가 가장 빨리 달릴 때, 볼트는 100m 세계 기록 9.58초의 평균 빠르기다.
// 로켓은 2026년 9월 처음 궤도에 오른 스타십 14번째 시험 비행의 고도(약 275km)에서 궤도를 도는 빠르기다.
export const TRAVELERS: ITraveler[] = [
  { id: "turtle", name: "거북이", kmh: 0.3, note: "엉금엉금" },
  { id: "rabbit", name: "토끼", kmh: 56, note: "깡충깡충" },
  { id: "bolt", name: "우사인 볼트", kmh: 37.6, note: "100m 9.58초로 쉬지 않고" },
  { id: "train", name: "기차", kmh: 100, note: "칙칙폭폭" },
  { id: "plane", name: "비행기", kmh: 900, note: "슝" },
  { id: "rocket", name: "로켓", kmh: 27_900, note: "스타십 궤도 비행 빠르기" },
  { id: "light", name: "빛", kmh: 299_792.458 * 3600, note: "초속 30만 km" },
];

export const travelSeconds = (km: number, kmh: number) => (km / kmh) * 3600;

const unit = (value: number, name: string) => (value > 0 ? `${value.toLocaleString("ko-KR")}${name}` : "");
const join = (...parts: string[]) => parts.filter(Boolean).join(" ");

/** 걸리는 시간을 큰 단위 두 개까지만 읽기 쉽게 쓴다(0.0011초, 12.5초, 21분 46초, 3시간 16분, 45일 9시간) */
export function formatTravelTime(seconds: number): string {
  if (seconds < 1) return `${Number(seconds.toPrecision(2)).toLocaleString("ko-KR", { maximumSignificantDigits: 2 })}초`;
  if (seconds < 60) return `${(Math.round(seconds * 10) / 10).toLocaleString("ko-KR")}초`;
  const total = Math.round(seconds);
  if (total < 3600) return join(unit(Math.floor(total / 60), "분"), unit(total % 60, "초"));
  const minutes = Math.round(seconds / 60);
  if (minutes < 24 * 60) return join(unit(Math.floor(minutes / 60), "시간"), unit(minutes % 60, "분"));
  const hours = Math.round(seconds / 3600);
  return join(unit(Math.floor(hours / 24), "일"), unit(hours % 24, "시간"));
}
