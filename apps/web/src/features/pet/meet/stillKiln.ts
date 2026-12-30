import { boxOf, drawStill, type IBox, type IInk } from "@/features/pet/ink";

/** 한 장으로 굽는 가로 화소의 상한. 오래된 기기의 canvas 한도(4096)보다 넉넉히 작게 잡는다 */
const TILE_PIXELS = 2048;
/** 이보다 넓으면서 선이 몇 개뿐인 그림은 굽지 않는다. 언덕과 길처럼 넓게 칠한 것은 그리는 값보다 구운 그림이 쓰는 메모리가 더 크다 */
const PLAIN_PIXELS = 1_200_000;
const PLAIN_INKS = 8;
/** 한 장소에서 구워 두는 화소의 상한. 넘으면 남은 그림은 그때그때 그린다 */
const BUDGET_PIXELS = 12_000_000;
/** 둥근 선 끝과 꺾인 자리가 그림 크기 밖으로 나가는 만큼 */
const PAD = 3;

export interface ITileArea {
  left: number;
  top: number;
  width: number;
  height: number;
  pixelWidth: number;
  pixelHeight: number;
}

/** 그림을 구울 조각들. 조각의 경계는 화소에 맞춰서, 나눠 구운 그림을 나란히 찍어도 이은 자리가 어긋나지 않는다 */
export const tilesOf = (box: IBox, ratio: number, tilePixels = TILE_PIXELS): ITileArea[] => {
  const left = Math.floor(box.left - PAD);
  const top = Math.floor(box.top - PAD);
  const pixelWidth = Math.max(1, Math.ceil((box.right + PAD - left) * ratio));
  const pixelHeight = Math.max(1, Math.ceil((box.bottom + PAD - top) * ratio));
  const tiles: ITileArea[] = [];
  for (let from = 0; from < pixelWidth; from += tilePixels) {
    const width = Math.min(tilePixels, pixelWidth - from);
    tiles.push({ left: left + from / ratio, top, width: width / ratio, height: pixelHeight / ratio, pixelWidth: width, pixelHeight });
  }
  return tiles;
};

/** 넓고 단순해서 굽지 않고 그때그때 그리는 그림인지 */
export const isPlain = (inks: IInk[], box: IBox, ratio: number) => inks.length <= PLAIN_INKS && (box.right - box.left) * (box.bottom - box.top) * ratio * ratio > PLAIN_PIXELS;

interface ITile extends ITileArea {
  image: HTMLCanvasElement;
}

/**
 * 모양이 바뀌지 않는 그림을 처음 그릴 때 구워 두고, 다음부터는 구운 그림을 찍는다.
 * 넓은 장소의 나무와 집을 매 프레임 선으로 다시 그리면 휴대폰에서 프레임이 밀려서, 방(stageRoom)처럼 한 번만 그린다
 */
export const createStillKiln = () => {
  let ratio = 0;
  let pixels = 0;
  /** undefined는 굽지 않고 그때그때 그리는 그림이다 */
  const sheets = new Map<IInk[], Map<string, ITile[] | undefined>>();

  const drop = () => {
    // 크기를 0으로 줄여야 iOS가 canvas 메모리를 바로 돌려준다.
    for (const kinds of sheets.values()) for (const tiles of kinds.values()) for (const tile of tiles ?? []) tile.image.width = tile.image.height = 0;
    sheets.clear();
    pixels = 0;
  };

  const bake = (inks: IInk[], shade: string | undefined): ITile[] | undefined => {
    const box = boxOf(inks);
    if (!Number.isFinite(box.left) || isPlain(inks, box, ratio)) return undefined;
    const areas = tilesOf(box, ratio);
    const size = areas.reduce((sum, area) => sum + area.pixelWidth * area.pixelHeight, 0);
    if (pixels + size > BUDGET_PIXELS) return undefined;
    const tiles: ITile[] = [];
    for (const area of areas) {
      const image = document.createElement("canvas");
      image.width = area.pixelWidth;
      image.height = area.pixelHeight;
      const ctx = image.getContext("2d");
      // 메모리가 모자라면 canvas를 못 만든다. 구운 데까지 버리고 선으로 그린다.
      if (!ctx) {
        for (const tile of tiles) tile.image.width = tile.image.height = 0;
        return undefined;
      }
      ctx.setTransform(ratio, 0, 0, ratio, -area.left * ratio, -area.top * ratio);
      drawStill(ctx, inks, shade);
      tiles.push({ ...area, image });
    }
    pixels += size;
    return tiles;
  };

  return {
    /** 그림 한 칸의 화소 수. 바뀌면 구워 둔 것을 버리고 다시 굽는다 */
    setRatio(next: number) {
      if (next === ratio) return;
      ratio = next;
      drop();
    },
    draw(ctx: CanvasRenderingContext2D, inks: IInk[], shade?: string) {
      if (ratio <= 0) return drawStill(ctx, inks, shade);
      let kinds = sheets.get(inks);
      if (!kinds) sheets.set(inks, (kinds = new Map()));
      const kind = shade ?? "";
      if (!kinds.has(kind)) kinds.set(kind, bake(inks, shade));
      const tiles = kinds.get(kind);
      if (!tiles) return drawStill(ctx, inks, shade);
      for (const tile of tiles) ctx.drawImage(tile.image, tile.left, tile.top, tile.width, tile.height);
    },
    release: drop,
  };
};

export type TStillKiln = ReturnType<typeof createStillKiln>;
