import { describe, expect, it } from "vitest";
import { FILL_PATTERNS, TAPE_PATTERNS } from "@/features/calendar/decos";
import { DECO_MASKS } from "./decoMasks";

describe("DECO_MASKS", () => {
  it("달력에서 고를 수 있는 무늬는 모두 위젯에도 있다", () => {
    const ids = [...TAPE_PATTERNS.map(({ id }) => `deco-tape-${id}`), ...FILL_PATTERNS.map(({ id }) => `deco-fill-${id}`)];
    for (const id of ids) expect(DECO_MASKS.some(({ name }) => name.replace(/-\d+$/, "") === id), id).toBe(true);
  });

  it("앱이 받는 이름만 쓴다", () => {
    for (const { name } of DECO_MASKS) expect(name).toMatch(/^[a-z0-9-]{1,40}$/);
  });
});
