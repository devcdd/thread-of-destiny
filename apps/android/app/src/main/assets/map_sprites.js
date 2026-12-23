// iOS 앱의 MapSprites.swift에 든 script와 같은 코드다. 한쪽을 고치면 다른 쪽도 고친다.
const settle = async element => {
  const loads = [];
  for (const node of element.querySelectorAll("*")) {
    const text = [...node.childNodes].filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join("").trim();
    if (text) loads.push(document.fonts.load(getComputedStyle(node).font, text).catch(() => {}));
  }
  const images = [...element.querySelectorAll("img")];
  for (const image of images) loads.push(image.decode().catch(() => {}));
  // 사진 주소가 답하지 않아도 다른 마커까지 기다리게 하지 않는다.
  await Promise.race([Promise.all(loads).then(() => document.fonts.ready), new Promise(resolve => setTimeout(resolve, 5000))]);
  // 받지 못한 사진은 깨진 그림 표시가 찍히지 않게 숨기고, 앱이 조금 뒤에 다시 뜬다.
  const missing = images.filter(image => !image.complete || !image.naturalWidth);
  for (const image of missing) image.style.visibility = "hidden";
  return missing.length === 0;
};
const timingOf = animation => {
  const timing = animation.effect.getTiming();
  const computed = animation.effect.getComputedTiming();
  return {
    loop: computed.duration * (String(timing.direction).includes("alternate") ? 2 : 1),
    delay: Number(timing.delay) || 0,
    isEndless: computed.iterations === Infinity,
    end: computed.endTime,
  };
};
// 한 바퀴(period) 안에서 time만큼 지난 모습으로 멈춘다. 늦게 시작하는 조각(animation-delay)도 웹에서 한참 돌던 때처럼 맞춘다.
const seek = (cell, time, period) => cell.getAnimations({ subtree: true }).forEach(animation => {
  animation.pause();
  const { loop, delay, isEndless, end } = timingOf(animation);
  if (!isEndless || !(loop > 0 && Number.isFinite(loop)) || !period) {
    animation.currentTime = isEndless ? 0 : end;
    return;
  }
  const rate = (Math.max(1, Math.round(period / loop)) * loop) / period;
  const active = (((time * rate - delay) % loop) + loop) % loop;
  animation.currentTime = delay + active + (delay < 0 ? Math.ceil(-delay / loop) * loop : 0);
});
// 100ms씩 늘려 가며 조각마다 정수 바퀴를 돌 때 빠르기가 7%보다 덜 바뀌는 가장 짧은 길이를 고르고, 없으면 가장 덜 바뀌는 길이를 쓴다.
const periodOf = (loops, longest) => {
  let best = { period: 0, error: Infinity };
  for (let period = 100; loops.length && period <= longest; period += 100) {
    const error = Math.max(...loops.map(loop => Math.abs((Math.max(1, Math.round(period / loop)) * loop) / period - 1)));
    if (error <= 0.07) return period;
    if (error < best.error) best = { period, error };
  }
  return best.period;
};
const measure = cell => {
  const base = cell.getBoundingClientRect();
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const node of cell.querySelectorAll("*")) {
    if (node.hasAttribute("data-sprite-skip")) continue;
    const box = node.getBoundingClientRect();
    if (!box.width && !box.height) continue;
    left = Math.min(left, box.left - base.left);
    top = Math.min(top, box.top - base.top);
    right = Math.max(right, box.right - base.left);
    bottom = Math.max(bottom, box.bottom - base.top);
  }
  return left === Infinity ? { left: 0, top: 0, right: 1, bottom: 1 } : { left, top, right, bottom };
};
window.renderSprite = async (html, rates, maxFrames, longest, padding, limit) => {
  // 스타일시트를 받지 못한 문서로 뜨면 웹과 딴판인 그림이 남는다.
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => !link.sheet)) return { unstyled: true };
  const root = document.getElementById("sprite-root");
  root.replaceChildren();
  const make = (x, y) => {
    const cell = document.createElement("div");
    cell.style.left = `${x}px`;
    cell.style.top = `${y}px`;
    cell.innerHTML = html;
    root.append(cell);
    return cell;
  };
  const probe = make(limit / 2, limit / 2);
  const hasImages = await settle(probe);
  const loops = probe.getAnimations({ subtree: true }).map(timingOf).filter(timing => timing.isEndless && timing.loop > 0 && Number.isFinite(timing.loop)).map(timing => timing.loop);
  const period = periodOf(loops, longest * 1000);
  const rate = rates.find(candidate => Math.round((period / 1000) * candidate) <= maxFrames) ?? rates[rates.length - 1];
  let count = period ? Math.max(1, Math.round((period / 1000) * rate)) : 1;
  let box = null;
  for (let index = 0; index < count; index++) {
    seek(probe, (period * index) / count, period);
    const next = measure(probe);
    box = box ? { left: Math.min(box.left, next.left), top: Math.min(box.top, next.top), right: Math.max(box.right, next.right), bottom: Math.max(box.bottom, next.bottom) } : next;
  }
  probe.remove();
  const left = Math.floor(box.left - padding), top = Math.floor(box.top - padding);
  const cellWidth = Math.ceil(box.right + padding) - left, cellHeight = Math.ceil(box.bottom + padding) - top;
  const columns = Math.max(1, Math.floor(limit / cellWidth));
  count = Math.min(count, columns * Math.max(1, Math.floor(limit / cellHeight)));
  const cells = [];
  for (let index = 0; index < count; index++) {
    const cell = make((index % columns) * cellWidth - left, Math.floor(index / columns) * cellHeight - top);
    seek(cell, (period * index) / count, period);
    cells.push(cell);
  }
  const loaded = await Promise.all(cells.map(settle));
  return {
    count, columns, cellWidth, cellHeight, anchorX: -left / cellWidth, anchorY: -top / cellHeight,
    interval: period ? period / count / 1000 : 0, isMissingImage: !hasImages || loaded.includes(false),
  };
};
