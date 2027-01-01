import "./clock";
import { ACT_SHEETS, clipOf, paintActs, PER_ROW, type TActSheet } from "./acts";
import { paintArmJoints, paintArmTops } from "./arms";
import { cellsOnPage, createBoard, styleGallery, type IBoard } from "./board";
import { paintBasics, paintBottoms, paintGlasses, paintHair, paintHats, paintHeld, paintMoods, paintTops } from "./characters";
import { paintCritters } from "./critters";
import { paintCrops } from "./crops";
import { paintDraftActs, paintDraftLineup, paintDraftLooks, paintDraftRooms, paintDraftSmall } from "./drafts";
import { paintFaces } from "./faces";
import { paintFurniture, paintObjets, paintOurFurniture, paintOurObjets } from "./furniture";
import { paintHomes } from "./homes";
import { measureJolts } from "./jolts";
import { wornLooks } from "./looks";
import { MEET_CLIP, meetClip, paintMeetActs, paintMeetBody, paintMeetDuos, paintMeetSeats, paintMeetToys, paintMeetWays } from "./meets";
import { paintOutings } from "./outings";
import { createFilm, playClip } from "./reel";
import { paintSeatedWear, paintSeats } from "./seats";
import { createStudio, type TPainterKind } from "./studio";
import { paintRears, paintTurns } from "./turns";
import { paintVenues } from "./venues";

/** 판의 이름은 찍은 파일의 이름이기도 하다 */
const SHEETS: Record<string, (board: IBoard) => Promise<void>> = {
  "character-basic": paintBasics,
  "character-mood": paintMoods,
  "character-hair": paintHair,
  "character-hat": paintHats,
  "character-glasses": paintGlasses,
  "character-top": paintTops,
  "character-bottom": paintBottoms,
  "character-held": paintHeld,
  face: paintFaces,
  "arm-joints": paintArmJoints,
  "arm-tops": paintArmTops,
  crops: paintCrops,
  "furniture-home": paintFurniture,
  "furniture-home-objet": paintObjets,
  "furniture-home-room": paintHomes,
  "furniture-ours": paintOurFurniture,
  "furniture-ours-objet": paintOurObjets,
  venue: paintVenues,
  seat: paintSeats,
  "seat-wear": paintSeatedWear,
  "body-turn": paintTurns,
  "body-rear": paintRears,
  "meet-toy": paintMeetToys,
  "meet-act": paintMeetActs,
  "meet-duo": paintMeetDuos,
  "meet-seat": paintMeetSeats,
  "meet-body": paintMeetBody,
  "meet-way": paintMeetWays,
  critter: paintCritters,
  outing: paintOutings,
  ...Object.fromEntries((Object.keys(ACT_SHEETS) as TActSheet[]).map(name => [name, paintActs(name)])),
  "draft-lineup": paintDraftLineup,
  "draft-look": paintDraftLooks,
  "draft-acts": paintDraftActs,
  "draft-room": paintDraftRooms,
  "draft-small": paintDraftSmall,
};
/** 움직임 보기를 처음 열 때 보여 주는 동작 */
const FIRST_CLIP = "act-duet/embrace1";

Object.assign(window, { gallerySheets: Object.keys(SHEETS), galleryCells: cellsOnPage });
// 컴포넌트만 있는 파일을 고치면 React가 그 자리에서 바꿔 끼워서, 구워 둔 그림은 옛것으로 남는다.
import.meta.hot?.on("vite:afterUpdate", () => location.reload());

const query = new URLSearchParams(location.search);
const sheet = query.get("sheet");
/** 실제 속도로 되풀이해 볼 동작과, 한 장씩 찍어 갈 동작 */
const played = query.get("play");
const filmed = query.get("film");
/** 그리지 않고 관절의 자리만 재는 화면인지 */
const isMeasuring = query.has("jolts");
const painter: TPainterKind = query.get("painter") === "2d" ? "2d" : "gpu";
const picked = query.get("draft")?.split(",").filter(Boolean) ?? [];

/** 브라우저에서 볼 때 판과 시안을 고르는 줄. 찍을 때는 그림에 들어가지 않게 sheet만 있는 주소에서도 숨긴다 */
const showMenu = () => {
  const nav = document.createElement("nav");
  const link = (text: string, change: Record<string, string>) => {
    const next = new URLSearchParams({ ...Object.fromEntries(query), menu: "1", ...change });
    nav.append(Object.assign(document.createElement("a"), { href: `?${next}`, textContent: text }));
  };
  for (const name of Object.keys(SHEETS)) link(name === sheet ? `[${name}]` : name, { sheet: name, play: "" });
  link(played ? "[움직임 보기]" : "움직임 보기", { play: played || FIRST_CLIP, sheet: "" });
  link(painter === "gpu" ? "canvas 2D로 보기" : "GPU로 보기", { painter: painter === "gpu" ? "2d" : "gpu" });
  for (const draft of JSON.parse(document.getElementById("drafts")!.textContent!) as string[]) {
    const isOn = picked.includes(draft);
    link(`시안 ${draft} ${isOn ? "빼기" : "같이 보기"}`, { draft: (isOn ? picked.filter(name => name !== draft) : [...picked, draft]).join() });
  }
  document.body.append(nav);
};

const run = async () => {
  styleGallery();
  if (!filmed && !isMeasuring && (!sheet || query.has("menu"))) showMenu();
  if (!sheet && !played && !filmed && !isMeasuring) return;
  const paint = sheet ? SHEETS[sheet] : undefined;
  if (sheet && !paint) throw new Error(`없는 판이에요: ${sheet}`);
  const studios = [await createStudio(painter)];
  for (const draft of picked) studios.push(await createStudio(painter, draft));
  const who = query.get("who") === "male" ? "male" : "female";
  const mate = query.get("mate");
  const wearOf = (name: string) => (query.has(name) ? JSON.parse(query.get(name)!) : undefined);
  const looks = wornLooks(who, { mate: mate === "male" || mate === "female" ? mate : undefined, wear: wearOf("wear"), mateWear: wearOf("mateWear") });
  if (isMeasuring) return void Object.assign(window, { galleryJolts: measureJolts(studios.at(-1)!, who, looks) });
  const findClip = (name: string) => (name.startsWith(MEET_CLIP) ? meetClip(studios, name) : clipOf(studios[0]!.pet, name));
  if (filmed) return void Object.assign(window, { galleryFilm: createFilm(studios, who, looks, await findClip(filmed), Number(query.get("fps")) || 30) });
  if (played) return playClip(studios, who, looks, played, await findClip(played), query);
  await paint!(createBoard(studios, { who, looks, frames: Number(query.get("frames")) || PER_ROW, rows: query.get("rows")?.split(",").filter(Boolean) }));
};

try {
  await run();
  document.body.dataset.state = "done";
} catch (error) {
  document.body.append(Object.assign(document.createElement("pre"), { textContent: String(error instanceof Error ? error.stack : error) }));
  document.body.dataset.state = "failed";
  throw error;
}
