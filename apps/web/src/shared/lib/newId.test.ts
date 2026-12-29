import { expect, it } from "vitest";
import { newId } from "./newId";

it("서버가 받는 uuid 모양이다", () => {
  expect(newId()).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  expect(newId()).not.toBe(newId());
});
