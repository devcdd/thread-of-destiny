import { renderToStaticMarkup } from "react-dom/server";
import type { IPet } from "@/features/pet/api";
import { sanitizeCharacter, withGender } from "@/features/pet/components/Character";
import { BUST_VIEW, COLLAPSED_VIEW, FACE_VIEW } from "@/features/pet/crops";
import { GAUGES } from "@/features/pet/gauges";
import { INK, type ICharacterSpec } from "@/features/pet/parts.js";
import { bakePortrait, portraitImage, toImage } from "@/features/pet/portraitMount";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { HAND_PLACES, HIT_COLOR, HIT_MARKS } from "@/features/poke/components/PokeShapes";
import { bakePoke, HAND_VIEW, POKED_VIEW } from "@/features/poke/pokePictures";
import { TRAVELER_ICONS } from "@/features/map/components/TravelIcons";
import { DECO_MASKS } from "@/features/widget/decoMasks";
import { nativeApp } from "@/shared/lib/nativeApp";

// 캐릭터는 웹에서 구워서 위젯(SwiftUI)이 직접 그리지 못한다. 여기서 PNG로 만들어 앱에 넘기면 위젯이 그 파일을 읽는다.
// 그림 이름과 크기는 apps/ios/ThreadWidgets의 WidgetAssets.image("…")를 부르는 쪽과 맞춘다.

// 그리는 방법을 바꾸면 올린다. 캐릭터가 그대로여도 앱이 그림을 다시 받는다.
const ASSETS_VERSION = 9;

type TWho = "mine" | "partner";

/** mine은 상대가 돌보는 내 캐릭터, partner는 내가 돌보는 상대 캐릭터다. 성별을 고르기 전이면 캐릭터가 없다 */
const specsOf = (pet: IPet): Partial<Record<TWho, ICharacterSpec>> => ({
  mine: pet.mine?.gender ? withGender(sanitizeCharacter(pet.mine.character), pet.mine.gender) : undefined,
  partner: pet.gender ? withGender(sanitizeCharacter(pet.character), pet.gender) : undefined,
});

/** 두 캐릭터의 모습이 같으면 같은 값이 나온다. 앱이 가진 그림과 견줘서 같으면 다시 보내지 않는다 */
export const widgetAssetsKey = (pet: IPet) => {
  const text = JSON.stringify([ASSETS_VERSION, specsOf(pet)]);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${ASSETS_VERSION}-${hash.toString(36)}-${text.length}`;
};

// 위젯은 화면 배율 3배까지 있어서 보이는 크기의 3배쯤으로 만든다.
const FULL_WIDTH = 240;
const HEAD_WIDTH = 168;
const POKE = { width: 630, view: [0, 22, 210, 160] } as const;
const ICON = 144;

/** 게이지가 바닥났을 때의 표정. 위젯이 게이지 값으로 이 가운데 하나를 고른다(PetWidget.swift의 variant) */
const FULL_VARIANTS: Record<string, Partial<ICharacterSpec>> = {
  normal: {},
  hungry: GAUGES[0].face,
  sleepy: GAUGES[1].face,
  sulky: GAUGES[2].face,
  collapsed: { collapsed: true },
};

/** React로 그린 SVG를 혼자서도 그려지게 고친다. Tailwind 클래스는 그림 파일 안에서 먹지 않아서 색을 직접 적는다 */
const standalone = (markup: string, size: number) =>
  markup.replace(/ class="[^"]*stroke-ink[^"]*"/g, ` stroke="${INK}"`).replace(/^<svg /, `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" `);

const rasterize = (svg: string, width: number, height: number) =>
  new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("그림판을 만들지 못했습니다"));
        return;
      }
      context.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => reject(new Error("그림을 읽지 못했습니다"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });

const EMPTY_HANDS: Partial<ICharacterSpec> = { left: undefined, right: undefined, both: undefined };

