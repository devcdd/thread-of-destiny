import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { MARK_TYPES, type IRichText, type TMarkType } from "@/features/diary/richText";
import { readDom, writeDom } from "@/features/diary/richTextDom";
import { cx } from "@/shared/ui/ui";

// 브라우저에 서식을 맡기는 명령 이름. execCommand는 폐기 예정이지만 대신할 API가 없고 모든 브라우저가 지원한다.
const COMMANDS: Record<TMarkType, string> = { bold: "bold", italic: "italic", underline: "underline", strike: "strikeThrough" };

const SHORTCUTS: Record<string, TMarkType> = { b: "bold", i: "italic", u: "underline" };

export interface IRichTextInputHandle {
  /** 블록으로 잡은 글자의 서식을 켜거나 끈다. 블록이 없으면 다음에 치는 글자부터 바뀐다 */
  toggle: (type: TMarkType) => void;
  /** 커서를 글 끝에 두고 입력칸에 초점을 준다 */
  focusEnd: () => void;
  /** 커서가 scroller의 보이는 칸 밖에 있으면 보이는 데까지 스크롤한다. 입력칸에 초점이 없으면 아무것도 하지 않는다 */
  revealCaret: (scroller: HTMLElement) => void;
}

// 커서 줄이 칸 끝에 딱 붙지 않게 두는 여백
const CARET_MARGIN = 12;

const caretRect = (root: HTMLElement) => {
  const selection = document.getSelection();
  const anchor = selection?.anchorNode;
  if (!selection || !anchor || !root.contains(anchor) || document.activeElement !== root) return undefined;
  const rect = selection.rangeCount > 0 ? selection.getRangeAt(0).getClientRects()[0] : undefined;
  if (rect) return rect;
  // 빈 줄에 놓인 커서는 자리를 알려 주지 않아서 그 줄의 자리를 쓴다.
  const line = anchor instanceof HTMLElement ? anchor : anchor.parentElement;
  return line && line !== root ? line.getBoundingClientRect() : root.getBoundingClientRect();
};

/**
 * 서식을 넣을 수 있는 입력칸. 처음 값만 받고 그 뒤로는 DOM을 읽기만 한다.
 * 입력 중에 React가 내용을 다시 그리면 한글 조합이 끊겨서, 밖에서 내용을 바꾸려면 key를 바꿔 새로 만든다
 */
