// 프레임이 쓰는 글꼴과 이름, 멘트에 고르는 글꼴. 미리보기는 Google Fonts CSS를 붙여 화면에 보이는 글자 조각만 받고,
// 저장본은 SVG를 이미지로 그리면 페이지 글꼴을 못 써서 쓰인 글자만 잘라 받은 글꼴을 SVG 안에 넣는다.
import { matchWeight } from "@/features/booth/frames";
import { TYPEFACES } from "@/features/booth/typefaces";

/** 프레임이 부르는 Google Fonts 글꼴과 받는 굵기. 미리보기와 저장본이 같은 굵기 가운데서 고르게 둘 다 이 목록만 받는다 */
const GOOGLE_WEIGHTS: Record<string, number[]> = {
  "Bagel Fat One": [400],
  "Black Han Sans": [400],
  "Bodoni Moda": [400, 500, 700, 900],
  "Do Hyeon": [400],
  Gaegu: [300, 400, 700],
  "Gowun Batang": [400, 700],
  Jua: [400],
  Limelight: [400],
  "Nanum Pen Script": [400],
  "Noto Sans KR": [400, 500, 700, 900],
  "Pinyon Script": [400],
  "Share Tech Mono": [400],
  "Song Myung": [400],
  "Yeon Sung": [400],
};

const GALMURI = "https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist";
const GALMURI_FILES: Record<number, string> = { 400: "Galmuri11.woff2", 700: "Galmuri11-Bold.woff2" };

/** Google Fonts에 없는 글꼴 가운데 글자 묶음으로 나눈 CSS를 주는 것. 저장본에는 쓰인 글자가 든 묶음만 넣는다 */
const SLICED_CSS: Record<string, string> = {
  "Pretendard Variable": "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css",
};

/** 고르는 글꼴 가운데 Google Fonts에서 받는 것. 프레임도 부르는 글꼴은 프레임 목록의 굵기를 그대로 쓴다 */
const TYPEFACE_WEIGHTS: Record<string, number[]> = Object.fromEntries(
  TYPEFACES.filter(face => !SLICED_CSS[face.family] && face.family !== "Galmuri11" && !GOOGLE_WEIGHTS[face.family]).map(face => [face.family, face.weights]),
);

const googleWeightsOf = (family: string) => GOOGLE_WEIGHTS[family] ?? TYPEFACE_WEIGHTS[family];

const familyParam = (family: string, weights: number[]) => {
  const name = family.replaceAll(" ", "+");
  return weights.length === 1 && weights[0] === 400 ? name : `${name}:wght@${weights.join(";")}`;
};

const googleLink = (weights: Record<string, number[]>) => {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${Object.entries(weights)
    .map(([family, list]) => `family=${familyParam(family, list)}`)
    .join("&")}&display=swap`;
  return link;
};

let isPreviewLoaded = false;

/** 미리보기 글꼴을 한 번만 붙인다. 한글 글꼴도 unicode-range로 나뉘어 있어서 화면에 나온 글자 조각만 내려받는다 */
export const loadPreviewFonts = () => {
  if (isPreviewLoaded) return;
  isPreviewLoaded = true;
  document.head.append(googleLink(GOOGLE_WEIGHTS));
  const style = document.createElement("style");
  style.textContent = Object.entries(GALMURI_FILES)
    .map(([weight, file]) => `@font-face{font-family:Galmuri11;font-weight:${weight};font-display:swap;src:url(${GALMURI}/${file}) format("woff2")}`)
    .join("");
  document.head.append(style);
};

let isTypefacesLoaded = false;

/** 이름과 멘트에 고르는 글꼴을 한 번만 붙인다. 견본을 그리거나 고른 글꼴로 다시 열 때 부른다 */
export const loadTypefaces = () => {
  if (isTypefacesLoaded) return;
  isTypefacesLoaded = true;
  loadPreviewFonts();
  document.head.append(googleLink(TYPEFACE_WEIGHTS));
  for (const href of Object.values(SLICED_CSS)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.append(link);
  }
};

const unescapeXml = (text: string) => text.replace(/&(amp|lt|gt|quot);/g, (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[name] ?? "");

/**
 * SVG의 <text>마다 글꼴과 굵기, 글자를 모은다. textPath처럼 안에 든 태그는 걷어 내고 글자만 센다.
 * 영문 글꼴 뒤에 한글 글꼴을 잇는 것처럼 여럿을 적었으면 어느 글꼴이 어느 글자를 그릴지 몰라서 글자를 모두 넘긴다. 받는 쪽이 가진 글자만 준다
 */
export const collectFontTexts = (svg: string) => {
  const used = new Map<string, { weights: Set<number>; chars: Set<string> }>();
  for (const match of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const attrs = match[1] ?? "";
    const families = [...(/font-family="([^"]*)"/.exec(attrs)?.[1] ?? "").matchAll(/'([^']+)'/g)].map(each => each[1]!);
    if (families.length === 0) continue;
    const weight = Number(/font-weight="(\d+)"/.exec(attrs)?.[1] ?? 400);
    const chars = [...unescapeXml((match[2] ?? "").replace(/<[^>]*>/g, ""))];
    for (const family of families) {
      const entry = used.get(family) ?? { weights: new Set<number>(), chars: new Set<string>() };
      entry.weights.add(weight);
      for (const ch of chars) entry.chars.add(ch);
      used.set(family, entry);
    }
  }
  return used;
};

const dataUris = new Map<string, Promise<string>>();

const dataUriOf = (url: string) => {
  let made = dataUris.get(url);
  if (!made) {
    made = fetch(url)
      .then(res => {
        if (!res.ok) throw new Error("글꼴을 받지 못했어요.");
        return res.blob();
      })
      .then(
        blob =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(new Error("글꼴을 읽지 못했어요."));
            reader.readAsDataURL(blob);
          }),
      );
    made.catch(() => dataUris.delete(url));
    dataUris.set(url, made);
  }
  return made;
};

const googleCss = async (family: string, weights: number[], chars: string) => {
  const res = await fetch(`https://fonts.googleapis.com/css2?family=${familyParam(family, weights)}&text=${encodeURIComponent(chars)}&display=block`);
  if (!res.ok) throw new Error("글꼴을 받지 못했어요.");
  const css = await res.text();
  const urls = [...new Set([...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1]!))];
  const inlined = await Promise.all(urls.map(dataUriOf));
  return urls.reduce((text, url, i) => text.replaceAll(`url(${url})`, `url(${inlined[i]!})`), css);
};

