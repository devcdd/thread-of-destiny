import { Fragment, memo, useRef, type CSSProperties, type ReactNode } from "react";
import type { IMeetTalk } from "@/features/pet/api";
import { MEET_TALK_MAX } from "@/features/pet/meet/talk";
import type { TMeetTalk } from "@/features/pet/meet/useMeetTalk";
import type { ITalkInput } from "@/features/pet/mutations";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { PaperPlaneIcon } from "@/features/chat/components/ChatIcons";
import { chatLayoutOf } from "@/features/questions/chatLayout";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { fillOf } from "@/shared/lib/colors";
import { formatDayLabel, formatTime } from "@/shared/lib/dates";
import { useKeyboardOpen } from "@/shared/lib/keyboard";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { CloseIcon, cx, usePinnedScreen } from "@/shared/ui/ui";
import { CharacterFace } from "./Character";
import { TalkIcon } from "./MeetIcons";

const QUICK_LINES = ["안녕!", "이리 와", "보고 싶었어", "ㅋㅋㅋ", "사랑해"];

const FACE_SIZE = 30;

interface ITalkListProps {
  talks: readonly IMeetTalk[];
  sending: readonly ITalkInput[];
  myId: string;
  colors: { mine: string; partner: string };
  mateName: string;
  mateSpec?: ICharacterSpec;
}

