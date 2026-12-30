type TDraw = (ctx: CanvasRenderingContext2D) => void;

/** 구운 그림을 찍는 drawImage 말고 canvas에 자국을 남기는 것 */
const STROKES = ["fill", "stroke", "fillRect", "strokeRect", "clearRect", "fillText", "strokeText", "putImageData"] as const;

/**
 * 구운 그림만 찍어서 그리는지 헛그려 본다. 그런 물건은 모양이 구운 그림에 다 있어서, 따로 그려 보지 않고도 GPU가 그 모양대로 캐릭터를 가릴 수 있다.
 * 선이나 면을 바로 그리는 물건과 아직 굽지 못해 선으로 그리는 물건은 아니라고 답한다
 */
export const createDrawProbe = (canvas = document.createElement("canvas")) => {
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d")!;
  let isTouched = false;
  const touch = () => {
    isTouched = true;
  };
  for (const name of STROKES) ctx[name] = touch;
  ctx.drawImage = () => {};
  return (draw: TDraw) => {
    isTouched = false;
    ctx.save();
    ctx.globalAlpha = 1;
    draw(ctx);
    ctx.restore();
    return !isTouched;
  };
};
