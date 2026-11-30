import { describe, expect, it } from "vitest";
import { sha256Hex } from "./nonce";

describe("sha256Hex", () => {
  // 형식이 하나라도 다르면 서버의 nonce 비교에서 로그인이 막힌다.
  it("서버와 같은 소문자 hex를 만든다", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
