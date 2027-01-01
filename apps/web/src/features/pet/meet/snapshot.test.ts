import { describe, expect, it, vi } from "vitest";
import { encodeSnap, finderIn } from "./snapshot";

describe("finderIn", () => {
  it("좁고 긴 칸에서는 폭에 맞추고 위아래 가운데에 놓는다", () => {
    expect(finderIn({ left: 12, top: 70, width: 366, height: 600 })).toEqual({ left: 12, top: 126, width: 366, height: 488 });
  });

  it("낮은 칸에서는 높이에 맞추고 좌우 가운데에 놓는다", () => {
    expect(finderIn({ left: 70, top: 12, width: 450, height: 360 })).toEqual({ left: 160, top: 12, width: 270, height: 360 });
  });

  it("자리가 없으면 크기가 0이다", () => {
    expect(finderIn({ left: 0, top: 0, width: 100, height: -20 })).toMatchObject({ width: 0, height: 0 });
  });
});

describe("encodeSnap", () => {
  const canvasOf = (blob: Blob | null) => ({ width: 960, height: 1280, toBlob: vi.fn((done: (blob: Blob | null) => void) => done(blob)) }) as unknown as HTMLCanvasElement;

  it("JPEG로 바꾸고 다 쓴 canvas를 비운다", async () => {
    const canvas = canvasOf(new Blob(["x"], { type: "image/jpeg" }));
    expect((await encodeSnap(canvas)).type).toBe("image/jpeg");
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it("바꾸지 못해도 canvas를 비운다", async () => {
    const canvas = canvasOf(null);
    await expect(encodeSnap(canvas)).rejects.toThrow("다시 찍어 주세요");
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });
});
