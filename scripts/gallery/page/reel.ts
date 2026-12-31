import { advance, clipNames, clipOf, TICK, type IScene } from "./acts";
import { real } from "./clock";
import type { MOVING, TWho } from "./looks";
import type { TStudio } from "./studio";

/** 동작 하나를 실제 속도로 돌린다. 브라우저에서는 되풀이해 보여 주고(playClip), 찍을 때는 한 장씩 넘겨준다(createFilm) */

/** 캐릭터 한 벌을 그리는 칸의 폭(CSS px) */
const PANEL = 380;
/** 한 번 돌고 나서 다시 시작하기 전에 쉬는 시간(초) */
const PAUSE = 0.6;
const SPEEDS = [1, 0.5, 0.25];
const DRAFT_COLOR = "#d6408c";

const nameOf = (studio: TStudio) => (studio.draft ? `시안 ${studio.draft}` : "지금");

const STYLE = `
  .clips { display: flex; flex-wrap: wrap; gap: 4px 12px; padding-bottom: 12px; font-size: 13px; }
  .clips b { flex-basis: 100%; }
  .reel { display: flex; flex-wrap: wrap; gap: 12px; }
  .reel figcaption { font-size: 15px; font-weight: 700; padding-top: 4px; }
  .controls { display: flex; gap: 8px; align-items: center; padding: 12px 0; font-size: 15px; }
  .controls button { font: inherit; padding: 6px 12px; border-radius: 8px; border: 1px solid #c9b8a6; background: #fffaf2; }
  .controls button[aria-pressed="true"] { background: #3a2a22; color: #fffaf2; }
`;

/** 브라우저에서 한 동작을 지금 것과 시안으로 나란히 되풀이한다. query는 다른 동작으로 가는 링크를 만들 때 쓴다 */
export const playClip = (studios: TStudio[], who: TWho, looks: typeof MOVING, name: string, query: URLSearchParams) => {
  const clip = clipOf(studios[0]!.pet, name);
  document.head.append(Object.assign(document.createElement("style"), { textContent: STYLE }));
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) => Object.assign(document.createElement(tag), props);

  const list = make("div", { className: "clips" });
  let group = "";
  for (const each of clipNames(studios[0]!.pet)) {
    const [sheet] = each.name.split("/");
    if (sheet !== group) list.append(make("b", { textContent: (group = sheet!) }));
    const next = new URLSearchParams({ ...Object.fromEntries(query), play: each.name });
    list.append(make("a", { href: `?${next}`, textContent: each.name === name ? `[${each.label}]` : each.label }));
  }

  const controls = make("div", { className: "controls" });
  const clock = make("span");
  let speed = 1;
  let isPaused = false;
  const speedButtons = SPEEDS.map(each => {
    const button = make("button", { textContent: `${each}배`, ariaPressed: String(each === speed) });
    button.onclick = () => {
      speed = each;
      for (const [i, other] of speedButtons.entries()) other.ariaPressed = String(SPEEDS[i] === speed);
    };
    return button;
  });
  const pause = make("button", { textContent: "멈춤" });
  pause.onclick = () => {
    isPaused = !isPaused;
    pause.textContent = isPaused ? "계속" : "멈춤";
  };
  const again = make("button", { textContent: "처음부터" });
  controls.append(...speedButtons, pause, again, clock);

  const reel = make("div", { className: "reel" });
  const canvases = studios.map(studio => {
    const canvas = make("canvas");
    canvas.style.borderRadius = "8px";
    if (studio.draft) canvas.style.outline = `3px solid ${DRAFT_COLOR}`;
    const figure = make("figure");
    figure.style.margin = "0";
    figure.append(canvas, make("figcaption", { textContent: nameOf(studio) }));
    reel.append(figure);
    return canvas;
  });
  document.body.append(make("h1", { textContent: clip.label }), controls, reel, make("h2", { textContent: "다른 동작" }), list);

  let scenes: IScene[] = [];
  let time = 0;
  const show = () => {
    for (const [i, scene] of scenes.entries()) {
      const canvas = scene.shoot(canvases[i]);
      Object.assign(canvas.style, { width: `${canvas.width / devicePixelRatio}px`, height: `${canvas.height / devicePixelRatio}px` });
    }
  };
  /** GPU로 그린 것은 그린 그 자리에서 떠야 해서, 장면을 열면 곧바로 첫 장을 뜬다 */
  const restart = () => {
    for (const scene of scenes) scene.close();
    scenes = studios.map(studio => clip.open(studio, who, PANEL, looks));
    time = 0;
    show();
  };
  again.onclick = restart;
  restart();

  let last = real.now();
  const frame = () => {
    const now = real.now();
    const dt = isPaused ? 0 : Math.min(0.05, (now - last) / 1000) * speed;
    last = now;
    const seconds = Math.max(...scenes.map(scene => scene.seconds));
    if (dt > 0) {
      time += dt;
      if (time > seconds + PAUSE) restart();
      else if (time <= seconds) {
        advance(scenes, dt);
        show();
      }
    }
    clock.textContent = `${Math.min(time, seconds).toFixed(2)}초 / ${seconds.toFixed(2)}초`;
    real.frame(frame);
  };
  real.frame(frame);
};

