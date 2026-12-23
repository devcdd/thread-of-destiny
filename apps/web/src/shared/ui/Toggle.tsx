import { cx } from "./ui";

// 손잡이 위치는 글꼴 설정에 따라 크기가 바뀌는 트랙(rem)에 맞춰 오른쪽 끝에서 손잡이 폭과 여백을 뺀다.
const SwitchTrack = ({ checked }: { checked: boolean }) => (
  <span aria-hidden className={cx("relative block h-6 w-10 shrink-0 rounded-full transition-colors", checked ? "bg-thread" : "bg-line")}>
    <span
      className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left]", checked ? "left-[calc(100%-1.25rem-0.125rem)]" : "left-0.5")}
    />
  </span>
);

/**
 * 이름까지 줄 전체가 스위치라 글자를 눌러도 켜고 끈다. 줄이 붙어 있어서 누르는 자리를 after로 넓히면 이웃 줄과 겹치니 줄 높이를 44px로 둔다.
 * hint는 이름 아래 작은 글씨로, 스크린 리더는 이름에 이어 읽는다
 */
export const Toggle = ({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={onChange}
    className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 py-2 text-left enabled:active:opacity-60 disabled:opacity-60"
  >
    <span className="flex min-w-0 flex-col break-keep">
      <span>{label}</span>
      {hint && <span className="text-[0.8rem] text-muted">{hint}</span>}
    </span>
    <SwitchTrack checked={checked} />
  </button>
);
