import { describe, expect, it } from "vitest";
import { DOWN_TRAVEL, startHeaderCollapse, stepHeaderCollapse, TOP_ZONE, UP_TRAVEL, type IHeaderCollapse } from "./headerCollapse";

const MAX_Y = 3000;
const JUMP = 400;

const scroll = (state: IHeaderCollapse, ...positions: number[]) =>
  positions.reduce((current, y) => stepHeaderCollapse(current, y, MAX_Y, JUMP), state);

/** from에서 to까지 한 번에 step씩 움직인 위치들 */
const glide = (from: number, to: number, step = 8) => {
  const count = Math.ceil(Math.abs(to - from) / step);
  return Array.from({ length: count }, (_, index) => from + Math.sign(to - from) * Math.min(step * (index + 1), Math.abs(to - from)));
};

const compactAt = (y: number) => scroll(startHeaderCollapse(0), ...glide(0, y));

describe("stepHeaderCollapse", () => {
  it("맨 위 근처에서는 내려도 펼쳐 둔다", () => {
    expect(scroll(startHeaderCollapse(0), ...glide(0, TOP_ZONE)).isCompact).toBe(false);
  });

  it("머리 높이를 지나 내려가면 줄인다", () => {
    expect(compactAt(300).isCompact).toBe(true);
  });

  it("위로 조금 올리면 펼친다", () => {
    const state = compactAt(300);
    expect(scroll(state, 300 - UP_TRAVEL + 1).isCompact).toBe(true);
    expect(scroll(state, 300 - UP_TRAVEL).isCompact).toBe(false);
  });

  it("조금씩 여러 번 올린 거리도 합쳐서 센다", () => {
    expect(scroll(compactAt(300), 297, 294, 291, 288).isCompact).toBe(false);
  });

  it("펼친 뒤에 조금 내린 것으로는 다시 줄이지 않는다", () => {
    const expanded = scroll(compactAt(300), 280);
    expect(scroll(expanded, 280 + DOWN_TRAVEL - 1).isCompact).toBe(false);
    expect(scroll(expanded, 280 + DOWN_TRAVEL).isCompact).toBe(true);
  });

  it("위아래로 조금씩 떨리는 동안에는 상태를 바꾸지 않는다", () => {
    const compact = compactAt(300);
    expect(scroll(compact, 296, 301, 297, 302, 298).isCompact).toBe(true);
    const expanded = scroll(compact, 280);
    expect(scroll(expanded, 290, 284, 294, 288, 298).isCompact).toBe(false);
  });

  it("맨 위로 돌아오면 펼친다", () => {
    expect(scroll(compactAt(300), 0).isCompact).toBe(false);
  });

  it("맨 위에서 튕기는 동안 음수 위치를 0으로 본다", () => {
    const state = scroll(startHeaderCollapse(0), -40, -80, -30, 0);
    expect(state).toEqual({ isCompact: false, y: 0, travel: 0 });
  });

  it("맨 아래에서 튕겼다 돌아와도 올린 것으로 세지 않는다", () => {
    const bottom = scroll(compactAt(MAX_Y - 100), ...glide(MAX_Y - 100, MAX_Y));
    expect(scroll(bottom, MAX_Y + 60, MAX_Y + 90, MAX_Y + 30, MAX_Y).isCompact).toBe(true);
  });

  it("스크롤할 것이 없는 화면에서는 줄이지 않는다", () => {
    const state = [20, 60, 120, 60, 0].reduce((current, y) => stepHeaderCollapse(current, y, 0, JUMP), startHeaderCollapse(0));
    expect(state.isCompact).toBe(false);
  });

  it("한 번에 크게 옮긴 것은 방향으로 세지 않는다", () => {
    expect(scroll(startHeaderCollapse(0), 2000).isCompact).toBe(false);
    expect(scroll(compactAt(2000), 1000).isCompact).toBe(true);
  });

  it("크게 옮긴 뒤에는 그 자리에서 다시 센다", () => {
    const jumped = scroll(startHeaderCollapse(0), 2000);
    expect(scroll(jumped, ...glide(2000, 2000 + DOWN_TRAVEL)).isCompact).toBe(true);
  });

  it("크게 옮겨도 맨 위에 닿으면 펼친다", () => {
    expect(scroll(compactAt(2000), 0).isCompact).toBe(false);
  });

  it("위치가 그대로면 같은 상태를 돌려준다", () => {
    const state = compactAt(300);
    expect(scroll(state, 300)).toBe(state);
  });
});
