import { describe, expect, it } from "vitest";
import { createDrawProbe } from "./drawProbe";

const canvas = () => ({ getContext: () => ({ save() {}, restore() {}, translate() {} }) }) as unknown as HTMLCanvasElement;
const image = {} as HTMLCanvasElement;

describe("createDrawProbe", () => {
  it("구운 그림만 찍는 물건을 가려낸다", () => {
    const isStampedOnly = createDrawProbe(canvas());
    expect(
      isStampedOnly(ctx => {
        ctx.translate(3, 4);
        ctx.drawImage(image, 0, 0);
      }),
    ).toBe(true);
  });

  it("선이나 면을 바로 그리는 물건은 아니라고 하고, 다음 물건은 새로 본다", () => {
    const isStampedOnly = createDrawProbe(canvas());
    expect(
      isStampedOnly(ctx => {
        ctx.drawImage(image, 0, 0);
        ctx.stroke();
      }),
    ).toBe(false);
    expect(isStampedOnly(ctx => ctx.fillRect(0, 0, 1, 1))).toBe(false);
    expect(isStampedOnly(ctx => ctx.drawImage(image, 0, 0))).toBe(true);
  });
});