export const RichTextInput = ({
  ref,
  initial,
  placeholder,
  autoFocus,
  onChange,
  onActiveChange,
  className,
  "aria-label": ariaLabel,
}: {
  ref?: Ref<IRichTextInputHandle>;
  initial: IRichText;
  placeholder?: string;
  autoFocus?: boolean;
  onChange: (value: IRichText) => void;
  /** 커서 자리에 켜져 있는 서식이 바뀌면 부른다 */
  onActiveChange?: (active: TMarkType[]) => void;
  className?: string;
  "aria-label": string;
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [isEmpty, setIsEmpty] = useState(!initial.body);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onActiveChangeRef = useRef(onActiveChange);
  onActiveChangeRef.current = onActiveChange;
  const lastActiveRef = useRef("");

  const reportActive = () => {
    const root = rootRef.current;
    const selection = document.getSelection();
    if (!root || !selection?.anchorNode || !root.contains(selection.anchorNode)) return;
    const active = MARK_TYPES.filter(type => document.queryCommandState(COMMANDS[type]));
    const key = active.join();
    if (key === lastActiveRef.current) return;
    lastActiveRef.current = key;
    onActiveChangeRef.current?.(active);
  };

  const emit = () => {
    const root = rootRef.current;
    if (!root) return;
    const value = readDom(root);
    setIsEmpty(!value.body);
    onChangeRef.current(value);
    reportActive();
  };

  const toggle = (type: TMarkType) => {
    const root = rootRef.current;
    if (!root) return;
    if (!root.contains(document.getSelection()?.anchorNode ?? null)) root.focus();
    document.execCommand(COMMANDS[type]);
    // 블록 없이 누르면 DOM이 바뀌지 않아 input 이벤트가 오지 않는다.
    emit();
  };
  const focusEnd = () => {
    const root = rootRef.current;
    if (!root) return;
    root.focus({ preventScroll: true });
    const selection = document.getSelection();
    selection?.selectAllChildren(root);
    selection?.collapseToEnd();
  };
  const revealCaret = (scroller: HTMLElement) => {
    const root = rootRef.current;
    const caret = root && caretRect(root);
    if (!caret) return;
    const view = scroller.getBoundingClientRect();
    if (caret.bottom > view.bottom - CARET_MARGIN) scroller.scrollTop += caret.bottom - view.bottom + CARET_MARGIN;
    else if (caret.top < view.top + CARET_MARGIN) scroller.scrollTop -= view.top + CARET_MARGIN - caret.top;
  };
  useImperativeHandle(ref, () => ({ toggle, focusEnd, revealCaret }));

  // 처음 한 번만 채운다. initial이 바뀌어도 쓰던 내용을 덮지 않는다.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    writeDom(root, initial);
    if (autoFocus) focusEnd();
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", reportActive);
    return () => document.removeEventListener("selectionchange", reportActive);
  }, []);

  // 글자만 받는다. 다른 곳의 글꼴, 색, 그림이 따라 들어오면 저장 형식에 담을 수 없다.
  const insertPlain = (text: string) => {
    text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .forEach((line, index) => {
        if (index > 0) document.execCommand("insertParagraph");
        if (line) document.execCommand("insertText", false, line);
      });
  };

  return (
    <div className={cx("relative flex flex-col", className)}>
      {isEmpty && placeholder && (
        <p aria-hidden className="pointer-events-none absolute inset-x-0 top-0 text-muted/70">
          {placeholder}
        </p>
      )}
      <div
        ref={rootRef}
        role="textbox"
        aria-multiline
        aria-label={ariaLabel}
        contentEditable
        suppressContentEditableWarning
        // 이어진 공백이 줄바꿈 없는 공백으로 바뀌지 않게 공백을 그대로 둔다.
        className="relative flex-1 break-keep wrap-break-word whitespace-pre-wrap outline-none"
        onInput={emit}
        onPaste={event => {
          event.preventDefault();
          insertPlain(event.clipboardData.getData("text/plain"));
        }}
        onDrop={event => event.preventDefault()}
        onKeyDown={event => {
          if (!(event.metaKey || event.ctrlKey) || event.altKey || event.nativeEvent.isComposing) return;
          const key = event.key.toLowerCase();
          const type = event.shiftKey ? (key === "x" ? "strike" : undefined) : SHORTCUTS[key];
          if (!type) return;
          event.preventDefault();
          toggle(type);
        }}
      />
    </div>
  );
};

const FORMAT_BUTTONS: { type: TMarkType; label: string; glyph: string; className: string }[] = [
  { type: "bold", label: "굵게", glyph: "가", className: "font-bold" },
  { type: "italic", label: "기울임", glyph: "가", className: "italic" },
  { type: "underline", label: "밑줄", glyph: "가", className: "underline underline-offset-2" },
  { type: "strike", label: "취소선", glyph: "가", className: "line-through" },
];

/** 서식 버튼 줄. 눌러도 입력칸의 블록과 키보드가 그대로 남게 초점을 가져가지 않는다 */
export const FormatBar = ({ active, onToggle }: { active: TMarkType[]; onToggle: (type: TMarkType) => void }) => (
  <div role="toolbar" aria-label="서식" className="flex items-center gap-1">
    {FORMAT_BUTTONS.map(({ type, label, glyph, className }) => {
      const isOn = active.includes(type);
      return (
        <button
          key={type}
          type="button"
          aria-label={label}
          aria-pressed={isOn}
          title={label}
          onMouseDown={event => event.preventDefault()}
          onClick={() => onToggle(type)}
          className={cx(
            "flex size-10 items-center justify-center rounded-xl font-sans text-[1.05rem] transition-colors active:opacity-60",
            isOn ? "bg-ink text-paper" : "text-ink hover:bg-ink/5",
          )}
        >
          <span aria-hidden className={className}>
            {glyph}
          </span>
        </button>
      );
    })}
  </div>
);
