import type { ISpot, IWorld } from "@/features/pet/actor";
import { LIGHTS } from "@/features/pet/stageRoom";
import { CENTER_X } from "@/features/pet/stageView";
import { chairOf, HOME_ROOM, homeSpotOf, rugSpotOf } from "./homePlan";
import type { TRoomPainter } from "./roomPainter";

/** 구경할 때 가구 가운데에서 옆으로 떨어져 서는 거리 */
const BESIDE = 68;

/** 집에서 캐릭터가 혼자 찾아갈 만한 곳. 놓은 가구에 앉거나 그 옆에서 구경하고, 러그에 앉거나 창밖을 본다 */
export const homeSpotsOf = (painter: Pick<TRoomPainter, "placed" | "press" | "poke">, world: IWorld): ISpot[] => {
  // 캐릭터가 혼자 구경하는 것이라 휴대폰을 울리지 않고, 사용자가 켜고 끈 조명도 바꾸지 않는다.
  const quiet = { ...world, haptic: () => {} };
  const visit = (id: string, name: string) => (LIGHTS[name] ? painter.press(id) : painter.poke(id, quiet));
  const spots = painter.placed.flatMap<ISpot>(item => {
    const { id, name } = item;
    if (item.place === "rug") return [{ ...rugSpotOf(item, 290), seat: -9, faces: 1, act: "sit" }];
    if (item.on !== undefined || HOME_ROOM.layerOf(item) !== "floor") return [];
    const chair = chairOf(item);
    if (chair) return [{ x: chair.x, ground: chair.ground, seat: chair.lift, faces: chair.faces, act: "sit", onArrive: () => painter.press(id) }];
    const side = item.x < CENTER_X ? 1 : -1;
    const ground = Math.min(world.front, Math.max(world.back, 298 + item.y - homeSpotOf(name)!.y));
    return [{ x: item.x + side * BESIDE, ground, faces: side > 0 ? -1 : 1, act: "admire", onArrive: () => visit(id, name) }];
  });
  return [...spots, { x: 108, ground: world.back + 3, faces: -1, act: "admire" }];
};
