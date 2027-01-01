import type { IWorld } from "@/features/pet/actor";
import { createHomeShell } from "@/features/pet/meet/homeShell";
import { houseLookOf } from "@/features/pet/meet/venueLayout";
import { BAKE_RATIO } from "@/features/pet/meet/venuePieces";
import { createMarks } from "@/features/pet/stageMarks";
import type { TSky } from "@/features/pet/stageRoom";
import { applyEdit, frameOf, movedTo, removalOf, settle, type IPlacedItem, type IRoom, type IRoomEdit, type IRoomItem, type IRoomPlan } from "./roomPlan";
import { createRoomPainter } from "./roomPainter";

/**
 * 도면(plan)의 방을 꾸미는 판. canvas에 방을 그리고 손가락과 마우스를 받는다.
 * 가구를 끌면 옮기고, 빈 곳을 끌면 방을 옆으로 밀고, 두 손가락으로 벌리면 키운다. 저장은 하지 않고 바꾼 것만 onEdit으로 알린다
 */

export interface IRoomBoardEvents {
  onSelect: (id: string | undefined) => void;
  onEdit: (edit: IRoomEdit) => void;
  onHaptic: (kind: "light" | "selection" | "soft") => void;
  /** 가구를 끄는 동안의 상태. isOut이면 손가락이 가구 칸 위에 있어서 놓으면 치워진다 */
  onDrag: (drag: { isNew: boolean; isOut: boolean } | undefined) => void;
  /** 방 전체가 보이게 줄여 둔 상태인지 */
  onZoom: (isWhole: boolean) => void;
}

interface IDrag {
  pointerId: number;
  item: IRoomItem;
  isNew: boolean;
  isOut: boolean;
  /** 손가락에서 가구를 놓는 점까지. 방의 좌표다 */
  dx: number;
  dy: number;
  clientX: number;
  clientY: number;
  /** 얹혀 있는 가구. 바뀌면 손에 알린다 */
  on?: string;
}

interface IPointer {
  x: number;
  y: number;
}

/** 이만큼 움직이기 전까지는 누른 것으로 본다 */
const SLOP = 5;
/** 끌고 있는 손가락이 화면 옆 끝에서 이만큼 안이면 방을 민다 */
const EDGE = 52;
const EDGE_SPEED = 520;
/** 방 둘레로 보이는 여백 */
const MARGIN = 26;
/** 칸에서 꺼낸 가구가 손가락에 가리지 않게 띄우는 거리. 화면의 px이다 */
const FINGER_LIFT = 40;
const MAX_ZOOM = 2;
/** 손대지 않는 동안 그리는 간격. 가구가 살랑이는 것만 남아서 연인 키우기의 방처럼 초당 서른 장쯤이면 된다 */
const IDLE_FRAME_MS = 31;
/** 손을 뗀 뒤에도 이만큼은 매 프레임 그려서, 밀거나 벌리던 방이 끊겨 보이지 않게 한다 */
const BRISK_MS = 400;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

