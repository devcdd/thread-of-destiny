import { describe, expect, it } from "vitest";
import { changeDraft, startHistory, syncSaved, undoDraft, UNDO_LIMIT } from "./draftHistory";

const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const change = (history: ReturnType<typeof startHistory<string>>, ...drafts: string[]) => drafts.reduce((prev, draft) => changeDraft(prev, draft, isSame), history);

describe("되돌리기 기록", () => {
  it("바꾼 순서를 거슬러 하나씩 되돌린다", () => {
    const history = change(startHistory("비니"), "베레모", "왕관");
    expect(history.draft).toBe("왕관");
    expect(undoDraft(history).draft).toBe("베레모");
    expect(undoDraft(undoDraft(history))).toEqual(startHistory("비니"));
  });

  it("되돌릴 것이 없으면 그대로다", () => {
    const history = startHistory("비니");
    expect(undoDraft(history)).toBe(history);
  });

  it("같은 모습으로 바꾸면 쌓지 않는다", () => {
    const history = change(startHistory("cap"), "crown");
    expect(change(history, "CROWN")).toBe(history);
  });

  it("슬라이더를 미는 동안 지나간 모습은 쌓지 않고 밀기 전으로 한 번에 되돌린다", () => {
    const slide = (history: ReturnType<typeof startHistory<string>>, ...drafts: string[]) => drafts.reduce((prev, draft, i) => changeDraft(prev, draft, isSame, i > 0), history);
    const once = slide(startHistory("170"), "171", "172", "180");
    expect(once).toEqual({ saved: "170", draft: "180", past: ["170"] });
    const twice = slide(once, "179", "175");
    expect(undoDraft(twice).draft).toBe("180");
    expect(undoDraft(undoDraft(twice)).draft).toBe("170");
  });

  it("되돌린 뒤 다시 바꾸면 되돌린 자리에서 이어서 쌓는다", () => {
    const history = change(undoDraft(change(startHistory("비니"), "베레모", "왕관")), "고깔");
    expect(history.past).toEqual(["비니", "베레모"]);
    expect(history.draft).toBe("고깔");
  });

  it("정해 둔 수를 넘으면 가장 오래된 모습부터 버린다", () => {
    const history = change(startHistory("0"), ...Array.from({ length: UNDO_LIMIT + 5 }, (_, i) => String(i + 1)));
    expect(history.past).toHaveLength(UNDO_LIMIT);
    expect(history.past[0]).toBe("5");
    expect(undoDraft(history).draft).toBe(String(UNDO_LIMIT + 4));
  });

  it("고치지 않은 동안 새로 저장된 모습이 오면 그 모습을 따라간다", () => {
    expect(syncSaved(startHistory("비니"), "왕관", isSame)).toEqual(startHistory("왕관"));
  });

  it("고치는 동안 새로 저장된 모습이 오면 고치던 것과 되돌릴 것을 지킨다", () => {
    const history = change(startHistory("비니"), "베레모");
    expect(syncSaved(history, "왕관", isSame)).toEqual({ saved: "왕관", draft: "베레모", past: ["비니"] });
  });

  it("고쳤다가 처음 모습으로 돌아와 있어도 되돌릴 것이 있으면 지킨다", () => {
    const history = change(startHistory("비니"), "베레모", "비니");
    expect(syncSaved(history, "왕관", isSame)).toEqual({ saved: "왕관", draft: "비니", past: ["비니", "베레모"] });
  });

  it("저장된 모습이 그대로면 기록도 그대로다", () => {
    const history = change(startHistory("cap"), "crown");
    expect(syncSaved(history, "CAP", isSame)).toBe(history);
  });
});
