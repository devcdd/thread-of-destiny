/** 다 쓴 canvas를 비운다. 크기를 0으로 줄여야 iOS가 canvas 메모리를 바로 돌려준다. 그냥 버리면 가비지 수거까지 쥐고 있다 */
export const emptyCanvas = (...canvases: (HTMLCanvasElement | undefined)[]) => {
  for (const canvas of canvases) if (canvas) canvas.width = canvas.height = 0;
};

/** 다 쓴 구운 그림을 비운다 */
export const discard = (...sheets: ({ image: HTMLCanvasElement } | undefined)[]) => emptyCanvas(...sheets.map(sheet => sheet?.image));
