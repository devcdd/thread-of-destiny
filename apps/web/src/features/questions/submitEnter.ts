import { type KeyboardEvent } from "react";
import { isEnterToHandle } from "@/shared/lib/keyboard";
import { IS_FINE_POINTER } from "@/shared/lib/shell";

/** PC는 Enter로 보내고 Shift+Enter로 줄을 바꾼다. 휴대폰 키보드의 Enter는 줄바꿈으로 둔다 */
export const isSubmitEnter = (event: KeyboardEvent) =>
  IS_FINE_POINTER && !event.shiftKey && isEnterToHandle({ key: event.key, isComposing: event.nativeEvent.isComposing, keyCode: event.keyCode });
