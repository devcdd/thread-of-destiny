import { useSyncExternalStore } from "react";

// 키보드 말고도 주소창이나 탭 막대 때문에 보이는 높이가 조금 줄 수 있어서, 이보다 크게 가려야 키보드로 본다.
const KEYBOARD_MIN_INSET = 120;

/** 팝업이 화면을 잠갔는지. useScrollLock이 body를 fixed로 붙잡아 둔다 */
const isPageLocked = () => document.body.style.position === "fixed";

// 잠긴 동안의 화면 높이. 화면을 돌리면 폭이 바뀌어서 다시 잰다.
let lockedHeight = 0;
let lockedWidth = 0;

/** useScrollLock이 화면을 잠그기 직전에 부른다. 잠기지 않은 화면은 키보드가 올라와도 innerHeight가 줄지 않아서 이때 잰 값이 화면 높이다 */
export const rememberViewportHeight = () => {
  lockedHeight = window.innerHeight;
  lockedWidth = window.innerWidth;
};

// 핀치로 확대했을 때도 보이는 영역이 줄어드는데, 그건 키보드가 아니라서 0으로 둔다.
const keyboardInset = () => {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale > 1.01) return 0;
  if (!isPageLocked()) return Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
  // 잠긴 화면은 iOS가 키보드를 피하려고 밀어 올린 만큼 innerHeight가 줄어 보이고, 되돌린 뒤에도 한두 박자 늦게 돌아온다.
  // scrollY는 잠근 직후 잠그기 전 스크롤 값을 잠깐 들고 있어서 쓰지 않는다.
  if (window.innerWidth !== lockedWidth) rememberViewportHeight();
  lockedHeight = Math.max(lockedHeight, window.innerHeight);
  return Math.max(0, lockedHeight - viewport.height);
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
  let isTouching = false;
  // 팝업은 --kb만큼 줄어서 키보드 위에 맞춰지는데, iOS는 키보드를 올리면서 입력칸을 보이려고 잠긴 화면도 위로 밀어 둔다.
  // 그대로 두면 밀린 만큼 팝업 머리가 잘려서 되돌린다. 손가락이 닿아 있을 때 되돌리면 끄는 손과 싸워서 화면이 떨린다.
  const settle = () => {
    if (!isTouching && isPageLocked() && viewport.scale <= 1.01 && (window.scrollY !== 0 || viewport.offsetTop !== 0)) window.scrollTo(0, 0);
  };
  const update = () => {
    root.setProperty("--kb", `${Math.round(keyboardInset())}px`);
    settle();
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  window.addEventListener("touchstart", () => (isTouching = true), { passive: true });
  const release = (event: TouchEvent) => {
    if (event.touches.length > 0) return;
    isTouching = false;
    settle();
  };
  window.addEventListener("touchend", release, { passive: true });
  window.addEventListener("touchcancel", release, { passive: true });
};

/** 화면 키보드가 올라와 있는지. PC처럼 화면 키보드가 없으면 늘 false다 */
export const useKeyboardOpen = () => useSyncExternalStore(subscribeViewport, () => keyboardInset() > KEYBOARD_MIN_INSET, () => false);

// data-keeps-keyboard는 글쓰기 본문의 여백처럼 눌러도 키보드를 내리지 않을 자리에 단다.
const EDITABLE = "input, textarea, select, label, [contenteditable], [data-keeps-keyboard]";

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
