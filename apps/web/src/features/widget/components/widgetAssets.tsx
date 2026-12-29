import { renderToStaticMarkup } from "react-dom/server";
import type { IPet } from "@/features/pet/api";
import { plainSvgOf, sanitizeCharacter, withGender } from "@/features/pet/components/Character";
import { GAUGES } from "@/features/pet/gauges";
import { INK, type ICharacterSpec } from "@/features/pet/parts.js";
import { FoodBookIcon } from "@/features/foods/components/FoodBookIcon";
import { PokeArt } from "@/features/poke/components/PokeArt";
import { TRAVELER_ICONS } from "@/features/map/components/TravelIcons";
import { DECO_MASKS } from "@/features/widget/decoMasks";
import { nativeApp } from "@/shared/lib/nativeApp";

// 캐릭터는 parts.js가 SVG로 그려서 위젯(SwiftUI)이 직접 그리지 못한다. 여기서 PNG로 만들어 앱에 넘기면 위젯이 그 파일을 읽는다.
// 그림 이름과 크기는 apps/ios/ThreadWidgets의 WidgetAssets.image("…")를 부르는 쪽과 맞춘다.

// 그리는 방법을 바꾸면 올린다. 캐릭터가 그대로여도 앱이 그림을 다시 받는다.
const ASSETS_VERSION = 5;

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
const FULL = { width: 240, crop: "-10 -44 220 264" };
const HEAD = { width: 168, crop: "12 -18 176 176" };
const POKE = { width: 630, height: 480, crop: "0 22 210 160" };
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
const standalone = (markup: string, width: number, height: number, crop?: string) => {
  const svg = markup.replace(/ class="[^"]*stroke-ink[^"]*"/g, ` stroke="${INK}"`).replace(/^<svg /, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `);
  return crop ? svg.replace(/viewBox="[^"]*"/, `viewBox="${crop}"`) : svg;
};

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

const fullOf = (spec: ICharacterSpec, face: Partial<ICharacterSpec>) => {
  const height = Math.round((FULL.width * 264) / 220);
  return rasterize(plainSvgOf({ ...spec, name: "", ...face }, FULL.width, FULL.crop), FULL.width, height);
};

/** 지도 핀과 일정 위젯에 넣는 얼굴. 손에 든 것은 머리를 가려서 뺀다 */
const headOf = (spec: ICharacterSpec) =>
  rasterize(plainSvgOf({ ...spec, name: "", left: undefined, right: undefined, both: undefined }, HEAD.width, HEAD.crop), HEAD.width, HEAD.width);

/** 콕 찌르기 위젯의 그림. 오른쪽 끝에서 소매가 잘려서 팔이 위젯 밖에서 들어오는 것처럼 보인다 */
const pokeOf = (face: ICharacterSpec | undefined, isPressed: boolean) =>
  rasterize(
    standalone(renderToStaticMarkup(<PokeArt style="cheek" isPressed={isPressed} isRepeating={false} hit={0} bump={0} face={face} />), POKE.width, POKE.height, POKE.crop),
    POKE.width,
    POKE.height,
  );

const iconOf = (icon: React.JSX.Element) => rasterize(standalone(renderToStaticMarkup(icon), ICON, ICON), ICON, ICON);

export const renderWidgetAssets = async (pet: IPet) => {
  const specs = specsOf(pet);
  const jobs: [string, Promise<string>][] = [
    ["poke-idle", pokeOf(specs.partner, false)],
    ["poke-hit", pokeOf(specs.partner, true)],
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
    for (const [variant, face] of Object.entries(variants)) jobs.push([`${who}-full-${variant}`, fullOf(spec, face)]);
  }
  const images: Record<string, string> = {};
  for (const [name, job] of jobs) images[name] = await job;
  return images;
};

export const sendWidgetAssets = async (pet: IPet, key: string) => {
  await nativeApp.setWidgetAssets(key, await renderWidgetAssets(pet));
};