/** 연인 키우기 위젯에 세우는 모습. 위젯에서는 폭이 64pt뿐이라 온몸 대신 머리와 어깨를 넣고, 엎어진 몸만 통째로 넣는다 */
const standOf = async (spec: ICharacterSpec, face: Partial<ICharacterSpec>) => {
  if (face.collapsed) return portraitImage({ ...spec, name: "", ...face }, COLLAPSED_VIEW, FULL_WIDTH);
  const canvas = await bakePortrait({ ...spec, name: "", ...EMPTY_HANDS, ...face }, BUST_VIEW, FULL_WIDTH);
  const { width, height } = canvas;
  // 잘린 가슴이 반듯하지 않게 아래를 둥글린다. 지도 핀(mapMarkers의 BUST)과 같은 모양이다.
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.76, width / 2, height * 0.24, 0, 0, Math.PI);
  ctx.lineTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.fill();
  return toImage(canvas);
};

/** 지도 핀과 일정 위젯에 넣는 얼굴. 손에 든 것은 머리를 가려서 뺀다 */
const headOf = (spec: ICharacterSpec) => portraitImage({ ...spec, name: "", ...EMPTY_HANDS }, FACE_VIEW, HEAD_WIDTH);

/** 콕 찌르기 위젯의 그림. 오른쪽 끝에서 소매가 잘려서 팔이 위젯 밖에서 들어오는 것처럼 보인다 */
const pokesOf = async (face: ICharacterSpec | undefined) => {
  const ratio = POKE.width / POKE.view[2];
  const pictures = await bakePoke({ style: "cheek", face, color: INK, ratio });
  const kind = face ? "face" : "cheek";
  const { x, y, angle, scale, dx, dy } = HAND_PLACES[kind];
  const draw = (isPressed: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = POKE.width;
    canvas.height = Math.round(POKE.view[3] * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.scale(ratio, ratio);
    ctx.translate(-POKE.view[0], -POKE.view[1]);
    ctx.drawImage(isPressed ? pictures.pressed : pictures.idle, ...POKED_VIEW);
    if (isPressed) {
      ctx.strokeStyle = HIT_COLOR;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.stroke(new Path2D(HIT_MARKS[kind]));
    } else ctx.translate(dx, dy);
    // PokeArt가 손을 놓는 순서와 같다. 오른쪽을 가리키게 그린 손을 x와 y를 맞바꿔 아래로 향하게 한다.
    ctx.translate(x, y);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.transform(0, 1, 1, 0, 0, 0);
    ctx.scale(scale, scale);
    ctx.drawImage(pictures.hand, ...HAND_VIEW);
    return toImage(canvas);
  };
  return { idle: draw(false), hit: draw(true) };
};

const iconOf = (icon: React.JSX.Element) => rasterize(standalone(renderToStaticMarkup(icon), ICON), ICON, ICON);

export const renderWidgetAssets = async (pet: IPet) => {
  const specs = specsOf(pet);
  const pokes = pokesOf(specs.partner);
  const jobs: [string, Promise<string>][] = [
    ["poke-idle", pokes.then(({ idle }) => idle)],
    ["poke-hit", pokes.then(({ hit }) => hit)],
    ["icon-foodbook", iconOf(<FoodBookIcon />)],
  ];
  for (const [id, Icon] of Object.entries(TRAVELER_ICONS)) jobs.push([`traveler-${id}`, iconOf(<Icon />)]);
  for (const { name, svg, width, height } of DECO_MASKS) jobs.push([name, rasterize(svg, width, height)]);
  for (const who of ["mine", "partner"] as const) {
    const spec = specs[who];
    if (!spec) continue;
    jobs.push([`${who}-head`, headOf(spec)]);
    // 내 캐릭터는 화면에서도 게이지가 바닥났다고 울거나 엎어지지 않는다. 그림이 없는 표정은 위젯이 평소 모습(normal)으로 그린다.
    const variants = who === "mine" ? { normal: FULL_VARIANTS.normal! } : FULL_VARIANTS;
    for (const [variant, face] of Object.entries(variants)) jobs.push([`${who}-full-${variant}`, standOf(spec, face)]);
  }
  const images: Record<string, string> = {};
  for (const [name, job] of jobs) images[name] = await job;
  return images;
};

export const sendWidgetAssets = async (pet: IPet, key: string) => {
  await nativeApp.setWidgetAssets(key, await renderWidgetAssets(pet));
};
