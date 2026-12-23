import { describe, expect, it } from "vitest";
import { dayCellLabel } from "./dayCellLabel";

describe("dayCellLabel", () => {
  it("몇 월 며칠인지와 칸에 넘쳐 +n으로 줄인 일정, 그림으로만 보이는 선물까지 읽는다", () => {
    const label = dayCellLabel("2026-12-25", {
      marks: ["100일", "크리스마스"],
      schedules: [
        { owner: "함께하는 일정", title: "저녁 약속" },
        { owner: "도윤의 일정", title: "회식" },
        { owner: "서연의 일정", title: "필라테스" },
      ],
      foods: ["마라탕"],
      giftCount: 2,
    });
    expect(label).toBe("2026년 12월 25일 금요일, 100일, 크리스마스, 함께하는 일정 저녁 약속, 도윤의 일정 회식, 서연의 일정 필라테스, 먹도감 마라탕, 선물 2개");
  });

  it("아무것도 없는 날은 날짜만 읽는다", () => {
    expect(dayCellLabel("2027-01-01", { marks: [], schedules: [], foods: [], giftCount: 0 })).toBe("2027년 1월 1일 금요일");
  });
});
