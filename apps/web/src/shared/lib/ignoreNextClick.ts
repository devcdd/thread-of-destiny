/** 버튼 위에서 시작해 끌고 놓으면 브라우저가 그 버튼을 누른 것으로 보내는 클릭을 버린다 */
export const ignoreNextClick = () => {
  const ignore = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  window.addEventListener("click", ignore, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", ignore, true), 50);
};
