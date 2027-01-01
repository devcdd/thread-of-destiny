import { bathLookOf } from "@/features/pet/meet/bathLook";
import { VENUE_IDS, type TVenueId } from "@/features/pet/meet/venueIds";
import type { ISeat } from "@/features/pet/meet/venues";
import { statureOf } from "@/features/pet/stature";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { PLAIN, WHO_LABELS, type TWho } from "./looks";
import { roomOf, type ICrop, type TStudio } from "./studio";
import { createMeet } from "./venues";
import { WORLD } from "./world";

/** 만나기에서 앉는 자리마다 앉힌 모습을 모아 보는 판. 칸의 이름은 "장소/자리"라서 `--rows park/bench,lake`처럼 자리나 장소를 골라 찍는다 */

const COLUMNS = 6;
/** 뛰어 앉아 출렁임이 멎을 때까지(초) */
const SETTLED = 1.6;
/** 옷마다 앉힌 모습을 비추는 칸 */
const WEAR_CROP: ICrop = { left: 188, top: 130, width: 124, height: 192 };
const WEAR_COLUMNS = 12;
const WEAR_SEATS = [
  { id: "floor", label: "바닥에 앉기", lift: -9 },
  { id: "chair", label: "의자에 앉기", lift: 9 },
] as const;
/** 다리까지 내려오는 상의 */
const LONG_TOPS = ["dress", "raincoat", "coat", "duffle", "trench", "doublecoat", "asym"];
/** 자리 하나를 비추는 칸(만나기 좌표) */
const VIEW = { width: 260, height: 260 };
/** 바닥 앞쪽이 이만큼 보인다 */
const FRONT = 44;
/** 출렁임이 멎고, 구워 둔 그림이 서서히 나타나는 프레임까지 넉넉하게 돌린다 */
const FRAMES = 110;
const TICK = 1 / 60;
/** 집에서 앉는 가구. 의자는 한 집에 하나만 놓여서 나눠 담는다 */
const CHAIRS = { mine: ["rug", "beanbag"], partner: ["armchair", "sofa"] };
/** meetStage의 SOAK_DEPTH. 탕에는 정해 둔 자리가 없어서 가장 깊은 가운데에 앉힌다 */
const SOAK_DEPTH = 112;

const ROOM_LABELS: Partial<Record<TVenueId, string>> = { myHome: "내 집", partnerHome: "상대 집", ourRoom: "우리 방" };

type TMeet = Awaited<ReturnType<typeof createMeet>>;

const seatsOf = ({ meet, homes }: TMeet, id: TVenueId): ISeat[] => {
  const venue = meet.venueOf(id, homes);
  const baths = (venue.pools ?? []).map((pool, i): ISeat => ({ id: `soak${i || ""}`, kind: "bath", x: pool.x, ground: pool.ground, lift: -SOAK_DEPTH * meet.scaleAt(venue, pool.ground), slots: [-44, 44] }));
  return [...venue.seats, ...baths];
};