export const createRoomBoard = (plan: IRoomPlan, canvas: HTMLCanvasElement, trayOf: () => HTMLElement | null, barOf: () => HTMLElement | null, events: IRoomBoardEvents, isStill: boolean) => {
  const ctx = canvas.getContext("2d")!;
  const painter = createRoomPainter(plan);
  const marks = createMarks();
  const world: IWorld = {
    left: plan.left,
    right: plan.right,
    back: plan.foot,
    front: plan.edge,
    top: plan.ceiling,
    scaleAt: () => 1,
    emit: marks.emit,
    say: () => {},
    haptic: () => {},
    hasMusic: false,
    random: Math.random,
  };

  let room: IRoom | undefined;
  let sky: TSky | null | undefined;
  let shell: ReturnType<typeof createHomeShell> | undefined;
  let shellKey = "";
  const css = { width: 0, height: 0 };
  let zoom = 1;
  let baked = 0;
  let bakeTimer: ReturnType<typeof setTimeout> | undefined;
  let middle = { x: plan.middle ?? (plan.left + plan.right) / 2, y: (plan.ceiling + plan.edge) / 2 };
  let selectedId: string | undefined;
  let drag: IDrag | undefined;
  /** 방을 밀거나 가구를 누른 손가락 */
  const pointers = new Map<number, IPointer>();
  let press: { pointerId: number; x: number; y: number; id?: string; isMoved: boolean } | undefined;
  let frameId = 0;
  let lastAt = 0;
  let briskUntil = 0;
  let isPaused = false;

  const ratioOf = () => Math.min(window.devicePixelRatio || 1, 3);
  const wholeZoom = () => Math.min(css.width / (plan.right - plan.left + MARGIN * 2), css.height / (plan.edge - plan.ceiling + MARGIN * 2));
  /** 가구를 집기 좋은 크기. 방의 천장부터 바닥까지가 화면에 꽉 찬다 */
  const nearZoom = () => Math.max(wholeZoom(), clamp(css.height / (plan.edge - plan.ceiling + MARGIN), 0.62, 1.3));

  const viewOf = () => {
    const width = css.width / zoom;
    const height = css.height / zoom;
    return { left: middle.x - width / 2, right: middle.x + width / 2, top: middle.y - height / 2, bottom: middle.y + height / 2 };
  };

  const fitMiddle = () => {
    const fit = (v: number, size: number, min: number, max: number) => (size >= max - min ? (min + max) / 2 : clamp(v, min + size / 2, max - size / 2));
    middle = {
      x: fit(middle.x, css.width / zoom, plan.left - MARGIN, plan.right + MARGIN),
      y: fit(middle.y, css.height / zoom, plan.ceiling - MARGIN, plan.edge + MARGIN),
    };
  };

  const isWhole = () => zoom < (wholeZoom() + nearZoom()) / 2 || nearZoom() - wholeZoom() < 0.02;

  const bakeNow = () => {
    const next = Math.min(ratioOf() * zoom, BAKE_RATIO);
    if (next === baked) return;
    baked = next;
    painter.resize(baked);
    shell?.resize(baked);
  };

  /** 벌리는 동안에는 굽던 그림을 늘려 쓰고, 멈추면 배율에 맞춰 다시 굽는다 */
  const zoomTo = (next: number, at: IPointer = { x: css.width / 2, y: css.height / 2 }) => {
    const view = viewOf();
    const fixed = { x: view.left + at.x / zoom, y: view.top + at.y / zoom };
    const wasWhole = isWhole();
    zoom = clamp(next, wholeZoom(), Math.max(MAX_ZOOM, nearZoom()));
    middle = { x: fixed.x - (at.x - css.width / 2) / zoom, y: fixed.y - (at.y - css.height / 2) / zoom };
    fitMiddle();
    if (isWhole() !== wasWhole) events.onZoom(isWhole());
    clearTimeout(bakeTimer);
    bakeTimer = setTimeout(() => {
      bakeNow();
      wake();
    }, 140);
    wake();
  };

  const toRoom = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const view = viewOf();
    return { x: view.left + (clientX - rect.left) / zoom, y: view.top + (clientY - rect.top) / zoom };
  };

  const isOverTray = (clientX: number, clientY: number) => {
    const rect = trayOf()?.getBoundingClientRect();
    return !!rect && clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
  };

  const itemsWith = ({ item, isNew }: IDrag) => (isNew && !room!.items.some(each => each.id === item.id) ? [...room!.items, item] : room!.items);
  const placeOfDrag = (now: IDrag) => {
    const at = toRoom(now.clientX, now.clientY);
    return movedTo(plan, itemsWith(now), now.item.id, at.x + now.dx, at.y + now.dy);
  };

  /** 끌고 있는 가구를 손가락 자리에 놓아 본 방을 보여 준다 */
  const show = (isAnimated: boolean) => {
    if (!room) return;
    if (!drag || (drag.isNew && drag.isOut)) return painter.set(room, sky, isAnimated);
    const put = placeOfDrag(drag);
    painter.set(applyEdit(room, { put }), sky, false);
    painter.hold(drag.item.id, drag.isOut);
    const on = painter.placed.find(each => each.id === drag!.item.id)?.on;
    if (on !== drag.on && on !== undefined) events.onHaptic("selection");
    drag.on = on;
  };

  const select = (id: string | undefined) => {
    if (id === selectedId) return;
    selectedId = id;
    events.onSelect(id);
    wake();
  };

  const startDrag = (next: IDrag) => {
    drag = next;
    events.onHaptic("light");
    events.onDrag({ isNew: next.isNew, isOut: next.isOut });
    show(false);
    wake();
  };

  const moveDrag = (clientX: number, clientY: number) => {
    if (!drag) return;
    drag.clientX = clientX;
    drag.clientY = clientY;
    const isOut = isOverTray(clientX, clientY);
    if (isOut !== drag.isOut) {
      drag.isOut = isOut;
      if (!drag.isNew) events.onHaptic("selection");
      events.onDrag({ isNew: drag.isNew, isOut });
    }
    show(false);
    wake();
  };

  const endDrag = (isDropped: boolean) => {
    const done = drag;
    if (!done || !room) return;
    const put = placeOfDrag(done);
    drag = undefined;
    painter.hold(undefined);
    events.onDrag(undefined);
    const before = room.items.find(each => each.id === done.item.id);
    const [moved] = put;
    if (!isDropped || !moved || (done.isNew && done.isOut)) return show(false);
    if (done.isOut) {
      select(undefined);
      events.onEdit(removalOf(plan, room.items, done.item.id));
      return;
    }
    // 저장을 기다리는 동안에도 놓은 자리에 있게, 부르는 쪽이 바뀐 방을 곧바로 다시 넘긴다.
    if (!before || before.x !== moved.x || before.y !== moved.y) events.onEdit({ put });
    else show(false);
    events.onHaptic("soft");
    select(done.item.id);
    wake();
  };

  const onDown = (event: PointerEvent) => {
    if (!room || (event.pointerType === "mouse" && event.button !== 0)) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (drag) return;
    if (pointers.size > 1) {
      press = undefined;
      return;
    }
    const at = toRoom(event.clientX, event.clientY);
    const reach = (event.pointerType === "mouse" ? 2 : 10) / zoom;
    // 겹쳐 있으면 골라 둔 것이 먼저다. 큰 가구 뒤에 놓인 것도 골라 두면 끌 수 있다.
    const chosen = painter.placed.find(each => each.id === selectedId);
    const frame = chosen && frameOf(chosen);
    const isOnChosen = frame && at.x > frame.left - reach && at.x < frame.right + reach && at.y > frame.top - reach && at.y < frame.bottom + reach;
    const found = isOnChosen ? undefined : painter.hit(at.x, at.y, reach);
    press = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, id: isOnChosen ? selectedId : found?.kind === "item" ? found.item.id : undefined, isMoved: false };
  };

  const onMove = (event: PointerEvent) => {
    if (drag?.pointerId === event.pointerId) return moveDrag(event.clientX, event.clientY);
    const last = pointers.get(event.pointerId);
    if (!last || drag) return;
    const now = { x: event.clientX, y: event.clientY };
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)![1];
      const rect = canvas.getBoundingClientRect();
      const from = { x: (last.x + other.x) / 2, y: (last.y + other.y) / 2 };
      const to = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      middle = { x: middle.x - (to.x - from.x) / zoom, y: middle.y - (to.y - from.y) / zoom };
      pointers.set(event.pointerId, now);
      zoomTo((zoom * Math.hypot(now.x - other.x, now.y - other.y)) / Math.max(20, Math.hypot(last.x - other.x, last.y - other.y)), { x: to.x - rect.left, y: to.y - rect.top });
      return;
    }
    if (press?.pointerId === event.pointerId && !press.isMoved) {
      if (Math.hypot(now.x - press.x, now.y - press.y) < SLOP) return;
      press.isMoved = true;
      const item = painter.placed.find(each => each.id === press!.id);
      if (item) {
        const at = toRoom(press.x, press.y);
        if (item.id !== selectedId) select(undefined);
        startDrag({ pointerId: event.pointerId, item, isNew: false, isOut: false, dx: item.x - at.x, dy: item.y - at.y, clientX: now.x, clientY: now.y, on: item.on });
        return;
      }
    }
    pointers.set(event.pointerId, now);
    middle = { x: middle.x - (now.x - last.x) / zoom, y: middle.y - (now.y - last.y) / zoom };
    fitMiddle();
    wake();
  };

  const onUp = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    if (drag?.pointerId === event.pointerId) {
      endDrag(event.type === "pointerup");
    } else if (press?.pointerId === event.pointerId && !press.isMoved && event.type === "pointerup") {
      if (press.id && press.id !== selectedId) {
        events.onHaptic("selection");
        painter.hold(press.id);
        painter.hold(undefined);
      }
      select(press.id);
    }
    if (press?.pointerId === event.pointerId) press = undefined;
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    if (event.ctrlKey || event.metaKey) return zoomTo(zoom * Math.exp(-event.deltaY * 0.01), { x: event.clientX - rect.left, y: event.clientY - rect.top });
    middle = { x: middle.x + (event.deltaX + (event.shiftKey || nearZoom() > zoom ? 0 : event.deltaY)) / zoom, y: middle.y };
    fitMiddle();
    wake();
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  /** 고른 가구의 버튼 줄을 가구 위에 붙인다. 매 프레임 바뀌는 자리라 React를 거치지 않는다 */
  const placeBar = (item: IPlacedItem | undefined) => {
    const bar = barOf();
    if (!bar) return;
    const isShown = !!item && !drag;
    bar.style.visibility = isShown ? "visible" : "hidden";
    if (!isShown) return;
    const view = viewOf();
    const box = frameOf(item);
    const half = bar.offsetWidth / 2 + 8;
    const x = clamp(((box.left + box.right) / 2 - view.left) * zoom, half, Math.max(half, css.width - half));
    const above = (box.top - view.top) * zoom - bar.offsetHeight - 12;
    const below = (box.bottom - view.top) * zoom + 12;
    // 위쪽 버튼 줄에 가리는 높이면 가구 아래에 붙인다.
    const y = above > 64 ? above : Math.min(below, css.height - bar.offsetHeight - 8);
    bar.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(64, y))}px) translateX(-50%)`;
  };

  const drawFrame = (item: IPlacedItem) => {
    const box = frameOf(item);
    const pad = 5 / zoom;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.left - pad, box.top - pad, box.right - box.left + pad * 2, box.bottom - box.top + pad * 2, 9 / zoom);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5 / zoom;
    ctx.stroke();
    ctx.setLineDash([8 / zoom, 6 / zoom]);
    ctx.strokeStyle = "#e8695a";
    ctx.lineWidth = 2.6 / zoom;
    ctx.stroke();
    ctx.restore();
  };

  const draw = () => {
    if (!room || !shell || css.width === 0) return;
    const view = viewOf();
    const k = ratioOf() * zoom;
    ctx.setTransform(k, 0, 0, k, -view.left * k, -view.top * k);
    painter.drawBack(ctx);
    shell.drawDoor(ctx);
    painter.drawFloor(ctx);
    painter.drawCeiling(ctx);
    shell.drawOutside(ctx, view);
    painter.drawLights(ctx, 0.12);
    marks.draw(ctx);
    const chosen = painter.placed.find(each => each.id === (drag?.item.id ?? selectedId));
    if (chosen && !drag?.isOut) drawFrame(chosen);
    placeBar(chosen);
  };

  const tick = (now: number) => {
    frameId = 0;
    const isBrisk = !!drag || pointers.size > 0 || marks.isBusy || now < briskUntil;
    if (!isBrisk && now - lastAt < IDLE_FRAME_MS) return loop();
    const dt = Math.min(0.05, (now - lastAt) / 1000);
    lastAt = now;
    if (drag && !drag.isOut) {
      const rect = canvas.getBoundingClientRect();
      const x = drag.clientX - rect.left;
      const push = x < EDGE ? (x - EDGE) / EDGE : x > css.width - EDGE ? (x - css.width + EDGE) / EDGE : 0;
      if (push !== 0) {
        const before = middle.x;
        middle = { x: middle.x + (clamp(push, -1, 1) * EDGE_SPEED * dt) / zoom, y: middle.y };
        fitMiddle();
        if (middle.x !== before) show(false);
      }
    }
    if (!isStill) painter.update(dt, world);
    shell?.update(isStill ? 0 : dt);
    marks.update(dt);
    draw();
    if (!isStill || drag || marks.isBusy) loop();
  };

  const loop = () => {
    if (frameId || isPaused) return;
    frameId = requestAnimationFrame(tick);
  };

  const wake = () => {
    briskUntil = performance.now() + BRISK_MS;
    if (frameId || isPaused) return;
    if (performance.now() - lastAt > 100) lastAt = performance.now();
    loop();
  };

  /** 화면 밖에 있으면 보이는 데까지 방을 민다 */
  const reveal = (id: string) => {
    const item = painter.placed.find(each => each.id === id);
    if (!item) return;
    const box = frameOf(item);
    const view = viewOf();
    const pad = 20 / zoom;
    const dx = box.left - pad < view.left ? box.left - pad - view.left : box.right + pad > view.right ? box.right + pad - view.right : 0;
    const dy = box.top - pad < view.top ? box.top - pad - view.top : box.bottom + pad > view.bottom ? box.bottom + pad - view.bottom : 0;
    if (!dx && !dy) return;
    middle = { x: middle.x + dx, y: middle.y + dy };
    fitMiddle();
    wake();
  };

  return {
    set(next: IRoom, nextSky: TSky | null | undefined) {
      const isFirst = !room;
      room = next;
      sky = nextSky;
      const key = JSON.stringify([next.look.curtain, sky?.kind, sky?.night, sky?.golden]);
      if (key !== shellKey) {
        shellKey = key;
        shell?.release();
        shell = createHomeShell({ span: [plan.left, plan.right], doorX: plan.door.x, floorEdge: plan.edge, roof: houseLookOf(next.look, false).roof, sky });
        if (baked) shell.resize(baked);
      }
      show(!isFirst && !isStill);
      if (selectedId && !drag && !next.items.some(each => each.id === selectedId)) select(undefined);
      wake();
    },
    resize(width: number, height: number) {
      if (width === 0 || height === 0 || (width === css.width && height === css.height)) return;
      const wasWhole = css.width > 0 && isWhole();
      const isFirst = css.width === 0;
      Object.assign(css, { width, height });
      canvas.width = Math.round(width * ratioOf());
      canvas.height = Math.round(height * ratioOf());
      zoom = isFirst || !wasWhole ? nearZoom() : wholeZoom();
      fitMiddle();
      bakeNow();
      events.onZoom(isWhole());
      draw();
      wake();
    },
    /** 방 전체 보기와 크게 보기를 오간다 */
    toggleWhole() {
      zoomTo(isWhole() ? nearZoom() : wholeZoom());
    },
    get middle() {
      return clamp(middle.x, plan.left + 60, plan.right - 60);
    },
    select(id: string | undefined) {
      select(id);
      if (id) reveal(id);
    },
    /** 가구 칸에서 꺼내 끌기 시작한다. 이어지는 움직임은 칸이 넘겨준다 */
    take(item: IRoomItem, event: { pointerId: number; pointerType: string; clientX: number; clientY: number }) {
      if (!room || drag) return;
      select(undefined);
      const [at] = settle(plan, [item]);
      const lift = event.pointerType === "mouse" ? 0 : FINGER_LIFT / zoom;
      startDrag({ pointerId: event.pointerId, item, isNew: true, isOut: true, dx: 0, dy: (at?.place === "wall" ? 0 : Math.min(at?.height ?? 0, 150) / 2) - lift, clientX: event.clientX, clientY: event.clientY });
    },
    drag: (event: { pointerId: number; clientX: number; clientY: number }) => {
      if (drag?.pointerId === event.pointerId) moveDrag(event.clientX, event.clientY);
    },
    drop(event: { pointerId: number }, isDropped: boolean) {
      if (drag?.pointerId === event.pointerId) endDrag(isDropped);
    },
    setPaused(next: boolean) {
      isPaused = next;
      if (!next) return wake();
      cancelAnimationFrame(frameId);
      frameId = 0;
      endDrag(false);
      pointers.clear();
      press = undefined;
    },
    destroy() {
      isPaused = true;
      cancelAnimationFrame(frameId);
      clearTimeout(bakeTimer);
      shell?.release();
      painter.release();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
    },
  };
};

export type TRoomBoard = ReturnType<typeof createRoomBoard>;
