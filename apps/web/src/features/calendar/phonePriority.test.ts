import { describe, expect, it } from "vitest";
import type { IPhoneEvent } from "./phoneEvents";
import { markPhonePriority, PHONE_PRIORITY_MAX, phoneSeriesOf, withPhonePriority } from "./phonePriority";

describe("phoneSeriesOf", () => {
  it("회차의 시작을 떼고 일정의 id만 남긴다", () => {
    expect(phoneSeriesOf("ABCD-12:1798675200")).toBe("ABCD-12");
    expect(phoneSeriesOf("42:1798675200000")).toBe("42");
    expect(phoneSeriesOf("calendar:item:1798675200")).toBe("calendar:item");
  });

  it("회차가 붙지 않은 id는 그대로 쓴다", () => {
    expect(phoneSeriesOf("plain")).toBe("plain");
  });
});

describe("withPhonePriority", () => {
  it("올린 것을 맨 앞에 넣고 이미 있던 것은 한 번만 둔다", () => {
    expect(withPhonePriority(["a", "b"], ["c"], true)).toEqual(["c", "a", "b"]);
    expect(withPhonePriority(["a", "b"], ["b", "b"], true)).toEqual(["b", "a"]);
  });

  it("내린 것을 뺀다", () => {
    expect(withPhonePriority(["a", "b", "c"], ["b"], false)).toEqual(["a", "c"]);
  });

  it("남겨 두는 수를 넘으면 오래전에 올린 것부터 버린다", () => {
    const full = Array.from({ length: PHONE_PRIORITY_MAX }, (_, index) => `s${index}`);
    const next = withPhonePriority(full, ["new"], true);
    expect(next).toHaveLength(PHONE_PRIORITY_MAX);
    expect(next[0]).toBe("new");
    expect(next).not.toContain(`s${PHONE_PRIORITY_MAX - 1}`);
  });
});

describe("markPhonePriority", () => {
  const event = (id: string) => ({ id, title: id }) as IPhoneEvent;

  it("반복하는 일정은 올린 회차가 아니어도 같은 일정이면 붙인다", () => {
    const marked = markPhonePriority([event("gym:100"), event("gym:200"), event("meeting:100")], ["gym"]);
    expect(marked.map(each => Boolean(each.isPriority))).toEqual([true, true, false]);
  });
});
