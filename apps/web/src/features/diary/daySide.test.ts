import { describe, expect, it } from "vitest";
import { sideForDay } from "./daySide";

const both = { hasMine: true, hasPartner: true, isPartnerNew: false, picked: undefined };

describe("sideForDay", () => {
  it("한 사람만 쓴 날은 고른 칸과 상관없이 그 글부터 보여 준다", () => {
    expect(sideForDay({ ...both, hasPartner: false, picked: "partner" })).toBe("mine");
    expect(sideForDay({ ...both, hasMine: false, picked: "mine" })).toBe("partner");
  });

  it("둘 다 쓴 날로 넘어가면 고른 칸으로 되돌린다", () => {
    expect(sideForDay({ ...both, picked: "partner" })).toBe("partner");
    expect(sideForDay({ ...both, picked: "mine" })).toBe("mine");
  });

  it("고른 적이 없으면 보던 칸을 그대로 둔다", () => {
    expect(sideForDay(both)).toBeUndefined();
    expect(sideForDay({ ...both, hasMine: false, hasPartner: false })).toBeUndefined();
  });

  it("아직 열지 않은 상대 글이 있으면 상대 칸부터 보여 준다", () => {
    expect(sideForDay({ ...both, isPartnerNew: true, picked: "mine" })).toBe("partner");
  });
});
