import { applyHomeItem, DEFAULT_HOME, inDrawOrder, type IHome } from "@/features/pet/home";
import { artOf } from "./roomArt";
import { placeOf, type IRoomItem, type IRoomPlan } from "./roomPlan";

/**
 * 각자의 집의 도면과, 자리마다 가구를 하나씩 놓던 방(IHome.furniture)을 놓은 좌표와 서로 바꾸는 규칙.
 * 서버는 좌표를 모르는 예전 화면을 위해 furniture도 계속 저장한다(server/internal/pet/home_items.go). 자리와 좌표의 뜻은 여기만 안다
 */

/** 서버와 주고받는, 집에 놓은 가구 하나. 가구마다 하나씩만 놓아서 이름이 id다 */
export type THomeItem = Omit<IRoomItem, "id">;

/** 자리마다 하나씩 놓던 때 name을 그리던 데. 모르는 가구면 없다 */
export const homeSpotOf = (name: string): { x: number; y: number } | undefined => {
  const box = artOf(name)?.box;
  return box && { x: Math.round((box.left + box.right) / 2), y: Math.round(placeOf(name) === "wall" ? (box.top + box.bottom) / 2 : box.bottom) };
};

const SILL = { y: 157, ground: 198 } as const;
/** 앞으로 1만큼 끌어올 때마다 커지는 배율. 뒤쪽 자리의 가구는 작게 그려 두어서, 우리 방보다 가팔라야 소파 옆에 온 책장이 장난감처럼 보이지 않는다 */
const NEARER = 0.0025;

export const HOME_ROOM: IRoomPlan = {
  left: -96,
  right: 560,
  ceiling: -150,
  foot: 206,
  edge: 404,
  windows: [0],
  door: { x: 452, ground: 266 },
  doorWall: { left: 400, right: 504, top: 50 },
  // 책장과 화분처럼 뒤쪽 자리에 나란히 두던 것은 밑변이 206부터 214까지 조금씩 다르다. 앞쪽은 캐릭터가 걷는 데까지고, 더 앞은 돌보기 버튼에 가린다.
  floor: { back: 206, wallside: 214, front: 378 },
  sill: SILL,
  // 원래 자리에서는 그림 그대로라서, 좌표로 바꾼 집이 전과 같아 보인다.
  scaleOf: (name, ground) => (ground === undefined ? 1 : 1 + (ground - (placeOf(name) === "small" ? SILL.ground : (homeSpotOf(name)?.y ?? ground))) * NEARER),
  rows: { floor: [300, 350, 236], small: [SILL.y, 340, 370], rug: [314, 370, 270], wall: [88, 10, 140], ceiling: [56, 84] },
};

/** 서버가 준 집을 놓은 가구로 바꾼다. 겹쳤을 때 아래에 오는 것부터고, saved가 없으면 furniture를 모두 원래 자리에 놓는다 */
export const homeItemsFrom = ({ furniture }: IHome, saved: readonly THomeItem[] | null | undefined): IRoomItem[] => {
  const placed = (saved ?? []).map(item => ({ id: item.name, ...item }));
  // 좌표 없이 furniture에만 있는 것은 저장한 뒤에 예전 화면에서 놓은 것이다. 나중에 만진 것이라 맨 위에 둔다.
  const added = inDrawOrder(furniture.filter(name => !placed.some(item => item.name === name)));
  return [
    ...placed,
    ...added.flatMap(name => {
      const spot = homeSpotOf(name);
      return spot ? [{ id: name, name, ...spot, flip: false }] : [];
    }),
  ];
};

/** 예전 화면에 보여 줄 furniture. 같은 자리에 여럿이면 나중에 만진 것이 남는다 */
export const furnitureOf = (items: readonly IRoomItem[]): string[] => items.reduce((home, { name }) => applyHomeItem(home, "home", name), DEFAULT_HOME).furniture;
