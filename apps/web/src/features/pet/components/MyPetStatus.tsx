import { useState, type ReactNode } from "react";
import { ApiError } from "@/shared/api/client";
import type { IPet, IPetHistory, IPetMakeover, IPetMood, TPetMood } from "@/features/pet/api";
import { cropOf, MOOD_VIEW } from "@/features/pet/crops";
import { GAUGES, type TGaugeKey } from "@/features/pet/gauges";
import { bottomedGaugeOf, MOOD_REPLIES, moodFaceOf, MOODS, moodInfoOf } from "@/features/pet/mood";
import { useAskPetMutation, useSetPetMoodMutation, useThankPetMakeoverMutation } from "@/features/pet/mutations";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { IFurnishedHome } from "@/features/pet/room/homePlan";
import type { IFullView } from "@/features/pet/useFullView";
import { useMineTalk } from "@/features/pet/useIdleTalk";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, HeartIcon, Modal } from "@/shared/ui/ui";
import { Character, sanitizeCharacter } from "./Character";
import { DrainRow } from "./DrainRow";
import { HistoryList } from "./HistoryList";
import { GaugeFace, HudKey } from "./HudParts";
import { MeetButton } from "./MeetButton";
import { EmoteIcon } from "./MeetIcons";
import { MoodBadge } from "./MoodBadge";
import { NameTag } from "./NameTag";
import { ChartIcon, MoonIcon, RiceBallIcon } from "./PetIcons";
import { Room } from "./Room";

/** 하루에 한 번 상대를 부르는 버튼. 상대가 아직 내 캐릭터를 키우지 않으면 키워 달라고 한다 */
const AskPartner = ({ partnerName, asked, isQuiet, isRaised }: { partnerName: string; asked: boolean; isQuiet: boolean; isRaised: boolean }) => {
  const toast = useToast();
  const askPet = useAskPetMutation();
  const ask = async () => {
    try {
      await askPet.mutateAsync();
      haptic("success");
      toast(`${partnerName}에게 ${isRaised ? "같이 놀고 싶다고" : "키워 달라고"} 알렸어요`, "success");
    } catch (error) {
      // 다른 기기에서 먼저 불렀으면 부르기는 이미 된 것이라 실패로 보이지 않게 한다.
      toast(error instanceof Error ? error.message : "부르지 못했어요", error instanceof ApiError && error.status === 409 ? "light" : "error");
    }
  };
  return (
    <div className="mt-3">
      <Button variant="primary" onClick={() => void ask()} disabled={asked || isQuiet || askPet.isPending} className="h-12 w-full">
        {isRaised ? "놀아 달라고 하기" : "나도 키워 달라고 하기"}
      </Button>
      <p className="mt-1.5 text-center text-[0.8rem] break-keep text-muted">
        {asked ? "오늘은 불렀어요. 내일 또 부를 수 있어요" : isQuiet ? "살금살금 모드를 끄면 부를 수 있어요" : `${partnerName}에게 알림이 가요. 하루에 한 번 부를 수 있어요`}
      </p>
    </div>
  );
};

/** 상대가 꾸며 준 것을 알려 주고 하트로 답하는 줄 */
const MakeoverThanks = ({ partnerName, text, isQuiet, onThank }: { partnerName: string; text: string; isQuiet: boolean; onThank: () => void }) => {
  const toast = useToast();
  const thankMakeover = useThankPetMakeoverMutation();
  const thank = async () => {
    try {
      await thankMakeover.mutateAsync();
      haptic("success");
      toast(`${partnerName}에게 고맙다고 전했어요`, "success", <HeartIcon filled className="size-4 text-thread" />);
      onThank();
    } catch (error) {
      toast(error instanceof Error ? error.message : "전하지 못했어요", error instanceof ApiError && error.status === 409 ? "light" : "error");
    }
  };
  return (
    <div className="mb-3 border-b border-line pb-3">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-[0.95rem] font-bold text-balance break-keep">
          {josa(partnerName, "이", "가")} {text}
        </p>
        <Button onClick={() => void thank()} disabled={isQuiet || thankMakeover.isPending}>
          <HeartIcon filled className="size-4 text-thread" />
          고마워요
        </Button>
      </div>
      {isQuiet && <p className="mt-1.5 text-[0.8rem] break-keep text-muted">살금살금 모드를 끄면 고맙다고 할 수 있어요</p>}
    </div>
  );
};

