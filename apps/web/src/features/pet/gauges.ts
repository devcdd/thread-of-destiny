// 게이지가 이 값 이하면 아래 bottom 상태가 된다.
export const PET_STAT_LOW = 10;

export const GAUGES = [
  {
    key: "fullness",
    label: "배부름",
    color: "#f5a55a",
    bottom: "배고픔",
    line: "배고파서 힘이 없어…",
    face: { eyes: "teary", mouth: "drool" },
  },
  {
    key: "energy",
    label: "기운",
    color: "#8fb4e3",
    bottom: "수면부족",
    line: "잠이 부족해… 재워 줘",
    face: { eyes: "tired", mouth: "yawn" },
  },
  {
    key: "happiness",
    label: "기분",
    color: "#f3a6b8",
    bottom: "삐짐",
    line: "흥, 나 삐졌어!",
    face: { eyes: "angry", mouth: "frown" },
  },
] as const;

export type TGaugeKey = (typeof GAUGES)[number]["key"];