const shootSeat = (board: IBoard, { pet }: TStudio, { meet, painter, homes }: TMeet, id: TVenueId, seat: ISeat, ratio: number) => {
  const sky = { kind: "clear", night: false } as const;
  const scene = meet.createScene(meet.venueOf(id, homes), { ...homes, sky }, true);
  const { venue } = scene;
  scene.resize(ratio);
  painter.resize(Math.round(VIEW.width * ratio), Math.round(VIEW.height * ratio));
  const world = { ...WORLD, left: venue.span[0], right: venue.span[1], back: venue.floor.back, front: venue.floor.front, scaleAt: (at: number) => meet.scaleAt(venue, at), depthAt: (x: number, ground: number) => meet.depthAt(venue, { x, ground }) };
  const isBath = seat.kind === "bath";
  const sitters = seat.slots.map((dx, slot) => {
    const who = seat.slots.length === 1 ? board.who : slot === 0 ? "female" : "male";
    const look = { ...(who === board.who ? board.looks[who] : board.looks.mate), name: "" };
    const actor = pet.createActor({ x: seat.x + dx, ground: seat.ground });
    actor.setStature(statureOf(look.height));
    actor.setDriven(true);
    // 앱의 soakSeatAt처럼 탕에서는 키만큼 깊이 담근다.
    actor.sitAt({ x: seat.x + dx, ground: seat.ground, lift: isBath ? seat.lift * actor.stature : seat.lift }, 60);
    return { slot, dx, actor, spec: isBath ? bathLookOf(look, who === "female") : look, name: slot === 0 ? "나" : "상대", waterline: isBath ? seat.ground : undefined, isMine: slot === 0 };
  });
  const [footsteps, umbrellas, marks] = [meet.createFootsteps(), meet.createUmbrellas(true), pet.createMarks()];
  for (let i = 0; i < FRAMES; i++) {
    for (const { actor, dx, slot } of sitters) {
      if (actor.isSeated && meet.isMovingSeat(seat)) {
        const shift = scene.seatShift(seat.id, slot, true);
        actor.moveTo(seat.x + dx + shift.dx, seat.ground + (shift.dg ?? 0), seat.lift + shift.lift);
      }
      actor.update(TICK, world);
    }
    scene.update(TICK, world);
    // 자전거처럼 사람을 싣고 달리는 자리는 사람을 따라가며 비춘다.
    const middle = sitters.reduce((sum, { actor, dx }) => sum + actor.x - dx, 0) / sitters.length;
    const view = { left: middle - VIEW.width / 2, right: middle + VIEW.width / 2, top: seat.ground + FRONT - VIEW.height, bottom: seat.ground + FRONT };
    if (i > FRAMES - 30) painter.draw({ zoom: 1, ratio, view, lean: 0, hush: 0, scene, actors: sitters, marks, footsteps, umbrellas, flights: meet.createFlights(), time: 1.3, darkness: 0, title: "", partnerName: "상대", isStill: true });
  }
  const shot = painter.capture();
  scene.release();
  return shot;
};

export const paintSeats = async (board: IBoard) => {
  board.title("만나기에서 앉는 자리");
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / VIEW.width;
  const meets = new Map(
    await Promise.all(
      board.studios.map(async studio => {
        const made = await createMeet(studio);
        const homeWith = (furniture: string[]) => studio.pet.furnishedOf({ ...studio.pet.DEFAULT_HOME, furniture: furniture as never }, null);
        return [studio, { ...made, homes: { ...made.homes, mine: homeWith(CHAIRS.mine), partner: homeWith(CHAIRS.partner) } }] as const;
      }),
    ),
  );
  for (const id of VENUE_IDS) {
    const seats = seatsOf(meets.get(board.studios[0]!)!, id).filter(seat => !board.rows || board.rows.some(row => row === id || row === `${id}/${seat.id}`));
    if (seats.length === 0) continue;
    board.section(ROOM_LABELS[id] ?? id);
    for (const seat of seats)
      for (const studio of board.studios) {
        reseed();
        board.add(studio, `${id}/${seat.id}`, `${seat.id} (${seat.kind}, lift ${Math.round(seat.lift)})`, shootSeat(board, studio, meets.get(studio)!, id, seat, ratio));
        await rest();
      }
  }
};

/** 하의와 긴 상의마다 바닥과 의자에 앉힌 모습. 옷을 더한 뒤 앉았을 때 다리와 자락이 제대로 접히는지 본다 */
export const paintSeatedWear = async (board: IBoard) => {
  board.title("옷마다 앉은 모습");
  const ratio = (cellWidth(WEAR_COLUMNS) * devicePixelRatio) / WEAR_CROP.width;
  const rooms = new Map(board.studios.map(studio => [studio, roomOf(studio, WEAR_CROP, ratio)] as const));
  const { pet } = board.studios[0]!;
  const parts = [...Object.keys(pet.BOTTOM_LABELS).map(name => `bottom:${name}`), ...LONG_TOPS.map(name => `top:${name}`)];
  for (const { id, label, lift } of WEAR_SEATS)
    for (const who of Object.keys(WHO_LABELS) as TWho[]) {
      board.section(`${label} ${WHO_LABELS[who]}`);
      for (const part of parts)
        for (const studio of board.studios) {
          reseed();
          const spot = { x: 250, ground: 296 };
          const actor = studio.pet.createActor(spot);
          actor.setDriven(true);
          actor.sitAt({ ...spot, lift }, 60);
          for (let time = 0; time < SETTLED; time += TICK) actor.update(TICK, WORLD);
          const spec = { ...studio.pet.applyItem(PLAIN[who], part), name: "" };
          board.add(studio, `${id}/${who}/${part}`, part, studio.shoot(WEAR_CROP, ratio, { actor, spec, room: rooms.get(studio)!, marks: studio.pet.createMarks() }));
          await rest();
        }
    }
};