// 상대가 바빴던 날에도 내 캐릭터가 배고파하거나 삐지는 몸짓을 하지 않게, 게이지가 바닥나면 방에는 이 값을 넘긴다.
const CALM_STATS: IPet["stats"] = { fullness: 80, energy: 80, happiness: 80 };

/** 내 캐릭터 화면 아래에 띄우는 안내 칸. 방은 테마를 타지 않아서 어두운 화면에서도 밝은 색으로 둔다. 낮은 화면에서 방을 밀어내지 않게 화면 높이의 44%까지만 커지고 그 안에서 스크롤한다 */
const NoteCard = ({ children }: { children: ReactNode }) => (
  <div className="px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
    <div className="pointer-events-auto game-float game-tile game-lift max-h-[44dvh] overflow-y-auto overscroll-contain rounded-[1.5rem] px-4 py-3">{children}</div>
  </div>
);

const GAUGE_ICONS: Record<TGaugeKey, ReactNode> = {
  fullness: <RiceBallIcon className="h-full max-w-full" />,
  energy: <MoonIcon className="h-full max-w-full" />,
  happiness: <EmoteIcon className="h-full max-w-full" />,
};

/** 내 캐릭터의 게이지. 돌보기 줄과 같은 고리로 보이지만 내가 채울 수 없어서 누르지 못한다. 낮아도 배고픔이나 삐짐으로 바꿔 부르지 않는다 */
const GaugeRow = ({ stats }: { stats: IPet["stats"] }) => (
  <ul className="-mx-1.5 mb-2.5 grid grid-cols-3 border-b border-line pb-2.5 lying:mb-0 lying:w-84 lying:shrink-0 lying:border-0 lying:pb-0">
    {GAUGES.map(({ key, label, color }) => (
      <li key={key} role="meter" aria-label={label} aria-valuenow={stats[key]} aria-valuemin={0} aria-valuemax={100}>
        <GaugeFace icon={GAUGE_ICONS[key]} color={color} value={stats[key]} label={label} note={stats[key]} />
      </li>
    ))}
  </ul>
);