/** 한 동작을 초당 fps장으로 찍는다. 지금 것과 시안을 한 장에 나란히 붙인다 */
export const createFilm = (studios: TStudio[], who: TWho, looks: typeof MOVING, name: string, fps: number) => {
  const clip = clipOf(studios[0]!.pet, name);
  const scenes = studios.map(studio => clip.open(studio, who, PANEL, looks));
  const cells = scenes.map(scene => scene.shoot());
  const seconds = Math.max(...scenes.map(scene => scene.seconds));
  const count = Math.round(seconds * fps) + 1;

  const px = devicePixelRatio;
  const [pad, gap, head, foot] = [12 * px, 10 * px, 30 * px, 26 * px];
  const sheet = document.createElement("canvas");
  sheet.width = pad * 2 + cells.reduce((sum, cell) => sum + cell.width, 0) + gap * (cells.length - 1);
  sheet.height = head + Math.max(...cells.map(cell => cell.height)) + foot + pad;
  const ctx = sheet.getContext("2d")!;

  const compose = (time: number) => {
    ctx.fillStyle = "#f4ece2";
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.textBaseline = "middle";
    let left = pad;
    for (const [i, cell] of cells.entries()) {
      const { draft } = studios[i]!;
      ctx.font = `700 ${15 * px}px -apple-system, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillStyle = draft ? DRAFT_COLOR : "#3a2a22";
      ctx.fillText(nameOf(studios[i]!), left + 2 * px, head / 2);
      ctx.drawImage(cell, left, head);
      if (draft) {
        ctx.strokeStyle = DRAFT_COLOR;
        ctx.lineWidth = 3 * px;
        ctx.strokeRect(left + 1.5 * px, head + 1.5 * px, cell.width - 3 * px, cell.height - 3 * px);
      }
      left += cell.width + gap;
    }
    ctx.font = `500 ${13 * px}px -apple-system, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = "#3a2a22";
    ctx.fillText(`${clip.label}  ${time.toFixed(2)}초`, pad + 2 * px, sheet.height - pad - foot / 2 + 4 * px);
  };

  let index = 0;
  let time = 0;
  return {
    count,
    /** 다음 장을 PNG로 돌려준다. 다 찍었으면 비어 있다 */
    next() {
      if (index >= count) return undefined;
      const until = index / fps;
      while (time < until - 1e-6) {
        const dt = Math.min(TICK, until - time);
        advance(scenes, dt);
        time += dt;
      }
      // 첫 장은 장면을 열면서 떠 두었다.
      if (index > 0) for (const [i, scene] of scenes.entries()) scene.shoot(cells[i]);
      compose(time);
      index += 1;
      return sheet.toDataURL("image/png");
    },
  };
};
