import { describe, expect, it } from "vitest";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { closeZoomOf, createCamera, feetRowOf, HOME_PAD, restZoomOf, tenderZoomOf, type ICameraPlace, type ICameraSubject, type IScreenSize } from "./camera";
import { scaleAt, VENUE_IDS, venueOf, type ISpotAt, type IVenue, type TVenueId } from "./venues";

const CLEAR = { top: 56, bottom: 72 };
const SCREENS: [string, IScreenSize][] = [
  ["아이폰", { width: 390, height: 844, clear: CLEAR }],
  ["작은 폰", { width: 375, height: 667, clear: CLEAR }],
  ["아주 작은 폰", { width: 320, height: 568, clear: CLEAR }],
  ["눕힌 폰", { width: 812, height: 375, clear: CLEAR }],
  ["태블릿", { width: 820, height: 1180, clear: CLEAR }],
];
const PHONE = SCREENS[0]![1];
const FRAME = 1 / 60;

const placeOf = (id: TVenueId): ICameraPlace => {
  const venue = venueOf(id, { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM });
  return { venue: venue as IVenue, frame: { top: venue.isHome ? -390 : 0, bottom: venue.isHome ? 700 : 1070 } };
};
const PARK = placeOf("park");
const middleOf = ({ venue: { floor } }: ICameraPlace): ISpotAt => ({ x: (floor.left + floor.right) / 2, ground: (floor.back + floor.front) / 2 });
const standing = (me: ISpotAt, rest: Partial<ICameraSubject> = {}): ICameraSubject => ({ me, isMateNear: false, drift: 0, isWalking: false, ...rest });

const cameraAt = (screen: IScreenSize, place: ICameraPlace, subject: ICameraSubject, isStill = false) => {
  const camera = createCamera(isStill);
  camera.resize(screen);
  camera.snap(subject, place);
  return camera;
};
/** 걷는 방향(-1, 0, 1)을 받아 seconds만큼 돌리고, 프레임마다 카메라와 내 자리를 넘긴다 */
const walkFor = (camera: ReturnType<typeof createCamera>, me: ISpotAt, toward: number, seconds: number, each?: () => void) => {
  const pace = PARK.venue.pace;
  for (let t = 0; t < seconds; t += FRAME) {
    me.x += toward * pace * FRAME;
    camera.step(FRAME, standing(me, { drift: toward * pace, isWalking: toward !== 0 }), PARK);
    each?.();
  }
};
/** 내가 화면 폭의 어디에 서 있는지. 왼쪽 끝이 0이다 */
const acrossOf = (camera: ReturnType<typeof createCamera>, me: ISpotAt) => {
  const { left, right } = camera.view(PARK);
  return (me.x - left) / (right - left);
};

describe("가만히 서 있을 때의 구도", () => {
  it("아이폰에서 캐릭터의 키가 바깥에서는 화면 높이의 16%, 집에서는 22%를 넘는다", () => {
    const shareOf = (id: TVenueId) => {
      const place = placeOf(id);
      return (200 * scaleAt(place.venue as IVenue, middleOf(place).ground) * restZoomOf(PHONE, place.venue)) / PHONE.height;
    };
    expect(shareOf("village")).toBeGreaterThan(0.16);
    expect(shareOf("myHome")).toBeGreaterThan(0.22);
    expect(shareOf("myHome")).toBeLessThan(0.3);
  });

  it.each(SCREENS)("%s에서 어느 장소의 맨 뒤와 맨 앞, 양 끝에 서도 머리와 발이 버튼 줄 사이에 있고 그림의 끝이 보이지 않는다", (_, screen) => {
    for (const id of VENUE_IDS) {
      const place = placeOf(id);
      const { floor, span, isHome } = place.venue as IVenue;
      for (const ground of [floor.back, floor.front]) {
        for (const x of [floor.left, floor.right]) {
          const camera = cameraAt(screen, place, standing({ x, ground }));
          const { left, right, top, bottom } = camera.view(place);
          const feet = (ground - top) * camera.zoom;
          const label = `${id} ${x},${ground}`;
          expect(feet, label).toBeLessThanOrEqual(screen.height - CLEAR.bottom);
          expect(feet - 200 * scaleAt(place.venue as IVenue, ground) * camera.zoom, label).toBeGreaterThanOrEqual(CLEAR.top);
          expect(x, label).toBeGreaterThan(left);
          expect(x, label).toBeLessThan(right);
          expect(bottom, label).toBeLessThanOrEqual(place.frame.bottom);
          if (isHome) continue;
          expect(top, label).toBeGreaterThanOrEqual(place.frame.top);
          expect(left, label).toBeGreaterThanOrEqual(span[0] - 1e-6);
          expect(right, label).toBeLessThanOrEqual(span[1] + 1e-6);
        }
      }
    }
  });

  it("집의 끝에서는 마당까지만 비춘다", () => {
    const home = placeOf("myHome");
    const { floor, span } = home.venue as IVenue;
    const { left } = cameraAt(PHONE, home, standing({ x: floor.left, ground: floor.front })).view(home);
    expect(left).toBeGreaterThanOrEqual(span[0] - HOME_PAD - 1e-6);
  });

  it("앞으로 걸어 나올수록 발이 화면 아래로 내려온다", () => {
    const { floor } = PARK.venue as IVenue;
    expect(feetRowOf(PHONE, PARK.venue, floor.front)).toBeGreaterThan(feetRowOf(PHONE, PARK.venue, floor.back));
  });
});