/** 상대가 돌보는 내 캐릭터. 나는 돌보거나 꾸밀 수 없고 상태만 본다. 엎어져 울거나 못 받은 돌보기를 세는 대신, 앉아서 기다리다가 상대를 부를 수 있게 한다 */
export const MyPetStatus = ({
  character,
  home,
  stats,
  history = [],
  mood,
  asked,
  makeover,
  isQuiet,
  meetAt,
  myName,
  petName,
  partnerName,
  topBar,
  fullView,
  onDrain,
  isEmpty,
}: {
  character: ICharacterSpec;
  home: IFurnishedHome;
  stats: IPet["stats"];
  history?: IPetHistory[];
  mood?: IPetMood | null;
  /** 오늘 이미 상대를 불렀는지. 예전 서버는 부르기를 몰라서 보내지 않는다 */
  asked?: boolean;
  /** 상대가 꾸며 준 것 가운데 아직 고맙다고 하지 않은 것 */
  makeover?: IPetMakeover;
  /** 살금살금 모드라 알림이 가지 않는다 */
  isQuiet: boolean;
  /** 상대가 만나기에 와 있으면 그 장소 */
  meetAt?: string | null;
  myName: string;
  /** 상대가 지어 준 내 캐릭터 이름 */
  petName?: string | null;
  partnerName: string;
  topBar: ReactNode;
  fullView: IFullView;
  onDrain?: (gauge: TGaugeKey) => void;
  isEmpty: boolean;
}) => {
  const toast = useToast();
  const [isPickingMood, setIsPickingMood] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const setMood = useSetPetMoodMutation();
  // 고맙다고 한 뒤에도 이 화면을 떠날 때까지는 기뻐한다.
  const [hasThanked, setHasThanked] = useState(false);
  const isDelighted = !!makeover || hasThanked;
  const moodInfo = moodInfoOf(mood?.mood);
  const isLow = !!bottomedGaugeOf(stats);
  const isWaiting = isLow && !moodInfo && !isDelighted;
  const partnerIs = josa(partnerName, "이", "가");
  const line = useMineTalk(
    { stats, mood: moodInfo, history, partnerName, isDelighted },
    {
      cue: makeover
        ? `${partnerIs} ${makeover.text.replace(/어요$/, "다!")}`
        : hasThanked
          ? "히히, 마음에 쏙 들어!"
          : isWaiting
            ? `${partnerIs} 언제 오려나~`
            : history.length === 0 && !moodInfo
              ? `${partnerIs} 나를 키우기 시작했어!`
              : moodInfo?.line,
      canChat: !isEmpty,
    },
  );
  const pickMood = async (next: TPetMood | null) => {
    try {
      await setMood.mutateAsync(next);
      haptic("success");
      // 같은 상태를 다시 고르면 서버가 알림 없이 보이는 시간만 새로 센다.
      toast(!next ? "상태를 지웠어요" : next === mood?.mood ? "지금 상태를 4시간 더 보여 줘요" : isQuiet ? "살금살금 모드라 알림 없이 상태만 바꿨어요" : `${partnerName}에게 지금 상태를 알려 줬어요`, "success");
      setIsPickingMood(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : "상태를 고르지 못했어요", "error");
    }
  };
  if (isEmpty) {
    return (
      <Room
        isWide
        topBar={topBar}
        spec={sanitizeCharacter(character)}
        home={home}
        weatherOf="mine"
        label="내 캐릭터"
        tapLabel="내 캐릭터"
        stats={stats}
        isEmpty
        dock={
          <NoteCard>
            <p className="text-[0.9rem] break-keep text-muted">
              {partnerIs} 아직 내 캐릭터를 키우기 전이에요. 시작하면 여기서 어떻게 지내는지 볼 수 있어요.
            </p>
            {asked !== undefined && <AskPartner partnerName={partnerName} asked={asked} isQuiet={isQuiet} isRaised={false} />}
          </NoteCard>
        }
      />
    );
  }
  return (
    <>
      <Room
        isWide
        topBar={topBar}
        fullView={fullView}
        rail={
          <>
            <MeetButton startAt="myHome" partnerAt={meetAt} />
            {history.length > 0 && (
              <HudKey label="기록" name="받은 돌보기 기록" onClick={() => setIsHistoryOpen(true)}>
                <ChartIcon className="size-8" />
              </HudKey>
            )}
            {onDrain && <DrainRow stats={stats} onDrain={onDrain} />}
          </>
        }
        spec={isWaiting ? character : { ...character, ...moodFaceOf(stats, moodInfo ?? (isDelighted ? moodInfoOf("happy") : undefined)) }}
        home={home}
        weatherOf="mine"
        label={petName ? `내 캐릭터 ${petName}` : "내 캐릭터"}
        nameTag={petName ? <NameTag name={petName} /> : undefined}
        bubble={line}
        tapLabel="지금 내 상태 고르기"
        onTap={() => setIsPickingMood(true)}
        stats={isLow ? CALM_STATS : stats}
        isWaiting={isWaiting}
        dock={
          <NoteCard>
            <div className="lying:flex lying:items-center lying:gap-6">
              <GaugeRow stats={stats} />
              <div className="min-w-0 flex-1">
                {moodInfo && !!mood?.replies?.length && (
                  <div className="mb-3 border-b border-line pb-3">
                    <p className="text-[0.85rem] break-keep text-muted">
                      {partnerIs} '{moodInfo.label}' 상태를 보고
                    </p>
                    {MOOD_REPLIES.filter(({ reply }) => mood.replies?.includes(reply)).map(({ reply, text }) => (
                      <p key={reply} className="mt-0.5 text-[0.95rem] font-bold break-keep">
                        {text}
                      </p>
                    ))}
                  </div>
                )}
                {makeover && <MakeoverThanks partnerName={partnerName} text={makeover.text} isQuiet={isQuiet} onThank={() => setHasThanked(true)} />}
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 text-[0.9rem] text-balance break-keep text-muted">
                    {josa(petName || myName, "은", "는")} {partnerIs} 돌보고 꾸며 줘요.
                  </p>
                  <MoodBadge at={mood?.at} onClick={() => setIsPickingMood(true)}>
                    {moodInfo?.label ?? "상태 고르기"}
                  </MoodBadge>
                </div>
                {asked !== undefined && <AskPartner partnerName={partnerName} asked={asked} isQuiet={isQuiet} isRaised />}
              </div>
            </div>
          </NoteCard>
        }
      />
      {isHistoryOpen && (
        <Modal label="받은 돌보기 기록" title={`${partnerIs} 해 준 돌보기`} onClose={() => setIsHistoryOpen(false)}>
          <HistoryList history={history} doneOnly />
        </Modal>
      )}
      {isPickingMood && (
        <MoodPicker character={character} current={moodInfo?.mood} partnerName={partnerName} isQuiet={isQuiet} onPick={pickMood} isSaving={setMood.isPending} onClose={() => setIsPickingMood(false)} />
      )}
    </>
  );
};

