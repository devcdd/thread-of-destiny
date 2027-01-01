import { describe, expect, it } from "vitest";
import { HOME_ROOM } from "./room/homePlan";
import { HOUSE_AREA } from "./room/houseCover";
import { ART_HEIGHT, canvasRatioOf, CENTER_X, closeShot, fittingShot, followPan, glideAt, HOME_SPAN, homeShot, mixShot, panLimitsOf, restShot, seenSpanOf, STAGE_FLOOR_END, STANDING_HEIGHT, WALL_REACH, wholeShot } from "./stageView";

const seenOf = (height: number, { zoom, top }: { zoom: number; top: number }) => ({ above: top / zoom, below: (height - top) / zoom - ART_HEIGHT });

describe("restShot", () => {
  it("그림을 방 아래에 붙인다", () => {
    expect(restShot(353, 1)).toEqual({ zoom: 1, top: 23 });
    expect(seenOf(260, restShot(260, 0.7)).below).toBeCloseTo(0);
  });
});

describe("fittingShot", () => {
  const clear = 48;

  it.each([
    ["외형, 아이폰", 390, 388],
    ["외형, 작은 폰", 375, 282],
    ["외형, 접는 폰 바깥 화면", 344, 380],
    ["상점, 아이폰", 390, 245],
  ])("%s에서 서 있는 캐릭터가 위에 비운 자리 아래를 꽉 채운다", (_, width, room) => {
    const { zoom, top } = fittingShot(width, room, clear);
    expect(top + (ART_HEIGHT - STANDING_HEIGHT) * zoom).toBeCloseTo(clear);
    expect(width / zoom).toBeGreaterThanOrEqual(250);
  });

  it("방이 아주 낮거나 넓어도 0.7배와 1.5배 사이로 그린다", () => {
    expect(fittingShot(375, 150, clear).zoom).toBe(0.7);
    expect(fittingShot(768, 600, clear).zoom).toBe(1.5);
  });
});

describe("homeShot", () => {
  const clear = { top: 150, bottom: 200 };
  const room = HOME_ROOM.right - HOME_ROOM.left;
  /** 서 있는 캐릭터의 발바닥부터 머리끝까지 높이 */
  const BODY = 174;
  const floorOf = (width: number, height: number) => {
    const shot = homeShot(width, height, clear, room);
    return (height - clear.bottom - shot.top) / shot.zoom - ART_HEIGHT;
  };

  it.each([
    ["아이폰", 390, 844],
    ["작은 폰", 375, 667],
    ["접는 폰 바깥 화면", 344, 882],
    ["긴 폰", 360, 880],
    ["태블릿", 768, 1000],
  ])("%s에서 방이 정한 폭보다 좁게 보이지 않고, 바닥은 버튼 묶음 위로 올라오고, 그려 둔 벽과 바닥의 끝은 보이지 않는다", (_, width, height) => {
    const shot = homeShot(width, height, clear, room);
    const { above, below } = seenOf(height, shot);
    expect(width / shot.zoom).toBeGreaterThanOrEqual(HOME_SPAN - 1e-6);
    expect(floorOf(width, height)).toBeGreaterThanOrEqual(26 - 1e-6);
    expect(above).toBeLessThanOrEqual(WALL_REACH);
    expect(below + ART_HEIGHT).toBeLessThanOrEqual(STAGE_FLOOR_END + 1e-6);
  });

  it("캐릭터가 위아래 버튼 사이의 30%를 넘지 않게 줄이고, 작은 폰에서는 0.8배에서 멈춘다", () => {
    const shareOf = (width: number, height: number) => (homeShot(width, height, clear, room).zoom * BODY) / (height - clear.top - clear.bottom);
    expect(shareOf(390, 900)).toBeLessThanOrEqual(0.3 + 1e-6);
    expect(shareOf(768, 1100)).toBeLessThanOrEqual(0.3 + 1e-6);
    expect(homeShot(375, 667, clear, room).zoom).toBeCloseTo(0.8);
  });

  it("넓은 화면에서도 방보다 넓게 보일 만큼 줄이지 않는다", () => {
    expect(768 / homeShot(768, 760, clear, room).zoom).toBeLessThanOrEqual(room + 1e-6);
  });

  it("낮은 화면에서는 바닥 끝을 버튼 묶음 바로 위에 두고, 긴 화면에서는 방을 올려 앞쪽 바닥을 더 보인다", () => {
    expect(floorOf(375, 600)).toBeCloseTo(26);
    expect(floorOf(390, 844)).toBeGreaterThan(40);
  });

  it("긴 화면에서도 방을 위쪽 버튼 밑으로 올리지 않는다", () => {
    expect(homeShot(390, 1100, clear, room).top).toBeGreaterThan(clear.top);
  });

  it("눕힌 폰처럼 낮은 화면에서는 서 있는 캐릭터가 위아래 버튼 사이에 들어가게 방을 줄인다", () => {
    const lying = { top: 104, bottom: 100 };
    const shot = homeShot(768, 390, lying, room);
    expect(shot.zoom).toBeLessThan(768 / 390);
    expect(shot.top + (ART_HEIGHT - 245) * shot.zoom).toBeGreaterThanOrEqual(lying.top - 1e-6);
    expect((390 - lying.bottom - shot.top) / shot.zoom - ART_HEIGHT).toBeGreaterThanOrEqual(26 - 1e-6);
  });

  it("아무리 낮아도 방을 0.6배보다 작게 줄이지 않는다", () => {
    expect(homeShot(768, 300, { top: 104, bottom: 100 }, room).zoom).toBeCloseTo(0.6);
  });
});

