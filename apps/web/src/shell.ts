// 웹뷰 앱 안에서는 앱의 자체 탭바를 쓰므로 웹의 하단 앱바를 숨긴다.
// 앱 껍데기는 User-Agent에 ThreadOfDestinyApp을 붙이거나 처음 열 때 ?shell=app을 붙인다.
const SHELL_KEY = "tod.shell";

const detect = () => {
  if (navigator.userAgent.includes("ThreadOfDestinyApp")) return true;
  const fromQuery = new URLSearchParams(location.search).get("shell");
  try {
    // 처음 연 주소에만 쿼리가 붙어서, 화면을 옮겨도 알 수 있게 탭이 살아 있는 동안 기억한다.
    if (fromQuery) sessionStorage.setItem(SHELL_KEY, fromQuery);
    return (fromQuery ?? sessionStorage.getItem(SHELL_KEY)) === "app";
  } catch {
    return fromQuery === "app";
  }
};

export const IS_NATIVE_SHELL = detect();

/** 마우스처럼 정밀한 포인터가 있는 기기. PC에서만 Enter로 댓글을 보내는 데 쓴다 */
export const IS_FINE_POINTER = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

// iOS 앱이 WKScriptMessageHandlerWithReply로 등록한 핸들러. postMessage가 앱의 답을 Promise로 돌려준다.
interface INativeHandler {
  postMessage(message: unknown): Promise<unknown>;
}

const nativeHandler = () =>
  (window as { webkit?: { messageHandlers?: { tod?: INativeHandler } } }).webkit?.messageHandlers?.tod;

export const HAS_NATIVE_BRIDGE = nativeHandler() !== undefined;

/** 앱에 일을 맡기고 답을 기다린다. 앱이 실패를 돌려주면 그 메시지로 reject된다 */
export const callNative = <T>(message: { type: string; [key: string]: unknown }) => {
  const handler = nativeHandler();
  if (!handler) return Promise.reject(new Error("앱 안이 아닙니다"));
  return handler.postMessage(message) as Promise<T>;
};

type TNativeListener = (payload: Record<string, unknown>) => void;

const listeners = new Map<string, Set<TNativeListener>>();

// 앱(WebShell.emit)이 window.todNative.emit(type, payload)로 부른다.
if (HAS_NATIVE_BRIDGE) {
  (window as { todNative?: unknown }).todNative = {
    emit: (type: string, payload?: Record<string, unknown>) => listeners.get(type)?.forEach(listener => listener(payload ?? {})),
  };
}

/** 앱에서 생긴 일을 듣는다. 돌려준 함수를 부르면 그만 듣는다 */
export const onNative = (type: string, listener: TNativeListener) => {
  const set = listeners.get(type) ?? new Set();
  set.add(listener);
  listeners.set(type, set);
  return () => {
    set.delete(listener);
  };
};

/** 답이 필요 없는 알림. 앱 밖이면 아무것도 하지 않는다 */
export const notifyNative = (message: { type: string; [key: string]: unknown }) => {
  void nativeHandler()?.postMessage(message).catch(() => undefined);
};
