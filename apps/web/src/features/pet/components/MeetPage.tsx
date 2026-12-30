import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useMapWeather } from "@/features/map/queries";
import type { IPet } from "@/features/pet/api";
import { sanitizeHome } from "@/features/pet/home";
import { openMeetLink, type TMeetLink } from "@/features/pet/meet/meetLink";
import { createMeetStage, type IMeetHud, type IMeetInput, type TDuo, type TEmote, type TMeetStage } from "@/features/pet/meet/meetStage";
import { MEET_LINE_MAX } from "@/features/pet/meet/meetSync";
import { VENUE_IDS, venueLabelOf, type TVenueId } from "@/features/pet/meet/venues";
import { useCallMeetMutation, useCarePetMutation } from "@/features/pet/mutations";
import { usePet } from "@/features/pet/queries";
import type { IMe } from "@/shared/api/types";
import { usePageVisible } from "@/shared/hooks/usePageVisible";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { isTextField } from "@/shared/lib/keyboard";
import { usePageScrollLock } from "@/shared/lib/pageScrollLock";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { LoadState } from "@/shared/ui/LoadState";
import { goBackOr } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { cx, TAP_AREA } from "@/shared/ui/ui";
import { sanitizeCharacter, withGender } from "./Character";
import { Joystick } from "./Joystick";
import { BellIcon, CheerIcon, DanceIcon, EmoteIcon, FiveIcon, HeartEmoteIcon, HoldIcon, HopIcon, MapIcon, TalkIcon, WaveIcon } from "./MeetIcons";
import { DoodleButton, DoorIcon, HugIcon, LoveIcon, PatIcon } from "./PetIcons";

const reducesMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type TIcon = ComponentType<{ className?: string }>;

const EMOTES: readonly { name: TEmote; label: string; Icon: TIcon }[] = [
  { name: "wave", label: "인사", Icon: WaveIcon },
  { name: "hop", label: "폴짝", Icon: HopIcon },
  { name: "dance", label: "춤추기", Icon: DanceIcon },
  { name: "love", label: "하트", Icon: HeartEmoteIcon },
  { name: "cheer", label: "신나", Icon: CheerIcon },
];

const DUOS: readonly { name: TDuo; label: string; Icon: TIcon }[] = [
  { name: "embrace", label: "안아주기", Icon: HugIcon },
  { name: "kiss", label: "뽀뽀", Icon: LoveIcon },
  { name: "stroke", label: "쓰다듬기", Icon: PatIcon },
  { name: "five", label: "하이파이브", Icon: FiveIcon },
];

const QUICK_LINES = ["안녕!", "이리 와", "보고 싶었어", "ㅋㅋㅋ", "사랑해"];

/** 방향키와 WASD. 한글 입력 상태에서도 되게 글자가 아니라 자판 자리(code)로 읽는다 */
const KEY_DIRECTIONS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

const HINT_MS = 5000;

/** 아이콘 아래에 이름을 적은 버튼. 둘이 하는 것과 표현을 고르는 줄에 쓴다 */
const ChipButton = ({ label, isOn = false, onClick, children }: { label: string; isOn?: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={isOn || undefined}
    className={cx("flex w-[3.4rem] shrink-0 flex-col items-center gap-0.5 rounded-2xl px-0.5 pt-1 pb-1.5 active:scale-90", isOn && "bg-[#ffe1e8]")}
  >
    {children}
    <span className="w-full truncate text-center text-[0.65rem] leading-none font-bold text-[#2d2b28]">{label}</span>
  </button>
);

const ChipBar = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="flex max-w-full gap-0.5 overflow-x-auto rounded-3xl border border-ink/10 bg-white/90 p-1 shadow-sm backdrop-blur">
    {children}
  </div>
);

/**
 * 만나기. 내 캐릭터를 조이스틱으로 몰아 집과 동네, 공원, 바닷가를 다니고, 상대가 들어와 있으면 상대 캐릭터와 같은 장소에서 논다.
 * 상대가 없으면 상대 캐릭터는 제집에서 혼자 놀고 있다
 */