describe("closeShot", () => {
  it.each([
    ["아이폰", 390, 755],
    ["작은 폰", 375, 612],
    ["긴 폰", 360, 790],
    ["접는 폰 바깥 화면", 344, 830],
    ["태블릿", 768, 1000],
  ])("%s에서 평소보다 당기고, 천장 끈과 바닥이 끝나는 데까지는 보이지 않는다", (_, width, height) => {
    const shot = closeShot(width, height, 1);
    const { above, below } = seenOf(height, shot);
    expect(shot.zoom).toBeGreaterThan(1);
    expect(above).toBeGreaterThan(0);
    expect(above).toBeLessThanOrEqual(128);
    expect(below).toBeGreaterThan(40);
    expect(below).toBeLessThanOrEqual(100);
  });

  it("낮은 화면에서는 평소보다 작게 그리지 않는다", () => {
    expect(closeShot(768, 300, 0.8).zoom).toBe(0.8);
  });
});

describe("wholeShot", () => {
  it.each([
    ["아이폰", 390, 844],
    ["작은 폰", 375, 667],
    ["접는 폰 바깥 화면", 344, 830],
    ["태블릿", 768, 1000],
  ])("%s에서 집이 화면에 다 들어오고 세로로 가운데에 놓인다", (_, width, height) => {
    const { zoom, top } = wholeShot(width, height, HOUSE_AREA);
    const above = top + HOUSE_AREA.top * zoom;
    const below = height - (top + HOUSE_AREA.bottom * zoom);
    expect((HOUSE_AREA.right - HOUSE_AREA.left) * zoom).toBeLessThanOrEqual(width + 1e-6);
    expect(above).toBeGreaterThanOrEqual(-1e-6);
    expect(above).toBeCloseTo(below);
  });
});

describe("glideAt", () => {
  it("0에서 1까지 되돌아가지 않고 간다", () => {
    const steps = Array.from({ length: 41 }, (_, i) => glideAt(i / 40));
    expect(steps[0]).toBe(0);
    expect(steps[40]).toBe(1);
    steps.slice(1).forEach((step, i) => expect(step).toBeGreaterThanOrEqual(steps[i]!));
    expect(glideAt(0.5)).toBeGreaterThan(0.8);
  });
});