/**
 * 지금 내 기분을 고르는 팝업. 화면 문구에서는 기분을 "상태"라고 부른다. 칸마다 내 캐릭터가 그 기분의 표정을 짓는다.
 * 상대 캐릭터는 눌러서 쓰다듬어서 습관처럼 내 캐릭터를 누르기 쉽다. 칸은 고르기만 하고 알려 주기를 눌러야 저장하고 상대에게 알린다
 */
const MoodPicker = ({
  character,
  current,
  partnerName,
  isQuiet,
  onPick,
  isSaving,
  onClose,
}: {
  character: ICharacterSpec;
  current?: TPetMood;
  partnerName: string;
  /** 살금살금 모드라 알림이 가지 않는다 */
  isQuiet: boolean;
  onPick: (mood: TPetMood | null) => Promise<void>;
  isSaving: boolean;
  onClose: () => void;
}) => {
  const [selected, setSelected] = useState(current);
  return (
    <Modal
      label="지금 내 상태 고르기"
      title="지금 내 상태를 골라 주세요"
      onClose={onClose}
      dismissible={!isSaving}
      footer={
        <div className="flex gap-2">
          {current && (
            <Button onClick={() => void onPick(null)} disabled={isSaving} className="h-12 flex-1">
              상태 지우기
            </Button>
          )}
          <Button variant="primary" onClick={() => selected && void onPick(selected)} disabled={!selected || isSaving} className="h-12 flex-[2]">
            {isSaving ? (isQuiet ? "바꾸는 중" : "알려 주는 중") : isQuiet ? "상태 바꾸기" : "알려 주기"}
          </Button>
        </div>
      }
    >
      <p className="mb-3 text-[0.85rem] break-keep text-muted">
        고른 상태는 {josa(partnerName, "이", "가")} 키우는 내 캐릭터의 표정과 말로 4시간 동안 보여요. {isQuiet ? "살금살금 모드라 알림은 가지 않아요." : `골라서 알려 주면 ${partnerName}에게 알림이 가요.`}
      </p>
      <div role="radiogroup" aria-label="지금 상태" className="grid grid-cols-4 gap-2 lying:grid-cols-6">
        {MOODS.map(info => (
          <button
            key={info.mood}
            type="button"
            role="radio"
            aria-checked={selected === info.mood}
            disabled={isSaving}
            onClick={() => {
              haptic("selection");
              setSelected(info.mood);
            }}
            className={cx(
              "game-tile flex min-w-0 flex-col items-center game-corner px-0.5 pt-1 pb-1.5 transition-transform active:scale-95 disabled:opacity-60",
              selected === info.mood && "game-picked",
            )}
          >
            <Character spec={{ ...character, ...info.face }} label={`${info.label} 표정`} size={64} plain crop={cropOf(MOOD_VIEW)} isFill className="aspect-[160/150] w-full max-w-[64px]" />
            <span className="mt-0.5 text-[0.8rem] leading-tight font-bold whitespace-nowrap">{info.label}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
};
