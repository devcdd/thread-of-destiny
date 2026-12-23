import { describe, expect, it } from "vitest";
import { messagePartsOf } from "./messageParts";

const linksIn = (body: string) => messagePartsOf(body).flatMap(part => part.href ?? []);

describe("messagePartsOf", () => {
  it("주소가 없으면 글 하나로 둔다", () => expect(messagePartsOf("바다 가자\n응?")).toEqual([{ text: "바다 가자\n응?" }]));
  it("앞뒤 글과 주소를 나누고, 이어 붙이면 처음 글과 같다", () => {
    const body = "여기 어때? https://naver.me/abc123\n아니면 http://place.map.kakao.com/1?x=1&y=2 도 좋아";
    expect(linksIn(body)).toEqual(["https://naver.me/abc123", "http://place.map.kakao.com/1?x=1&y=2"]);
    expect(messagePartsOf(body).map(part => part.text).join("")).toBe(body);
  });
  it("문장 끝 부호와 감싼 괄호는 주소에서 뺀다", () => {
    expect(linksIn("(https://naver.me/abc) 여기, https://naver.me/def!")).toEqual(["https://naver.me/abc", "https://naver.me/def"]);
    expect(linksIn("https://ko.wikipedia.org/wiki/제주_(섬)")).toEqual(["https://ko.wikipedia.org/wiki/제주_(섬)"]);
  });
  it("http와 https가 아니거나 사이트 이름이 없으면 주소로 보지 않는다", () => {
    expect(linksIn("javascript:alert(1) ftp://a.b https:// naver.me/abc")).toEqual([]);
  });
});
