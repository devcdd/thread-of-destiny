import { describe, expect, it } from "vitest";
import { errorText, TROUBLE_TEXT } from "@/shared/lib/errorText";
import { ApiError, parse } from "./client";

const failureOf = (response: Response) => parse(response).then(() => undefined, (reason: unknown) => reason);

describe("parse", () => {
  it("서버가 준 오류 문구를 그대로 쓴다", async () => {
    const reason = await failureOf(Response.json({ error: "질문을 찾지 못했어요" }, { status: 404 }));
    expect(reason).toBeInstanceOf(ApiError);
    expect(reason).toMatchObject({ status: 404, message: "질문을 찾지 못했어요" });
  });

  it("배포 중 프록시가 HTML로 답하면 상태 코드 대신 해요체 안내를 보여 준다", async () => {
    const reason = await failureOf(new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }));
    expect(reason).toMatchObject({ status: 502, message: TROUBLE_TEXT });
  });

  it("업로드 한도를 넘겨 막힌 413은 파일이 크다고 알린다", async () => {
    const reason = await failureOf(new Response("<html>413</html>", { status: 413 }));
    expect(reason).toMatchObject({ status: 413, message: "파일이 너무 커요. 더 작은 파일로 다시 해 주세요" });
  });

  it("빈 오류 문구는 없는 것으로 본다", async () => {
    const reason = await failureOf(Response.json({ error: " " }, { status: 500 }));
    expect(reason).toMatchObject({ message: TROUBLE_TEXT });
  });
});

describe("errorText", () => {
  it("문구가 없는 실패는 해요체 안내로 바꾼다", () => {
    expect(errorText(new Error("사진을 받지 못했어요"))).toBe("사진을 받지 못했어요");
    expect(errorText("denied")).toBe("denied");
    expect(errorText(new Error(""))).toBe(TROUBLE_TEXT);
    expect(errorText(undefined)).toBe(TROUBLE_TEXT);
  });
});
