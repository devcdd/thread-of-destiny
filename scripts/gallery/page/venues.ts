import type { TSky, TWhen } from "@/features/pet/stageRoom";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import { statureOf } from "@/features/pet/stature";
import { cellWidth, type IBoard } from "./board";
import { passTime, reseed, rest } from "./clock";
import { PLAIN } from "./looks";
import type { TStudio } from "./studio";
import { WORLD } from "./world";

/** 만나기의 장소를 앱의 화면째로 보는 판. 줄의 이름은 "장소-때"라서 `--rows forest-day,spa-night`처럼 아무 장소나 골라 찍는다. `park-night-rain`처럼 날씨도 붙인다. 뒤에 `@1880`처럼 x를 붙이면 그 자리를 가운데에 두고 찍는다 */

/** 휴대폰 화면에서 아래 버튼 줄을 뺀 크기(CSS px) */
const SCREEN = { width: 390, height: 640 };
const COLUMNS = 4;
const DEFAULT_ROWS = ["ourRoom-day", "ourRoom-night", "myHome-day", "village-day", "park-golden", "lake-day", "camp-night", "snow-night"];
/** 새로 찍은 그림이 서서히 나타나는 프레임보다 넉넉하게 그린다 */
const FRAMES = 30;

/** 서버의 sharedRoomStarters */
const STARTERS = [
  ["frame", 271, 60],
  ["shelf", -62, 224],
  ["plant", 572, 226],
  ["rug", 271, 372],
  ["sofa", 271, 262],
  ["lamp", 398, 236],
] as const;

const loadMeet = async (draft: string | undefined) => {
  const from = <T>(file: string) => import(/* @vite-ignore */ `/src/features/pet/meet/${file}${draft ? `?draft=${draft}` : ""}`) as Promise<T>;
  const [painter, gpu, scene, venues, footsteps, umbrellas, flights] = await Promise.all([
    from<typeof import("@/features/pet/meet/meetPainter")>("meetPainter.ts"),
    from<typeof import("@/features/pet/meet/meetGpu")>("meetGpu.ts"),
    from<typeof import("@/features/pet/meet/venueScene")>("venueScene.tsx"),
    from<typeof import("@/features/pet/meet/venues")>("venues.ts"),
    from<typeof import("@/features/pet/meet/footsteps")>("footsteps.ts"),
    from<typeof import("@/features/pet/meet/umbrellas")>("umbrellas.tsx"),
    from<typeof import("@/features/pet/meet/flights")>("flights.ts"),
  ]);
  return { ...painter, ...gpu, ...scene, ...venues, ...footsteps, ...umbrellas, ...flights };
};

export const createMeet = async ({ kind, draft, pet }: TStudio) => {
  const meet = await loadMeet(draft);
  const [under, middle, top] = [0, 1, 2].map(() => document.createElement("canvas")) as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
  const painter = meet.createMeetPainter(under);
  if (kind === "gpu") {
    let isDone = false;
    const made = meet.createMeetGpu(middle, top, () => {
      throw new Error("그리다가 GPU를 잃었어요");
    });
    void made.finally(() => (isDone = true));
    while (!isDone) {
      passTime(16);
      await rest();
    }
    painter.setGpu(await made);
  }
  const home = pet.furnishedOf({ ...pet.DEFAULT_HOME, furniture: ["clock", "frame", "tulips", "rug", "lamp", "shelf", "plant", "sofa"] }, null);
  const homes = { mine: home, partner: home, ours: { ...pet.EMPTY_ROOM, items: STARTERS.map(([name, x, y]) => ({ id: name, name: name as string, x, y, flip: false })) } };
  return { meet, painter, homes };
};

const shootVenue = ({ pet }: TStudio, { meet, painter, homes }: Awaited<ReturnType<typeof createMeet>>, id: TVenueId, when: TWhen, kind: TSky["kind"], ratio: number, at?: number) => {
  const sky = { kind, night: when === "night", golden: when === "golden" } as const;
  const scene = meet.createScene(meet.venueOf(id, homes), { ...homes, sky }, true);
  const { venue } = scene;
  const [from, to] = venue.span;
  const zoom = venue.isHome ? 0.8 : Math.max(0.7, SCREEN.width / (to - from));
  const width = SCREEN.width / zoom;
  const middle = at === undefined ? (from + to) / 2 : Math.min(to - width / 2, Math.max(from + width / 2, at));
  const view = { left: middle - width / 2, right: middle + width / 2, top: scene.frame.bottom - SCREEN.height / zoom, bottom: scene.frame.bottom };
  scene.resize(ratio * zoom);
  painter.resize(Math.round(SCREEN.width * ratio), Math.round(SCREEN.height * ratio));
  const ground = venue.floor.back + (venue.floor.front - venue.floor.back) * 0.62;
  const world = { ...WORLD, left: from, right: to, back: venue.floor.back, front: venue.floor.front, scaleAt: (at: number) => meet.scaleAt(venue, at) };
  const actors = ([["female", -46, true], ["male", 46, false]] as const).map(([who, dx, isMine]) => {
    const actor = pet.createActor({ x: middle + dx, ground });
    actor.setStature(statureOf(PLAIN[who].height));
    actor.setStill(true);
    actor.update(0.1, world);
    return { actor, spec: PLAIN[who], name: isMine ? "나" : "상대", isMine };
  });
  const [footsteps, umbrellas, marks] = [meet.createFootsteps(), meet.createUmbrellas(true), pet.createMarks()];
  for (let i = 0; i < FRAMES; i++) {
    scene.update(1 / 60, world);
    painter.draw({ zoom, ratio, view, lean: 0, hush: 0, scene, actors, marks, footsteps, umbrellas, flights: meet.createFlights(), time: 1.3, darkness: when === "night" ? (venue.isHome ? 0.36 : 0.46) : 0, title: "", partnerName: "상대", isStill: true });
  }
  const shot = painter.capture();
  scene.release();
  return shot;
};

export const paintVenues = async (board: IBoard) => {
  board.title("만나기의 장소");
  board.section("낮, 노을(golden), 밤");
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / SCREEN.width;
  const meets = new Map(await Promise.all(board.studios.map(async studio => [studio, await createMeet(studio)] as const)));
  for (const row of board.rows ?? DEFAULT_ROWS) {
    const [name, at] = row.split("@");
    const [id, when = "day", kind = "clear"] = name!.split("-") as [TVenueId, TWhen?, TSky["kind"]?];
    for (const studio of board.studios) {
      reseed();
      board.add(studio, row, row, shootVenue(studio, meets.get(studio)!, id, when, kind, ratio, at ? Number(at) : undefined));
      await rest();
    }
  }
};
