import { useSyncExternalStore } from "react";

// 키보드 말고도 주소창이나 탭 막대 때문에 보이는 높이가 조금 줄 수 있어서, 이보다 크게 가려야 키보드로 본다.
const KEYBOARD_MIN_INSET = 120;

// 핀치로 확대했을 때도 보이는 영역이 줄어드는데, 그건 키보드가 아니라서 0으로 둔다.
const keyboardInset = () => {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale > 1.01) return 0;
  return Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
};

const subscribeViewport = (onChange: () => void) => {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", onChange);
  viewport?.addEventListener("scroll", onChange);
  return () => {
    viewport?.removeEventListener("resize", onChange);
    viewport?.removeEventListener("scroll", onChange);
  };
};

/**
 * 화면 키보드가 가린 높이를 html의 --kb에 넣는다. iOS Safari는 키보드가 올라와도 레이아웃 높이가 그대로라
 * 화면 아래에 붙인 입력 막대와 토스트, 팝업 최대 높이가 이 값을 더하거나 빼서 키보드 위에 머문다
 */
export const watchKeyboardInset = () => {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const root = document.documentElement.style;
  const update = () => {
    root.setProperty("--kb", `${Math.round(keyboardInset())}px`);
    // 전체 화면 팝업이 화면을 잠근 동안에는 문서가 스크롤되지 않는데, iOS가 키보드를 올리며 입력칸을 보이려고 화면을 위로 밀어 둔다.
    // 팝업은 --kb만큼 줄어서 키보드 위에 맞춰지므로 밀린 만큼 머리줄이 잘려서 되돌린다.
    if (viewport.offsetTop > 0 && viewport.scale <= 1.01 && document.body.style.position === "fixed") window.scrollTo(0, 0);
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
};

/** 화면 키보드가 올라와 있는지. PC처럼 화면 키보드가 없으면 늘 false다 */
export const useKeyboardOpen = () => useSyncExternalStore(subscribeViewport, () => keyboardInset() > KEYBOARD_MIN_INSET, () => false);

const EDITABLE = "input, textarea, select, label, [contenteditable]";

const isTextField = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLElement && element.isContentEditable) ||
  (element instanceof HTMLInputElement && !["checkbox", "radio", "file", "color", "range", "button", "submit"].includes(element.type));

const blurTextField = () => {
  const active = document.activeElement;
  if (isTextField(active)) active.blur();
};

/**
 * 터치 기기에서 키보드를 내리는 길을 만든다. iOS 앱은 키보드 위의 완료 막대를 없애서(ShellWebView.hideInputAccessoryBar)
 * 입력칸 바깥을 누르거나, 폼을 보내거나, 폼 없는 한 줄 입력칸에서 엔터를 치면 키보드를 내린다.
 * 대화처럼 이어서 쓰는 칸은 enterKeyHint="send"를 달아서 보낸 뒤에도 키보드를 남긴다
 */
export const watchKeyboardDismiss = () => {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  const keepsKeyboard = (element: Element | null) => element instanceof HTMLElement && element.enterKeyHint === "send";
  document.addEventListener(
    "pointerdown",
    event => {
      // 버튼은 서식 막대처럼 입력 중에 누르는 것이 있어서 포커스를 그대로 둔다.
      if (event.target instanceof Element && event.target.closest(`${EDITABLE}, button, [role=button]`)) return;
      blurTextField();
    },
    true,
  );
  document.addEventListener("submit", () => {
    if (!keepsKeyboard(document.activeElement)) blurTextField();
  });
  document.addEventListener("keydown", event => {
    const target = event.target;
    if (event.key !== "Enter" || event.isComposing || !(target instanceof HTMLInputElement) || target.form || keepsKeyboard(target)) return;
    blurTextField();
  });
};