/** 나눈 말의 목록. 캐릭터 얼굴을 여러 번 그려서, 입력칸에 글자를 칠 때는 다시 그리지 않게 memo로 감싼다 */
const TalkList = memo(({ talks, sending, myId, colors, mateName, mateSpec }: ITalkListProps) => {
  const kept = new Set(talks.map(({ id }) => id));
  const rows = [...talks.map(talk => ({ ...talk, isSending: false })), ...sending.filter(({ id }) => !kept.has(id)).map(talk => ({ ...talk, authorId: myId, isSending: true }))];
  const layout = chatLayoutOf(rows);
  return (
    <ul aria-live="polite" className="flex flex-col gap-1 py-2">
      {rows.map(({ id, authorId, body, createdAt, isSending }, index) => {
        const isMine = authorId === myId;
        const { day, showTime } = layout[index]!;
        const isLastOfTurn = rows[index + 1]?.authorId !== authorId || !!layout[index + 1]?.day;
        return (
          <Fragment key={id}>
            {day && <li className="py-1.5 text-center text-[0.75rem] text-muted">{formatDayLabel(day)}</li>}
            <li className={cx("flex items-end gap-1.5", isMine && "flex-row-reverse", isLastOfTurn && "mb-1.5")}>
              {!isMine && (isLastOfTurn ? <CharacterFace character={mateSpec} label={mateName} color={colors.partner} size={FACE_SIZE} /> : <span className="shrink-0" style={{ width: FACE_SIZE }} />)}
              <p
                className={cx("max-w-[72%] min-w-0 rounded-[1.15rem] px-3.5 py-2 text-[0.95rem] leading-snug break-keep wrap-break-word select-text", isSending && "opacity-60")}
                style={fillOf(isMine ? colors.mine : colors.partner)}
              >
                {body}
              </p>
              {showTime && !isSending && <span className="shrink-0 pb-0.5 text-[0.7rem] text-muted tabular-nums">{formatTime(createdAt)}</span>}
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
});

/**
 * 만나기의 대화. 화면을 위아래로 나눠 아래쪽에 두어서, 말할 때마다 위에서 캐릭터의 말풍선이 같이 뜬다.
 * 키보드가 올라오면 자주 하는 말을 접어 목록이 보일 자리를 낸다
 */
export const TalkPanel = ({
  talk: { query, talks, sending, send },
  myId,
  colors,
  partnerName,
  mate,
  isMateIn,
  notice,
  line,
  onLine,
  onClose,
}: {
  talk: TMeetTalk;
  myId: string;
  colors: { mine: string; partner: string };
  partnerName: string;
  mate: { name: string; spec?: ICharacterSpec };
  /** 상대가 만나기에 들어와 있는지 */
  isMateIn: boolean;
  /** 목록 위에 놓을 미니게임 초대 */
  notice: ReactNode;
  /** 쓰던 말. 창을 닫았다 열어도 남게 만나기 화면이 들고 있다 */
  line: string;
  onLine: (line: string) => void;
  onClose: () => void;
}) => {
  usePinnedScreen();
  useEscapeKey(onClose);
  const isTyping = useKeyboardOpen();
  const isEmpty = talks.length === 0 && sending.length === 0;
  const listRef = useRef<HTMLDivElement>(null);
  const say = (text: string) => {
    send(text);
    // 지난 말을 보다가 말하면 방금 한 말이 화면 밖에 남는다.
    listRef.current?.scrollTo({ top: 0 });
  };

  return (
    <section
      aria-label="대화"
      className={cx(
        // 둥근 모서리 뒤로 바탕색이 비치지 않게 장면 위로 조금 겹친다.
        "relative z-10 -mt-5 flex h-[56%] max-h-[28rem] min-h-52 shrink-0 flex-col rounded-t-3xl bg-paper text-ink shadow-[0_0_0_var(--game-line-width)_var(--game-line-day)]",
        "lying:mt-0 lying:h-full lying:max-h-none lying:min-h-0 lying:w-76 lying:rounded-none",
      )}
    >
      {/* 눕힌 화면에 키보드까지 올라오면 제목, 초대, 입력칸이 함께 들어갈 높이가 없다. */}
      <div className={cx("flex h-12 shrink-0 items-center gap-2 pr-1.5 pl-5", isTyping && !!notice && "lying:hidden")}>
        <h2 className="shrink-0 text-[1rem] font-bold">대화</h2>
        {!isMateIn && <p className="min-w-0 truncate text-[0.8rem] text-muted">{partnerName}님이 들어오면 볼 수 있어요</p>}
        <button type="button" aria-label="대화 닫기" onClick={onClose} className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-ink/5">
          <CloseIcon />
        </button>
      </div>
      {notice}

      {/* 뒤집힌 칸은 맨 아래가 스크롤의 시작이라, 열 때와 새 말이 올 때 끝에 머물고 지난 말을 위에 붙여도 보던 자리가 밀리지 않는다. */}
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col-reverse overflow-x-hidden overflow-y-auto overscroll-contain px-4">
        {!query.data ? (
          <LoadState query={query} className="my-auto py-4" />
        ) : isEmpty ? (
          <div className="my-auto flex flex-col items-center gap-3 py-4">
            <span className="game-plate flex size-16 items-center justify-center" style={{ "--plate": "#f3a6b8" } as CSSProperties}>
              <TalkIcon className="size-11" />
            </span>
            <p className="text-center text-[0.9rem] leading-relaxed break-keep text-muted">
              아직 나눈 말이 없어요.
              <br />
              여기서 한 말은 계속 남아 있어요.
            </p>
          </div>
        ) : (
          <div>
            {/* 이 칸이 스크롤의 기준으로 잡히면 지난 말이 붙을 때 보던 자리를 두고 맨 위로 튄다. */}
            <div className="[overflow-anchor:none]">
              <LoadMore query={query} />
            </div>
            <TalkList talks={talks} sending={sending} myId={myId} colors={colors} mateName={mate.name} mateSpec={mate.spec} />
          </div>
        )}
      </div>

      {!isTyping && (
        <div role="group" aria-label="자주 하는 말" className="flex shrink-0 gap-2 overflow-x-auto overscroll-contain px-4 pt-2 pb-2 [scrollbar-width:none]">
          {QUICK_LINES.map(text => (
            <button key={text} type="button" {...OWN_SOUND} onClick={() => say(text)} className="game-key h-11 shrink-0 rounded-full px-3.5 text-[0.88rem] font-bold">
              {text}
            </button>
          ))}
        </div>
      )}

      <form
        className="flex shrink-0 items-center gap-2 px-4 pt-2 pb-[max(0.6rem,calc(env(safe-area-inset-bottom)-var(--kb,0px)))]"
        onSubmit={event => {
          event.preventDefault();
          if (!line.trim()) return;
          say(line.trim());
          onLine("");
        }}
      >
        <input
          autoFocus={IS_FINE_POINTER}
          value={line}
          onChange={event => onLine(event.target.value)}
          maxLength={MEET_TALK_MAX}
          enterKeyHint="send"
          autoComplete="off"
          aria-label="캐릭터가 할 말"
          placeholder="하고 싶은 말"
          className="game-track h-11 min-w-0 flex-1 rounded-full px-4 [--track:var(--color-card)] text-base outline-none placeholder:text-ink/65 focus-visible:ring-2 focus-visible:ring-[#f5a55a]"
        />
        <button
          type="submit"
          {...OWN_SOUND}
          aria-label="말하기"
          disabled={!line.trim()}
          // 버튼으로 초점이 옮겨 가면 이어서 쓰는 중에 키보드가 내려간다.
          onMouseDown={event => event.preventDefault()}
          className="game-key flex size-11 shrink-0 items-center justify-center rounded-full [--key:#ffb65c] disabled:opacity-45"
        >
          <PaperPlaneIcon />
        </button>
      </form>
    </section>
  );
};
