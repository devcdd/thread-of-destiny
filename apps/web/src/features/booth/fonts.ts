// 프레임이 쓰는 글꼴. 미리보기는 Google Fonts CSS를 붙여 화면에 보이는 글자 조각만 받고,
// 저장본은 SVG를 이미지로 그리면 페이지 글꼴을 못 써서 쓰인 글자만 잘라 받은 글꼴을 SVG 안에 넣는다.

/** Google Fonts에 있는 굵기. 없는 굵기를 달라고 하면 CSS 요청이 실패해서 가장 가까운 굵기로 바꿔 부른다 */
const GOOGLE_WEIGHTS: Record<string, number[]> = {
  "Bagel Fat One": [400],
  "Black Han Sans": [400],
  "Bodoni Moda": [400, 500, 600, 700, 800, 900],
  "Do Hyeon": [400],
  Gaegu: [300, 400, 700],
  "Gowun Batang": [400, 700],
  Jua: [400],
  Limelight: [400],
  "Nanum Pen Script": [400],
  "Noto Sans KR": [100, 200, 300, 400, 500, 600, 700, 800, 900],
  "Pinyon Script": [400],
  "Share Tech Mono": [400],
  "Song Myung": [400],
  "Yeon Sung": [400],
};

const GALMURI = "https://cdn.jsdelivr.net/npm/galmuri@2.40.3/dist";
const GALMURI_FILES: Record<number, string> = { 400: "Galmuri11.woff2", 700: "Galmuri11-Bold.woff2" };

const familyParam = (family: string, weights: number[]) => {
  const name = family.replaceAll(" ", "+");
  return weights.length === 1 && weights[0] === 400 ? name : `${name}:wght@${weights.join(";")}`;
};

const nearestWeight = (family: string, weight: number) =>
  (GOOGLE_WEIGHTS[family] ?? [400]).reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best));

let isPreviewLoaded = false;

/** 미리보기 글꼴을 한 번만 붙인다. 한글 글꼴도 unicode-range로 나뉘어 있어서 화면에 나온 글자 조각만 내려받는다 */
export const loadPreviewFonts = () => {
  if (isPreviewLoaded) return;
  isPreviewLoaded = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${Object.entries(GOOGLE_WEIGHTS)
    .map(([family, weights]) => `family=${familyParam(family, weights.length > 3 ? [400, 500, 700, 900] : weights)}`)
    .join("&")}&display=swap`;
  document.head.append(link);
  const style = document.createElement("style");
  style.textContent = Object.entries(GALMURI_FILES)
    .map(([weight, file]) => `@font-face{font-family:Galmuri11;font-weight:${weight};font-display:swap;src:url(${GALMURI}/${file}) format("woff2")}`)
    .join("");
  document.head.append(style);
};

const unescapeXml = (text: string) => text.replace(/&(amp|lt|gt|quot);/g, (_, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"' })[name] ?? "");

/** SVG의 <text>마다 글꼴과 굵기, 글자를 모은다. textPath처럼 안에 든 태그는 걷어 내고 글자만 센다 */
export const collectFontTexts = (svg: string) => {
  const used = new Map<string, { weights: Set<number>; chars: Set<string> }>();
  for (const match of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const attrs = match[1] ?? "";
    const family = /font-family="'([^']+)'/.exec(attrs)?.[1];
    if (!family) continue;
    const weight = Number(/font-weight="(\d+)"/.exec(attrs)?.[1] ?? 400);
    const entry = used.get(family) ?? { weights: new Set<number>(), chars: new Set<string>() };
    entry.weights.add(weight);
    for (const ch of unescapeXml((match[2] ?? "").replace(/<[^>]*>/g, ""))) entry.chars.add(ch);
    used.set(family, entry);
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
        if (!GOOGLE_WEIGHTS[family]) return "";
        const asked = [...new Set([...weights].map(w => nearestWeight(family, w)))].sort((a, b) => a - b);
        return await googleCss(family, asked, [...chars].join(""));
      } catch {
        return "";
      }
    }),
  );
  return parts.join("");
};