export const MeetPage = ({ me, startAt }: { me: IMe; startAt?: TVenueId }) => {
  usePageScrollLock();
  const petQuery = usePet();
  const pet = petQuery.data;
  const leave = goBackOr("/gifts/pet");
  return (
    <main className="relative mx-auto h-dvh max-w-3xl overflow-hidden bg-[#bfe0f6]">
      <h1 className="sr-only">만나기</h1>
      {pet ? (
        <MeetGame pet={pet} me={me} startAt={startAt ?? "myHome"} onLeave={leave} />
      ) : (
        // 앱 탭바와 가장자리 스와이프가 꺼진 화면이라, 불러오는 동안이나 실패했을 때도 나가기 버튼을 둔다.
        <section className="flex h-full flex-col bg-paper px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex">
            <DoodleButton label="나가기" onClick={leave}>
              <DoorIcon className="size-8" />
            </DoodleButton>
          </div>
          <LoadState query={petQuery} className="my-auto py-16" />
        </section>
      )}
    </main>
  );
};

const MeetGame = ({ pet, me, startAt, onLeave }: { pet: IPet; me: IMe; startAt: TVenueId; onLeave: () => void }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<TMeetStage>(undefined);
  const linkRef = useRef<TMeetLink>(undefined);
  const lineRef = useRef<HTMLInputElement>(null);
  const [hud, setHud] = useState<IMeetHud>({ venue: startAt, isSeated: false, isMateNear: false, isLinked: false });
  const [isEmoting, setIsEmoting] = useState(false);
  const [isTalking, setIsTalking] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const [line, setLine] = useState("");
  const [hasHint, setHasHint] = useState(true);
  const isActive = useIsScreenActive();
  const isVisible = usePageVisible();
  const isOn = isActive && isVisible;
  const toast = useToast();
  const partnerName = me.partner?.nickname ?? "상대";
  const care = useCarePetMutation({ onLevelUp: level => toast(`애정 레벨이 올랐어요. 이제 Lv.${level}이에요`) });
  const call = useCallMeetMutation();
  const weather = useMapWeather(undefined, undefined);
  const mine = pet.mine;

  const input = useMemo<IMeetInput>(
    () => ({
      me: withGender(sanitizeCharacter(mine?.character), mine?.gender),
      mate: withGender(sanitizeCharacter(pet.character), pet.gender),
      names: { me: mine?.name || me.user.nickname, mate: pet.name || partnerName },
      homes: { mine: sanitizeHome(mine?.home), partner: sanitizeHome(pet.home) },
      weather: { mine: weather?.mine, partner: weather?.partner },
    }),
    // 연인 키우기 정보는 다시 받을 때마다 새 객체라서, 그림에 쓰는 값이 바뀌었을 때만 장면을 다시 만든다.
    [JSON.stringify([mine?.character, mine?.gender, mine?.name, mine?.home, pet.character, pet.gender, pet.name, pet.home, weather]), me.user.nickname, partnerName],
  );

  const handlers = useRef({ care: care.mutate });
  useLayoutEffect(() => {
    handlers.current = { care: care.mutate };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const stage = createMeetStage(
      canvas,
      {
        onHud: setHud,
        onSend: event => linkRef.current?.push(event),
        onFlush: () => linkRef.current?.flush(),
        onCare: action => handlers.current.care({ action }),
        onHaptic: haptic,
      },
      startAt,
      reducesMotion(),
    );
    stageRef.current = stage;
    const measure = () => stage.resize(canvas.clientWidth, canvas.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      stage.destroy();
      stageRef.current = undefined;
    };
  }, [startAt]);

  useLayoutEffect(() => stageRef.current?.set(input), [input]);

  // 가려진 화면은 자리를 올리지 않고 나간 것으로 알린다. 돌아오면 다시 들어간다.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.setPaused(!isOn);
    if (!isOn) return;
    const link = openMeetLink(stage);
    linkRef.current = link;
    return () => {
      linkRef.current = undefined;
      link.close();
    };
  }, [isOn]);

  useEffect(() => {
    const timer = setTimeout(() => setHasHint(false), HINT_MS);
    return () => clearTimeout(timer);
  }, []);

  const isCovered = isPicking || isTalking;
  useEffect(() => {
    if (isCovered || !isOn) return;
    const held = new Set<string>();
    const steer = () => {
      let dx = 0;
      let dy = 0;
      for (const code of held) {
        dx += KEY_DIRECTIONS[code]![0];
        dy += KEY_DIRECTIONS[code]![1];
      }
      const length = Math.hypot(dx, dy);
      stageRef.current?.steer(length ? dx / length : 0, length ? dy / length : 0);
    };
    const down = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTextField(document.activeElement)) return;
      if (KEY_DIRECTIONS[event.code]) {
        event.preventDefault();
        held.add(event.code);
        steer();
      } else if (event.code === "Space" && !event.repeat && !(document.activeElement instanceof HTMLButtonElement)) {
        event.preventDefault();
        stageRef.current?.act();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (held.delete(event.code)) steer();
    };
    const drop = () => {
      if (held.size === 0) return;
      held.clear();
      steer();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", drop);
      drop();
    };
  }, [isCovered, isOn]);

  const say = (text: string) => {
    const trimmed = [...text.trim()].slice(0, MEET_LINE_MAX).join("");
    if (!trimmed) return;
    haptic("light");
    stageRef.current?.say(trimmed);
    setLine("");
    setIsTalking(false);
  };

  const callPartner = async () => {
    try {
      await call.mutateAsync(hud.venue);
      haptic("success");
      toast(`${partnerName}님을 불렀어요`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "부르지 못했어요", "error");
    }
  };

  const isMateElsewhere = hud.mateAt !== undefined && hud.mateAt !== hud.venue;

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 size-full touch-none select-none [-webkit-touch-callout:none]"
        onClick={event => {
          const rect = event.currentTarget.getBoundingClientRect();
          setIsEmoting(false);
          stageRef.current?.tap(event.clientX - rect.left, event.clientY - rect.top);
        }}
      />
      <p className="sr-only">방향키나 W, A, S, D로 움직이고 스페이스로 가까이 있는 것을 써요.</p>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] *:pointer-events-auto">
        <DoodleButton label="나가기" onClick={onLeave}>
          <DoorIcon className="size-8" />
        </DoodleButton>
        <button
          type="button"
          onClick={() => {
            haptic("selection");
            setIsPicking(true);
          }}
          className={cx("flex min-w-0 items-center gap-1 rounded-full border border-ink/10 bg-white/90 py-1 pr-3.5 pl-1.5 text-[0.9rem] font-bold text-[#2d2b28] shadow-sm backdrop-blur", TAP_AREA)}
        >
          <MapIcon className="size-7 shrink-0" />
          <span className="truncate">{venueLabelOf(hud.venue, partnerName)}</span>
        </button>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isMateElsewhere ? (
            <button
              type="button"
              onClick={() => {
                haptic("light");
                stageRef.current?.travel(hud.mateAt!);
              }}
              className={cx("max-w-40 truncate rounded-full border border-ink/10 bg-[#ffe1e8] px-3 py-1.5 text-[0.8rem] font-bold text-[#2d2b28] shadow-sm", TAP_AREA)}
            >
              {partnerName}에게 가기
            </button>
          ) : (
            hud.mateAt === undefined && (
              <DoodleButton label={`${partnerName} 부르기`} disabled={call.isPending} onClick={() => void callPartner()}>
                <BellIcon className="size-8" />
              </DoodleButton>
            )
          )}
        </div>
      </div>

      {hasHint && !isTalking && (
        <p className="pointer-events-none absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+4rem)] z-10 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-full bg-[#2d2b28]/75 px-3.5 py-1.5 text-center text-[0.8rem] text-white">
          조이스틱으로 걷고, 가까이 가면 할 수 있는 일이 나와요
        </p>
      )}

      {isTalking && (
        <form
          className="absolute inset-x-3 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] z-20 flex flex-col gap-2"
          onSubmit={event => {
            event.preventDefault();
            say(line);
          }}
        >
          <div className="flex items-center gap-1.5 rounded-full border border-ink/15 bg-white py-1 pr-1.5 pl-4 shadow-sm has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ink/40">
            <input
              ref={lineRef}
              autoFocus
              value={line}
              onChange={event => setLine(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Escape") setIsTalking(false);
              }}
              maxLength={MEET_LINE_MAX}
              enterKeyHint="send"
              aria-label="캐릭터가 할 말"
              placeholder="하고 싶은 말"
              className="min-w-0 flex-1 bg-transparent text-base text-[#2d2b28] outline-none placeholder:text-[#2d2b28]/40 focus-visible:shadow-none"
            />
            <button type="submit" disabled={!line.trim()} className="shrink-0 rounded-full bg-[#2d2b28] px-3.5 py-2 text-[0.85rem] font-bold text-white disabled:opacity-35">
              말하기
            </button>
            <button type="button" onClick={() => setIsTalking(false)} className="shrink-0 rounded-full px-2.5 py-2 text-[0.85rem] text-[#2d2b28]/70">
              닫기
            </button>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {QUICK_LINES.map(text => (
              <button key={text} type="button" onClick={() => say(text)} className="shrink-0 rounded-full border border-ink/10 bg-white/90 px-3 py-2 text-[0.85rem] font-bold text-[#2d2b28] shadow-sm">
                {text}
              </button>
            ))}
          </div>
        </form>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {hud.isMateNear && !isEmoting && (
          <div className="pointer-events-auto max-w-full">
            <ChipBar label={`${josa(partnerName, "과", "와")} 같이 하기`}>
              <ChipButton
                label={hud.isLinked ? "손 놓기" : "손잡기"}
                isOn={hud.isLinked}
                onClick={() => stageRef.current?.link()}
              >
                <HoldIcon className="size-8" />
              </ChipButton>
              {DUOS.map(({ name, label, Icon }) => (
                <ChipButton key={name} label={label} onClick={() => stageRef.current?.duo(name)}>
                  <Icon className="size-8" />
                </ChipButton>
              ))}
            </ChipBar>
          </div>
        )}
        {isEmoting && (
          <div className="pointer-events-auto max-w-full">
            <ChipBar label="표현">
              {EMOTES.map(({ name, label, Icon }) => (
                <ChipButton
                  key={name}
                  label={label}
                  onClick={() => {
                    stageRef.current?.emote(name);
                    setIsEmoting(false);
                  }}
                >
                  <Icon className="size-8" />
                </ChipButton>
              ))}
            </ChipBar>
          </div>
        )}
        <div className="flex w-full items-end justify-between *:pointer-events-auto">
          <Joystick onSteer={(dx, dy) => stageRef.current?.steer(dx, dy)} />
          <div className="flex flex-col items-end gap-2.5">
            {hud.verb && (
              <button
                type="button"
                onClick={() => {
                  haptic("light");
                  stageRef.current?.act();
                }}
                className="max-w-44 truncate rounded-full border-2 border-[#2d2b28] bg-[#f6cf5f] px-4 py-2.5 text-[0.95rem] font-bold text-[#2d2b28] shadow-sm active:scale-95"
              >
                {hud.verb}
              </button>
            )}
            <div className="flex gap-2">
              <DoodleButton label="표현" fill={isEmoting ? "#ffe1e8" : undefined} aria-expanded={isEmoting} onClick={() => setIsEmoting(value => !value)}>
                <EmoteIcon className="size-8" />
              </DoodleButton>
              <DoodleButton
                label="말하기"
                onClick={() => {
                  setIsEmoting(false);
                  setIsTalking(true);
                }}
              >
                <TalkIcon className="size-8" />
              </DoodleButton>
            </div>
          </div>
        </div>
      </div>

      {isPicking && (
        <BottomSheet label="어디로 갈까요" onClose={() => setIsPicking(false)}>
          {close => (
            <div className="flex flex-col gap-1 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <h2 className="px-1 pb-1 text-[1.05rem] font-bold">어디로 갈까요</h2>
              {VENUE_IDS.map(id => {
                const isHere = id === hud.venue;
                // 상대가 들어와 있지 않으면 상대 캐릭터는 제집에 있다.
                const hasMate = hud.mateAt === undefined ? id === "partnerHome" : id === hud.mateAt;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={isHere}
                    onClick={() => {
                      haptic("selection");
                      stageRef.current?.travel(id);
                      close();
                    }}
                    className={cx("flex items-center justify-between gap-3 rounded-2xl px-3 py-3.5 text-left", isHere ? "bg-ink/5" : "active:bg-ink/5")}
                  >
                    <span className="min-w-0 truncate text-[1rem] font-bold">{venueLabelOf(id, partnerName)}</span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[0.8rem]">
                      {hasMate && <span className="rounded-full bg-[#ffe1e8] px-2 py-0.5 font-bold text-[#2d2b28]">{input.names.mate}</span>}
                      {isHere && <span className="text-muted">지금 여기</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </BottomSheet>
      )}
    </>
  );
};
