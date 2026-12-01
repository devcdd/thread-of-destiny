/**
 * 화면 키보드가 가린 높이를 html의 --kb에 넣는다. iOS Safari는 키보드가 올라와도 레이아웃 높이가 그대로라
 * 화면 아래에 붙인 입력 막대와 토스트, 팝업 최대 높이가 이 값을 더하거나 빼서 키보드 위에 머문다
 */
export const watchKeyboardInset = () => {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement.style;
  const update = () => {
    // 핀치로 확대했을 때도 보이는 영역이 줄어드는데, 그건 키보드가 아니라서 0으로 둔다.
    const inset = viewport.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    root.setProperty("--kb", `${Math.round(inset)}px`);
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
};
