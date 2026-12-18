import { describe, expect, it } from "vitest";
import { inviteCodeFrom } from "./inviteCode";

describe("inviteCodeFrom", () => {
  it("초대 링크에서 코드를 꺼낸다", () => {
    expect(inviteCodeFrom("https://thread-of-destiny.cdd.co.kr/invite?code=AB23CD45EF")).toBe("AB23CD45EF");
    expect(inviteCodeFrom("https://thread-of-destiny.cdd.co.kr/invite?ref=kakao&code=ab23cd45ef")).toBe("AB23CD45EF");
  });

  it("링크가 든 메시지 전체를 붙여 넣어도 코드를 찾는다", () => {
    expect(inviteCodeFrom("서연님이 운명의 실로 초대했어요. https://x.example/invite?code=XY23ZZ 52분 동안 열 수 있어요.")).toBe("XY23ZZ");
  });

  it("앱 링크처럼 한 번 더 감싼 주소에서도 찾는다", () => {
    expect(inviteCodeFrom("threadofdestiny://open?path=%2Finvite%3Fcode%3DAB12")).toBe("AB12");
  });

  it("코드만 넣으면 띄어쓰기와 하이픈을 버리고 대문자로 받는다", () => {
    expect(inviteCodeFrom(" ab23 cd-45 ")).toBe("AB23CD45");
  });

  it("코드가 없는 글은 받지 않는다", () => {
    expect(inviteCodeFrom("")).toBeUndefined();
    expect(inviteCodeFrom("초대 받았어요")).toBeUndefined();
    expect(inviteCodeFrom("https://thread-of-destiny.cdd.co.kr/")).toBeUndefined();
  });
});