describe("mixShot", () => {
  it("화면에 보이는 자리가 곧게 움직이게 zoom과 top을 같은 비율로 섞는다", () => {
    expect(mixShot({ zoom: 1, top: 20 }, { zoom: 1.5, top: 140 }, 0.5)).toEqual({ zoom: 1.25, top: 80 });
  });
});

describe("canvasRatioOf", () => {
  it("패널이 붙은 낮은 방은 기기 배율대로 그린다", () => {
    expect(canvasRatioOf(390, 383, 3)).toBe(3);
    expect(canvasRatioOf(375, 300, 2)).toBe(2);
  });

  it("기기 배율이 3을 넘거나 1보다 작아도 1과 3 사이로 그린다", () => {
    expect(canvasRatioOf(360, 300, 4)).toBe(3);
    expect(canvasRatioOf(360, 300, 0.5)).toBe(1);
    expect(canvasRatioOf(360, 300, Number.NaN)).toBe(1);
  });

  it("화면을 다 채운 방은 픽셀 수가 상한을 넘지 않게 배율을 낮춘다", () => {
    for (const [width, height, deviceRatio] of [[390, 844, 3], [430, 932, 3], [412, 915, 2.625], [768, 1000, 2]] as const) {
      const ratio = canvasRatioOf(width, height, deviceRatio);
      expect(ratio).toBeLessThan(deviceRatio);
      expect(width * height * ratio * ratio).toBeLessThanOrEqual(2_400_000 + 1);
      expect(ratio).toBeGreaterThan(1.7);
    }
  });

  it("상한 안에 드는 화면은 다 채운 방도 기기 배율대로 그린다", () => {
    expect(canvasRatioOf(375, 667, 2)).toBe(2);
    expect(canvasRatioOf(390, 844, 2)).toBe(2);
  });
});

describe("카메라", () => {
  it.each([
    ["아이폰", 390, 1],
    ["가까이 본 아이폰", 390, 1.56],
    ["태블릿", 768, 1.97],
  ])("%s에서 끝까지 밀어도 방의 양 끝보다 바깥은 비추지 않는다", (_, width, zoom) => {
    const { left, right } = panLimitsOf(width, zoom, HOME_ROOM);
    const half = width / zoom / 2;
    expect(CENTER_X + left - half).toBeCloseTo(HOME_ROOM.left);
    expect(CENTER_X + right + half).toBeCloseTo(HOME_ROOM.right);
  });

  it("방이 화면에 다 들어오면 방 한가운데에 두고 밀지 않는다", () => {
    const middle = (HOME_ROOM.left + HOME_ROOM.right) / 2 - CENTER_X;
    expect(panLimitsOf(1400, 1, HOME_ROOM)).toEqual({ left: middle, right: middle });
  });

  it("세운 화면에서는 방만큼, 눕힌 화면에서는 방 한가운데에서 화면 폭만큼 벽과 바닥이 보인다", () => {
    const tall = seenSpanOf(390, 1.1, HOME_ROOM);
    expect(tall.left).toBeCloseTo(HOME_ROOM.left);
    expect(tall.right).toBeCloseTo(HOME_ROOM.right);
    const lying = seenSpanOf(812, 0.63, HOME_ROOM);
    expect((lying.left + lying.right) / 2).toBeCloseTo((HOME_ROOM.left + HOME_ROOM.right) / 2);
    expect(lying.right - lying.left).toBeCloseTo(812 / 0.63);
  });

  it("캐릭터가 버튼에 가리지 않는 데에 있으면 그대로 두고, 멀리 가면 버튼에 가리지 않을 만큼 따라간다", () => {
    const reach = 87;
    for (const dx of [0, 60, -87]) expect(followPan(dx, reach)).toBeCloseTo(0);
    for (const dx of [94, 130, 270, -160]) expect(Math.abs(dx - followPan(dx, reach))).toBeCloseTo(reach);
  });
});
