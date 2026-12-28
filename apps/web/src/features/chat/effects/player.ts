import { blurTextField } from "@/shared/lib/keyboard";
import type { TChatEffect } from "./chatEffects";
import type { IStage } from "./scenes";
import { lerp, smooth, times } from "./scenes/scene";

// 배율이 3인 휴대폰에서 다 그리면 픽셀이 두 배로 늘지만 흐린 빛이라 차이가 보이지 않는다.
const MAX_RATIO = 2;
const MIN_RATIO = 0.75;
/** 태블릿과 PC에서 한 장에 그리는 픽셀 수의 상한 */
const MAX_PIXELS = 2_400_000;
/** 한 장을 이 안에 그리면 60Hz 화면에서 끊기지 않는다 */
const FRAME_BUDGET_MS = 12;
/** 이보다 벌어진 프레임 간격을 쌓아 두고, 쌓인 것이 LATE_MS를 넘으면 느린 기기인지 재 본다 */
const SMOOTH_GAP_MS = 19;
const LATE_MS = 120;
/** 다른 일과 겹쳐 잘못 잰 한 번으로 화면이 뭉개지지 않게, 해상도는 한 번에 이만큼까지만 낮춘다 */
const RATIO_STEP = 0.7;

const COVER_SECONDS = 0.9;
const UNCOVER_SECONDS = 1.1;
const LEAVE_MS = 350;
const STILL_MS = 1800;
/** 이 안에 다시 누르면 두 번 누른 것으로 본다 */
const DOUBLE_TAP_MS = 350;

/** 장면 코드는 채팅을 열 때 함께 받지 않고 따로 받는다 */
export const loadScenes = () => import("./scenes");

interface ICanvas {
  canvas: HTMLCanvasElement;
  /** 그릴 수 없는 기기거나 파일을 받지 못하면 거부된다 */
  ready: Promise<IStage>;
  dispose: () => void;
}

const makeCanvas = (effect: TChatEffect): ICanvas => {
  const canvas = document.createElement("canvas");
  canvas.className = "size-full";
  const ready = loadScenes().then(({ createStage }) => createStage(canvas, effect));
  const dispose = () => {
    canvas.remove();
    ready.then(({ gpu }) => gpu.dispose()).catch(() => undefined);
  };
  return { canvas, ready, dispose };
};

let prepared: (ICanvas & { effect: TChatEffect }) | undefined;

export const discardPrepared = () => {
  prepared?.dispose();
  prepared = undefined;
};

/** 곧 띄울 효과의 셰이더와 그림을 미리 만들어 둔다. 화면만 한 버퍼는 띄울 때 만들어서 메모리를 거의 쓰지 않는다 */
export const prepareEffect = (effect: TChatEffect) => {
  if (prepared?.effect === effect) return;
  discardPrepared();
  const made = { effect, ...makeCanvas(effect) };
  prepared = made;
  made.ready.catch(() => undefined);
  // 앱이 뒤로 가 있는 동안 GPU를 빼앗기면 쓸 수 없다. 버려 두면 띄울 때 새로 만든다.
  made.canvas.addEventListener("webglcontextlost", () => prepared === made && discardPrepared());
};

const takeCanvas = (effect: TChatEffect): ICanvas => {
  if (prepared?.effect !== effect) return makeCanvas(effect);
  const taken = prepared;
  prepared = undefined;
  return taken;
};

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
const keyboardHeight = () => parseInt(document.documentElement.style.getPropertyValue("--kb"), 10) || 0;

// 느린 기기에서 한 번 낮춘 해상도는 다음 효과에도 쓴다.
let ratioLimit = MAX_RATIO;

export interface IPlayback {
  /** 보던 효과를 바로 걷는다. 아직 채팅을 다 덮지 않았으면 그대로 둔다 */
  leave: () => void;
  /** 그리던 것을 버린다. onDone은 부르지 않는다 */
  stop: () => void;
}

/**
 * host 안에 효과를 한 번 띄운다. 나오는 동안 키보드가 가리지 않게 입력칸의 초점을 뺀다.
 * 덮고 있는 동안 빠르게 두 번 누르면 걷고, 한 번만 누르면 onSingleTap을 부른다. 다 끝났거나 그릴 수 없으면 onDone을 부른다
 */
