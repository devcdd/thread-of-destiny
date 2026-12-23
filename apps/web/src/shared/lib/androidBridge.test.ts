import { describe, expect, it } from "vitest";
import { createAndroidHandler, type IAndroidPort } from "./androidBridge";

const setUp = () => {
  const sent: { id: number; message: unknown }[] = [];
  const port: IAndroidPort = { postMessage: text => void sent.push(JSON.parse(text)), onmessage: null };
  const handler = createAndroidHandler(port);
  const answer = (value: object) => port.onmessage?.({ data: JSON.stringify(value) });
  return { sent, handler, answer };
};

describe("createAndroidHandler", () => {
  it("답이 온 차례와 상관없이 보낸 메시지의 답을 돌려준다", async () => {
    const { sent, handler, answer } = setUp();
    const first = handler.postMessage({ type: "appInfo" });
    const second = handler.postMessage({ type: "copy", text: "가" });
    expect(sent.map(each => each.message)).toEqual([{ type: "appInfo" }, { type: "copy", text: "가" }]);
    answer({ id: sent[1]!.id, ok: true });
    answer({ id: sent[0]!.id, ok: true, value: { platform: "android" } });
    await expect(first).resolves.toEqual({ platform: "android" });
    await expect(second).resolves.toBeNull();
  });

  it("앱이 실패를 돌려주면 그 메시지로 reject한다", async () => {
    const { sent, handler, answer } = setUp();
    const signingIn = handler.postMessage({ type: "kakaoSignIn" });
    answer({ id: sent[0]!.id, ok: false, error: "canceled" });
    await expect(signingIn).rejects.toThrow("canceled");
  });

  it("메시지에 id가 들어 있어도 번호와 섞이지 않는다", () => {
    const { sent, handler } = setUp();
    void handler.postMessage({ type: "scheduleLocal", id: "reminder" });
    expect(sent[0]).toEqual({ id: 1, message: { type: "scheduleLocal", id: "reminder" } });
  });
});