describe("걸을 때", () => {
  it("걷는 쪽을 반대쪽보다 넓게 보여 준다", () => {
    const me = { x: 700, ground: 700 };
    const camera = cameraAt(PHONE, PARK, standing(me));
    walkFor(camera, me, 1, 2.5);
    expect(acrossOf(camera, me)).toBeLessThan(0.45);
    walkFor(camera, me, -1, 2.5);
    expect(acrossOf(camera, me)).toBeGreaterThan(0.55);
  });

  it("방향을 바꾸는 동안 풍경이 걷는 속도의 1.7배보다 빨리 흐르지 않고, 나는 가운데 둘레에 남는다", () => {
    const me = { x: 700, ground: 700 };
    const camera = cameraAt(PHONE, PARK, standing(me));
    walkFor(camera, me, 1, 2);
    const centerOf = () => (camera.view(PARK).left + camera.view(PARK).right) / 2;
    let before = centerOf();
    let fastest = 0;
    walkFor(camera, me, -1, 2.5, () => {
      fastest = Math.max(fastest, Math.abs(centerOf() - before) / FRAME);
      before = centerOf();
      expect(Math.abs(acrossOf(camera, me) - 0.5)).toBeLessThan(0.32);
    });
    expect(fastest).toBeLessThan(PARK.venue.pace * 1.7);
  });

  it("한두 걸음에는 배율을 그대로 두고, 계속 걸으면 조금 물러났다가 멈추면 돌아온다", () => {
    const me = { x: 700, ground: 700 };
    const camera = cameraAt(PHONE, PARK, standing(me));
    const rest = camera.zoom;
    walkFor(camera, me, 1, 0.3);
    expect(camera.zoom).toBeCloseTo(rest);
    walkFor(camera, me, 1, 3);
    expect(camera.zoom).toBeLessThan(rest * 0.95);
    walkFor(camera, me, 0, 4);
    expect(camera.zoom).toBeCloseTo(rest, 2);
  });
});

describe("상대와 놀 것", () => {
  const me = { x: 700, ground: 700 };
  const settle = (subject: ICameraSubject, isStill = false) => {
    const camera = cameraAt(PHONE, PARK, standing(me), isStill);
    for (let t = 0; t < 5; t += FRAME) camera.step(FRAME, subject, PARK);
    return camera;
  };

  it("가까이 선 둘의 가운데로 다가가고, 포옹할 때보다는 덜 다가간다", () => {
    const camera = settle(standing(me, { mate: { x: 790, ground: 700 }, isMateNear: true }));
    const { left, right } = camera.view(PARK);
    expect((left + right) / 2).toBeCloseTo(745, 0);
    expect(camera.zoom).toBeGreaterThan(restZoomOf(PHONE, PARK.venue) * 1.1);
    expect(camera.zoom).toBeLessThan(tenderZoomOf(PHONE, PARK.venue));
  });

  it("다가가면 한 화면에 안 담기는 상대에게는 다가가지 않는다", () => {
    expect(settle(standing(me, { mate: { x: 930, ground: 700 }, isMateNear: true })).zoom).toBeCloseTo(restZoomOf(PHONE, PARK.venue), 2);
  });

  it("멀리 있는 놀 것을 쓰는 동안 나와 놀 것을 함께 담는다", () => {
    const { left, right } = settle(standing(me, { toy: { x: 850, ground: 720 } })).view(PARK);
    expect(left).toBeLessThan(me.x);
    expect(right).toBeGreaterThan(850);
  });

  it("움직임을 줄인 기기에서는 상대가 옆에 서거나 걸어도 배율이 그대로다", () => {
    const rest = restZoomOf(PHONE, PARK.venue);
    expect(settle(standing(me, { mate: { x: 790, ground: 700 }, isMateNear: true }), true).zoom).toBeCloseTo(rest, 6);
    expect(settle(standing(me, { drift: PARK.venue.pace, isWalking: true }), true).zoom).toBeCloseTo(rest, 6);
  });
});

describe("시트를 열 때", () => {
  it("화면이 낮아지는 순간에는 왼쪽 위가 그대로 있고, 그 뒤에 새 구도로 미끄러진다", () => {
    const me = { x: 700, ground: 700 };
    const camera = cameraAt(PHONE, PARK, standing(me));
    const before = camera.view(PARK);
    const low = { width: 390, height: 430, clear: CLEAR };
    camera.setClose(true);
    camera.resize(low);
    const after = camera.view(PARK);
    expect(after.left).toBeCloseTo(before.left);
    expect(after.top).toBeCloseTo(before.top);
    for (let t = 0; t < 3; t += FRAME) camera.step(FRAME, standing(me), PARK);
    expect(camera.zoom).toBeCloseTo(closeZoomOf(low, PARK.venue), 2);
  });
});
