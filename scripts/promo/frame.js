// 시뮬레이터 화면에 DeviceHub와 같은 기기 틀을 씌운다. poster.html과 header.html이 같이 쓴다.

const place = (parent, className, box, tag = "div") => {
  const el = document.createElement(tag);
  el.className = className;
  Object.assign(el.style, { position: "absolute", display: "block", left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  parent.append(el);
  return el;
};

// DeviceHub처럼 모서리 조각은 크기 그대로 두고, 변 조각만 화면 길이에 맞춰 늘인다.
const drawPieces = (device, pieces, width, height, k) => {
  const { topLeft: tl, top, topRight: tr, right, bottomRight: br, bottom, bottomLeft: bl, left } = pieces;
  const image = (url, box) => (place(device, "", box, "img").src = url);
  place(device, "", { left: tl.width * k / 2, top: tl.height * k / 2, width: width - (tl.width + tr.width) * k / 2, height: height - (tl.height + bl.height) * k / 2 }).style.background = "#000";
  image(tl.url, { left: 0, top: 0, width: tl.width * k, height: tl.height * k });
  image(tr.url, { left: width - tr.width * k, top: 0, width: tr.width * k, height: tr.height * k });
  image(bl.url, { left: 0, top: height - bl.height * k, width: bl.width * k, height: bl.height * k });
  image(br.url, { left: width - br.width * k, top: height - br.height * k, width: br.width * k, height: br.height * k });
  image(top.url, { left: tl.width * k, top: 0, width: width - (tl.width + tr.width) * k, height: top.height * k });
  image(bottom.url, { left: bl.width * k, top: height - bottom.height * k, width: width - (bl.width + br.width) * k, height: bottom.height * k });
  image(left.url, { left: 0, top: tl.height * k, width: left.width * k, height: height - (tl.height + bl.height) * k });
  image(right.url, { left: width - right.width * k, top: tr.height * k, width: right.width * k, height: height - (tr.height + br.height) * k });
};

// 한 장짜리 틀은 모서리(slice)를 두고 가운데만 늘인다. border-image는 다 그리기 전에 캡처될 수 있어서 캔버스에 그린다.
const drawComposite = async (device, image, slice, width, height, k, ratio) => {
  const source = new Image();
  source.src = image.url;
  await source.decode();
  const canvas = place(device, "", { left: 0, top: 0, width, height }, "canvas");
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  const s = slice * image.scale;
  const d = slice * k * ratio;
  const xs = [0, s, source.naturalWidth - s, source.naturalWidth];
  const ys = [0, s, source.naturalHeight - s, source.naturalHeight];
  const xd = [0, d, canvas.width - d, canvas.width];
  const yd = [0, d, canvas.height - d, canvas.height];
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      context.drawImage(source, xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j], xd[i], yd[j], xd[i + 1] - xd[i], yd[j + 1] - yd[j]);
    }
  }
};

/**
 * device 요소 안에 틀과 화면을 그리고 device 크기를 맞춘다. 위치는 부르는 쪽이 정한다.
 * screenWidth는 화면 폭(CSS px)이고, ratio는 CSS px 하나가 실제 몇 px로 찍히는지다(캔버스 해상도).
 * 다 그리면 { width, height }를 돌려준다.
 */
window.buildDevice = async (device, { shot, pointScale, frame, screenWidth, ratio }) => {
  const img = new Image();
  img.src = shot;
  await img.decode();
  const screenPt = { width: img.naturalWidth / pointScale, height: img.naturalHeight / pointScale };
  const k = screenWidth / screenPt.width;
  const inset = frame.composite ?? { left: frame.inset, top: frame.inset, right: frame.inset, bottom: frame.inset };
  const width = (screenPt.width + inset.left + inset.right) * k;
  const height = (screenPt.height + inset.top + inset.bottom) * k;
  device.style.width = `${width}px`;
  device.style.height = `${height}px`;
  if (frame.composite) await drawComposite(device, frame.image, frame.composite.slice, width, height, k, ratio);
  else drawPieces(device, frame.pieces, width, height, k);

  const screen = place(device, "", { left: inset.left * k, top: inset.top * k, width: screenPt.width * k, height: screenPt.height * k });
  screen.style.overflow = "hidden";
  Object.assign(img.style, { display: "block", width: "100%", height: "100%" });
  screen.append(img);
  if (frame.island) {
    // 아일랜드는 스크린숏에 찍히지 않아서 화면 폭 기준 비율로 그린다.
    const island = place(screen, "", { left: (screenWidth - frame.island.width * screenWidth) / 2, top: frame.island.top * screenWidth, width: frame.island.width * screenWidth, height: frame.island.height * screenWidth });
    Object.assign(island.style, { borderRadius: "999px", background: "#000" });
  }
  await Promise.all([...device.querySelectorAll("img")].map(el => el.decode().catch(() => undefined)));
  return { width, height };
};