export const playEffect = (host: HTMLElement, effect: TChatEffect, { onSingleTap, onDone }: { onSingleTap: () => void; onDone: () => void }): IPlayback => {
  const { canvas, ready, dispose } = takeCanvas(effect);
  const ending = new AbortController();
  const { signal } = ending;
  let isCovering = false;
  let isLeaving = false;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;

  // 덮고 있는 동안에는 보이지 않는 채팅의 버튼이 눌리지 않게 대신 받는다.
  const cover = (next: boolean) => {
    if (isCovering === next) return;
    isCovering = next;
    host.style.pointerEvents = next ? "auto" : "";
  };
  const stop = () => {
    if (signal.aborted) return;
    ending.abort();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    clearTimeout(tapTimer);
    cover(false);
    dispose();
  };
  const finish = () => {
    if (signal.aborted) return;
    stop();
    onDone();
  };
  const fade = (opacity: number, ms: number) => {
    canvas.style.transition = `opacity ${ms}ms ease-out`;
    canvas.style.opacity = String(opacity);
  };
  const leave = () => {
    if (!isCovering) return;
    isLeaving = true;
    isKeyboardBlocked = false;
    cover(false);
    fade(0, LEAVE_MS);
    clearTimeout(timer);
    timer = setTimeout(finish, LEAVE_MS);
  };
  const tap = () => {
    if (tapTimer !== undefined) {
      clearTimeout(tapTimer);
      tapTimer = undefined;
      leave();
      return;
    }
    tapTimer = setTimeout(() => {
      tapTimer = undefined;
      if (isCovering) onSingleTap();
    }, DOUBLE_TAP_MS);
  };
  // 걷히기 시작한 뒤에 누른 입력칸은 그대로 쓰게 둔다.
  let isKeyboardBlocked = false;
  const blockKeyboard = () => {
    isKeyboardBlocked = true;
    blurTextField();
  };

  const fit = ({ scene }: IStage, keyboard: number) => {
    const { clientWidth: width, clientHeight: height } = host;
    const ratio = Math.min(window.devicePixelRatio || 1, ratioLimit, Math.sqrt(MAX_PIXELS / (width * height)));
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    scene.resize({ width, height, visible: Math.max(height - keyboard, height * 0.4), ratio });
    return ratio;
  };

  /** 구름과 연기는 앞 장면이 쌓여서 만들어진다. 보이지 않게 이어 그려서 보여 줄 순간까지 간다 */
  const showStill = async (stage: IStage) => {
    blockKeyboard();
    canvas.style.opacity = "0";
    fit(stage, keyboardHeight());
    for (const back of times(16, index => (15 - index) * 2)) {
      stage.scene.render(stage.scene.stillAt - (back + 1) / 20, 1);
      stage.scene.render(stage.scene.stillAt - back / 20, 1);
      await nextFrame();
      if (signal.aborted) return;
    }
    cover(true);
    fade(1, LEAVE_MS);
    timer = setTimeout(leave, STILL_MS);
  };

  const run = (stage: IStage) => {
    const { gpu, scene } = stage;
    let keyboard = keyboardHeight();
    let startedAt: number | undefined;
    let last = 0;
    let late = 0;

    const costOf = (draw: () => void) => {
      gpu.finish();
      const from = performance.now();
      draw();
      gpu.finish();
      return performance.now() - from;
    };
    const tick = (now: number) => {
      startedAt ??= now;
      const time = (now - startedAt) / 1000;
      if (time >= scene.duration) {
        finish();
        return;
      }
      frame = requestAnimationFrame(tick);
      const gap = time - last;
      last = time;
      keyboard = lerp(keyboardHeight(), keyboard, Math.exp(-gap * 9));
      const ratio = fit(stage, keyboard);
      const draw = () => scene.render(time, smooth(0, COVER_SECONDS, time) * (1 - smooth(scene.duration - UNCOVER_SECONDS, scene.duration, time)));
      late = Math.max(0, late + gap * 1000 - SMOOTH_GAP_MS);
      if (late > LATE_MS) {
        late = 0;
        // 저전력 모드에서는 빨리 그려도 브라우저가 간격을 벌린다. 한 장을 직접 재서 정말 느릴 때만 해상도를 낮춘다.
        const cost = costOf(draw);
        if (cost > FRAME_BUDGET_MS) ratioLimit = Math.max(MIN_RATIO, ratio * Math.max(RATIO_STEP, Math.sqrt(FRAME_BUDGET_MS / cost)));
      } else draw();
      if (isLeaving) return;
      const isUncovering = time >= scene.duration - UNCOVER_SECONDS * 0.6;
      if (isUncovering) isKeyboardBlocked = false;
      cover(time > COVER_SECONDS * 0.7 && !isUncovering);
    };

    blockKeyboard();
    fit(stage, keyboard);
    // 첫 그리기에서는 GPU가 셰이더를 마저 다듬느라 멈칫한다. 투명하게 한 장 그려 두고 시작한다.
    scene.render(0, 0);
    gpu.finish();
    frame = requestAnimationFrame(tick);
  };

  host.addEventListener("click", tap, { signal });
  document.addEventListener("focusin", () => isKeyboardBlocked && blurTextField(), { signal });
  canvas.addEventListener("webglcontextlost", finish, { signal });
  host.append(canvas);
  ready
    .then(stage => {
      if (signal.aborted) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return showStill(stage);
      run(stage);
    })
    .catch(finish);
  return { leave, stop };
};
