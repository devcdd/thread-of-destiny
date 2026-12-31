import type { MOVING } from "./looks";
import type { TStudio } from "./studio";

/** 다 그린 판을 화면에 늘어놓고, 칸마다 이름과 자리를 적어 둔다 */

export interface IBoard {
  studios: TStudio[];
  /** 동작 판에 세울 캐릭터 */
  who: "male" | "female";
  /** 동작 판에 세울 두 사람의 차림 */
  looks: typeof MOVING;
  /** 동작 판에서 동작마다 찍을 장수 */
  frames: number;
  /** 동작 판에서 이 줄만 그린다. 비우면 다 그린다 */
  rows?: string[];
  title: (text: string) => void;
  /** 새 줄 묶음을 시작한다 */
  section: (text: string) => void;
  /** 그림 한 벌의 이름. 지금 그림은 "지금"이고 시안은 draft.json의 label이다 */
  nameOf: (studio: TStudio) => string;
  /** 판에서 잰 값을 남긴다. 찍을 때 칸의 자리와 함께 JSON에 들어간다 */
  note: (name: string, value: unknown) => void;
  /** caption은 칸 밑에 적는 글이다. 견준 그림에서는 앞에 줄 묶음의 이름이 붙는다. id는 판 안에서 겹치지 않아야 한다. 전과 후를 이 이름으로 짝짓는다 */
  add: (studio: TStudio, id: string, caption: string, canvas: HTMLCanvasElement) => void;
}

/** 판의 폭에서 여백을 뺀 폭(CSS px) */
export const BOARD_WIDTH = 1556;
export const GAP = 6;

/** 한 줄에 count칸을 채우는 칸의 폭(CSS px) */
export const cellWidth = (count: number) => Math.floor((BOARD_WIDTH - GAP * (count - 1)) / count);

const STYLE = `
  body { margin: 0; padding: 12px; background: #f4ece2; color: #3a2a22; font: 500 12px/1.35 -apple-system, "Apple SD Gothic Neo", sans-serif; }
  nav { display: flex; flex-wrap: wrap; gap: 10px; padding-bottom: 12px; font-size: 14px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  h2 { margin: 10px 0 4px; font-size: 14px; }
  .cells { display: flex; flex-wrap: wrap; gap: ${GAP}px; align-items: flex-end; }
  figure { margin: 0; }
  figure canvas { display: block; border-radius: 6px; }
  figure[data-draft] canvas { outline: 3px solid #d6408c; outline-offset: -3px; }
  figcaption { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
`;

/** 판이 아닌 화면도 같은 바탕과 글씨를 쓴다 */
export const styleGallery = () => document.head.append(Object.assign(document.createElement("style"), { textContent: STYLE }));

export const createBoard = (studios: TStudio[], { who, looks, frames, rows }: Pick<IBoard, "who" | "looks" | "frames" | "rows">) => {
  const put = (tag: string, text: string) => document.body.append(Object.assign(document.createElement(tag), { textContent: text }));
  let row: HTMLElement | undefined;
  let heading = "";
  const ids = new Set<string>();
  const labels = JSON.parse(document.getElementById("draft-labels")?.textContent ?? "{}") as Record<string, string>;
  const nameOf = ({ draft }: TStudio) => (draft ? (labels[draft] ?? draft) : "지금");
  const notes: Record<string, unknown> = {};
  Object.assign(window, { galleryNotes: notes });
  const board: IBoard = {
    nameOf,
    note(name, value) {
      notes[name] = value;
    },
    studios,
    who,
    looks,
    frames,
    rows,
    title: text => put("h1", text),
    section(text) {
      put("h2", text);
      heading = text;
      row = Object.assign(document.createElement("div"), { className: "cells" });
      document.body.append(row);
    },
    add(studio, id, caption, canvas) {
      const { draft } = studio;
      const name = draft ? `${id}@${draft}` : id;
      if (ids.has(name)) throw new Error(`칸 이름이 겹쳐요: ${name}`);
      ids.add(name);
      const figure = document.createElement("figure");
      const width = canvas.width / devicePixelRatio;
      Object.assign(canvas.style, { width: `${width}px`, height: `${canvas.height / devicePixelRatio}px` });
      const text = draft ? (caption ? `${caption} (${nameOf(studio)})` : nameOf(studio)) : caption || nameOf(studio);
      Object.assign(figure.dataset, { id: name, caption: `${heading} / ${text}`, ...(draft ? { draft } : {}) });
      const label = Object.assign(document.createElement("figcaption"), { textContent: text });
      label.style.width = `${width}px`;
      figure.append(canvas, label);
      row!.append(figure);
    },
  };
  return board;
};

/** 찍은 PNG에서 칸마다 그림이 놓인 자리(화소) */
export const cellsOnPage = () =>
  [...document.querySelectorAll<HTMLElement>("figure[data-id]")].map(figure => {
    const canvas = figure.querySelector("canvas")!;
    const { left, top } = canvas.getBoundingClientRect();
    return { id: figure.dataset.id, caption: figure.dataset.caption, left: Math.round((left + scrollX) * devicePixelRatio), top: Math.round((top + scrollY) * devicePixelRatio), width: canvas.width, height: canvas.height };
  });
