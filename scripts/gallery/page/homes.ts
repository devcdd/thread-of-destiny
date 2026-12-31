import type { THomeItem } from "@/features/pet/room/homePlan";
import { cellWidth, type IBoard } from "./board";
import { reseed, rest } from "./clock";
import { standAt } from "./furniture";
import { PLAIN } from "./looks";
import { houseOf, type ICrop } from "./studio";

/** 각자의 집에 가구를 놓은 배치를 방째로 보는 판 */

/** 방의 왼쪽 벽부터 문까지, 천장 장식부터 걷는 바닥의 앞쪽 끝까지 */
const CROP: ICrop = { left: -96, top: -40, width: 656, height: 444 };
const COLUMNS = 3;

const at = (name: string, x: number, y: number, flip = false): THomeItem => ({ name, x, y, flip });

interface IArrangement {
  id: string;
  label: string;
  /** 원래 자리에 놓을 가구 */
  furniture?: string[];
  /** 놓은 자리까지 적은 가구 */
  items?: THomeItem[];
  /** 캐릭터가 서는 자리 */
  stand: { x: number; ground: number };
  isNight?: boolean;
}

const SPOTS: IArrangement[] = [
  { id: "spots-1", label: "거실 가구와 화분", furniture: ["clock", "frame", "tulips", "rug", "lamp", "shelf", "plant", "books", "armchair", "sofa", "garland"], stand: { x: 180, ground: 296 } },
  { id: "spots-2", label: "키 큰 가구와 천장 장식", furniture: ["moons", "neon", "candles", "cloudrug", "washi", "fridge", "monstera", "gumball", "turntable", "piano", "chandelier", "hanging"], stand: { x: 180, ground: 296 } },
  { id: "spots-3", label: "밤", furniture: ["board", "cuckoo", "lava", "checkrug", "tuliplamp", "arcade", "olive", "goose", "moon", "fireplace", "pendant", "birdcage"], stand: { x: 180, ground: 296 }, isNight: true },
];

const PLACED: IArrangement[] = [
  {
    id: "placed-1",
    label: "문 쪽까지 넓게",
    items: [at("frame", 292, 80), at("clock", 350, 20), at("rug", 60, 330), at("sofa", 60, 320), at("lamp", -50, 230), at("shelf", 330, 212), at("plant", 380, 214), at("piano", 250, 236, true), at("tulips", 97, 157), at("pendant", 60, 40), at("heartrug", 420, 350)],
    stand: { x: 420, ground: 330 },
  },
  {
    id: "placed-2",
    label: "앞에 세운 가구와 앞뒤",
    items: [at("shelf", 10, 350), at("arcade", 100, 280), at("teddy", 200, 360), at("fridge", 300, 262), at("tulips", 250, 320), at("rug", 180, 320), at("guitar", 380, 340), at("moons", 200, 89), at("garland", 180, 20)],
    stand: { x: 170, ground: 320 },
  },
  {
    id: "placed-3",
    label: "밤, 앞으로 끌어온 조명",
    items: [at("lamp", 60, 330), at("candles", 250, 350), at("moon", 340, 300), at("neon", 230, 60), at("sofa", 180, 280), at("cloudrug", 180, 340), at("mushroom", 97, 157)],
    stand: { x: 130, ground: 330 },
    isNight: true,
  },
];

/** 같은 가구를 앞으로 끌어올수록 커지는 정도 */
const DEPTHS = [212, 236, 270, 300, 340, 378];
const LADDERS = ["shelf", "sofa", "tulips"];

const paint = async (board: IBoard, { id, label, furniture = [], items = [], stand, isNight = false }: IArrangement) => {
  const ratio = (cellWidth(COLUMNS) * devicePixelRatio) / CROP.width;
  for (const studio of board.studios) {
    reseed();
    const { pet } = studio;
    // 같은 가구를 여럿 세우는 줄도 있어서, 이름 대신 차례를 id로 쓴다.
    const home = furniture.length > 0 ? pet.furnishedOf({ ...pet.DEFAULT_HOME, furniture }, null) : { ...pet.DEFAULT_HOME, items: items.map((item, index) => ({ id: String(index), ...item })) };
    const { parts } = houseOf(studio, CROP, ratio, home, isNight);
    board.add(studio, id, label, studio.shoot(CROP, ratio, { ...parts, windows: pet.HOME_ROOM.windows, actor: standAt(studio, stand.x, stand.ground), marks: pet.createMarks(), spec: PLAIN.female, darkness: isNight ? 0.3 : 0 }));
    await rest();
  }
};

export const paintHomes = async (board: IBoard) => {
  board.title("각자의 집의 배치");
  board.section("원래 자리에 하나씩 놓은 집. 좌표를 저장한 적 없는 집은 이렇게 보인다");
  for (const each of SPOTS) await paint(board, each);
  board.section("끌어서 아무 데나 놓은 집");
  for (const each of PLACED) await paint(board, each);
  board.section("앞으로 끌어올수록 커지는 정도. 캐릭터는 늘 같은 크기다");
  for (const name of LADDERS)
    await paint(board, { id: `depth-${name}`, label: board.studios[0]!.pet.FURNITURE_LABELS[name]!, items: DEPTHS.map((y, index) => at(name, -40 + index * 88, y)), stand: { x: 500, ground: 330 } });
};