const textCss = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("글꼴을 받지 못했어요.");
  return res.text();
};

const slicedCssCache = new Map<string, Promise<string>>();

const inUnicodeRange = (range: string, code: number) =>
  range.split(",").some(part => {
    const [from, to] = part.trim().replace(/^U\+/i, "").split("-");
    const lo = parseInt(from ?? "", 16);
    return code >= lo && code <= (to ? parseInt(to, 16) : lo);
  });

/** 글자 묶음으로 나눈 CSS에서 쓰인 글자가 든 묶음만 골라 파일을 data URI로 바꿔 넣는다 */
const slicedCss = async (cssUrl: string, chars: string[]) => {
  let loading = slicedCssCache.get(cssUrl);
  if (!loading) {
    loading = textCss(cssUrl);
    loading.catch(() => slicedCssCache.delete(cssUrl));
    slicedCssCache.set(cssUrl, loading);
  }
  const codes = chars.map(ch => ch.codePointAt(0)!);
  const faces = ((await loading).match(/@font-face\s*{[^}]*}/g) ?? []).filter(face => {
    const range = /unicode-range:\s*([^;}]+)/.exec(face)?.[1];
    return !range || codes.some(code => inUnicodeRange(range, code));
  });
  const inlined = await Promise.all(
    faces.map(async face => {
      const url = /url\(([^)]+)\)/.exec(face)?.[1]?.replace(/^["']|["']$/g, "");
      return url ? face.replace(/url\([^)]+\)/, `url(${await dataUriOf(new URL(url, cssUrl).href)})`) : face;
    }),
  );
  return inlined.join("");
};

/**
 * 저장본 SVG에 넣을 @font-face. 글꼴을 못 받으면 그 글꼴만 빼고 이어 가서, 저장이 막히지 않고 그 글자만 기본 글꼴로 나온다
 */
export const embeddedFontCss = async (svg: string) => {
  const used = collectFontTexts(svg);
  const parts = await Promise.all(
    [...used].map(async ([family, { weights, chars }]) => {
      try {
        if (family === "Galmuri11") {
          const faces = await Promise.all(
            [...new Set([...weights].map(w => (w >= 600 ? 700 : 400)))].map(async w => `@font-face{font-family:Galmuri11;font-weight:${w};src:url(${await dataUriOf(`${GALMURI}/${GALMURI_FILES[w]}`)}) format("woff2")}`),
          );
          return faces.join("");
        }
        const sliced = SLICED_CSS[family];
        if (sliced) return await slicedCss(sliced, [...chars]);
        const available = googleWeightsOf(family);
        if (!available) return "";
        const asked = [...new Set([...weights].map(w => matchWeight(available, w)))].sort((a, b) => a - b);
        return await googleCss(family, asked, [...chars].join(""));
      } catch {
        return "";
      }
    }),
  );
  return parts.join("");
};
