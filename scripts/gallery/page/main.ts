import "./clock";
import { paintCares, paintDuetActs, paintIdleActs, paintMoodActs, paintWalks } from "./acts";
import { cellsOnPage, createBoard, type IBoard } from "./board";
import { paintBasics, paintBottoms, paintGlasses, paintHair, paintHats, paintHeld, paintMoods, paintTops } from "./characters";
import { paintDraftActs, paintDraftLineup, paintDraftLooks, paintDraftRooms, paintDraftSmall } from "./drafts";
import { paintFurniture, paintObjets, paintOurFurniture, paintOurObjets } from "./furniture";
import { createStudio, type TPainterKind } from "./studio";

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
  "furniture-home": paintFurniture,
  "furniture-home-objet": paintObjets,
  "furniture-ours": paintOurFurniture,
  "furniture-ours-objet": paintOurObjets,
  "act-care": paintCares,
  "act-mood": paintMoodActs,
  "act-idle": paintIdleActs,
  "act-walk": paintWalks,
  "act-duet": paintDuetActs,
  "draft-lineup": paintDraftLineup,
  "draft-look": paintDraftLooks,
  "draft-acts": paintDraftActs,
  "draft-room": paintDraftRooms,
  "draft-small": paintDraftSmall,
};

Object.assign(window, { gallerySheets: Object.keys(SHEETS), galleryCells: cellsOnPage });
// 컴포넌트만 있는 파일을 고치면 React가 그 자리에서 바꿔 끼워서, 구워 둔 그림은 옛것으로 남는다.
import.meta.hot?.on("vite:afterUpdate", () => location.reload());

const query = new URLSearchParams(location.search);
const sheet = query.get("sheet");
const painter: TPainterKind = query.get("painter") === "2d" ? "2d" : "gpu";
const picked = query.get("draft")?.split(",").filter(Boolean) ?? [];

/** 브라우저에서 볼 때 판과 시안을 고르는 줄. 찍을 때는 그림에 들어가지 않게 sheet만 있는 주소에서도 숨긴다 */
const showMenu = () => {
  const nav = document.createElement("nav");
  const link = (text: string, change: Record<string, string>) => {
    const next = new URLSearchParams({ ...Object.fromEntries(query), menu: "1", ...change });
    nav.append(Object.assign(document.createElement("a"), { href: `?${next}`, textContent: text }));
  };
  for (const name of Object.keys(SHEETS)) link(name === sheet ? `[${name}]` : name, { sheet: name });
  link(painter === "gpu" ? "canvas 2D로 보기" : "GPU로 보기", { painter: painter === "gpu" ? "2d" : "gpu" });
  for (const draft of JSON.parse(document.getElementById("drafts")!.textContent!) as string[]) {
    const isOn = picked.includes(draft);
    link(`시안 ${draft} ${isOn ? "빼기" : "같이 보기"}`, { draft: (isOn ? picked.filter(name => name !== draft) : [...picked, draft]).join() });
  }
  document.body.append(nav);
};

const run = async () => {
  if (!sheet || query.has("menu")) showMenu();
  if (!sheet) return;
  const paint = SHEETS[sheet];
  if (!paint) throw new Error(`없는 판이에요: ${sheet}`);
  const studios = [await createStudio(painter)];
  for (const draft of picked) studios.push(await createStudio(painter, draft));
  await paint(createBoard(studios, query.get("who") === "male" ? "male" : "female"));
};

try {
  await run();
  document.body.dataset.state = "done";
} catch (error) {
  document.body.append(Object.assign(document.createElement("pre"), { textContent: String(error instanceof Error ? error.stack : error) }));
  document.body.dataset.state = "failed";
  throw error;
}
