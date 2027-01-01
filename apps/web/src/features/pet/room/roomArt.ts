import { fadeInks } from "@/features/pet/gpu/propLook";
import { drawInks } from "@/features/pet/ink";
import { bake, buildItem, FURNITURE_SHADE, sculptItem, type IItem } from "@/features/pet/stageRoom";

/** 우리 방에서 쓰는 가구 그림. 같은 가구를 여럿 놓고 칸에도 그려서, 이름마다 한 번만 읽고 놓을 때는 베껴 쓴다 */

const arts = new Map<string, IItem | undefined>();

export const artOf = (name: string) => {
  if (!arts.has(name)) arts.set(name, buildItem(name));
  return arts.get(name);
};

/** 키운 만큼 선도 굵어져서, 키운 배율의 절반쯤은 되돌린다 */
export const linesOf = (k: number) => 1 / (0.5 + k * 0.5);

/** 움직이지 않는 부분을 구운 그림. k는 놓았을 때의 배율이고, ratio는 화면 배율이다 */
export const bakeArt = ({ box, still }: Pick<IItem, "box" | "still">, ratio: number, k: number) => bake(box, ratio * k, ctx => drawInks(ctx, fadeInks(still), { shade: FURNITURE_SHADE, scale: linesOf(k) }));

const sculpted = new Map<string, ReturnType<typeof sculptItem>>();

/** 입체로 구운 그림. 꾸미기 칸은 크기가 모두 같아서 이름마다 한 번만 굽는다 */
export const sculptArt = (item: IItem, ratio: number) => {
  const key = `${item.name} ${ratio.toFixed(2)}`;
  let sprite = sculpted.get(key);
  if (!sprite) sculpted.set(key, (sprite = sculptItem(item, ratio)));
  return sprite;
};
