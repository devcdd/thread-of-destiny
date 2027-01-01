import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { navigate } from "@/app/router";
import { useIsScreenActive } from "@/app/screenStack";
import { useMapWeather } from "@/features/map/queries";
import type { IPet } from "@/features/pet/api";
import { isForced2d } from "@/features/pet/forced2d";
import { sanitizeHome } from "@/features/pet/home";
import { findKindAt } from "@/features/pet/meet/finds";
import { GARDEN } from "@/features/pet/meet/garden";
import { openMeetLink, type TMeetLink } from "@/features/pet/meet/meetLink";
import { playMeetSound } from "@/features/pet/meet/meetSound";
import { createMeetStage, type IMeetHud, type IMeetInput, type TDuo, type TEmote, type TMeetStage } from "@/features/pet/meet/meetStage";
import { bubbleTextOf } from "@/features/pet/meet/talk";
import { useCueCover } from "@/features/pet/meet/useCueCover";
import { useFinding } from "@/features/pet/meet/useFinding";
import { useGarden } from "@/features/pet/meet/useGarden";
import { useKeepsakes } from "@/features/pet/meet/useKeepsakes";
import { useMeetGpu } from "@/features/pet/meet/useMeetGpu";
import { useMeetTalk } from "@/features/pet/meet/useMeetTalk";
import { useMeetTasks } from "@/features/pet/meet/useMeetTasks";
import { useMinigame } from "@/features/pet/meet/useMinigame";
import { useGroupPress } from "@/features/pet/meet/usePress";
import { useShot } from "@/features/pet/meet/useShot";
import { useStickHint } from "@/features/pet/meet/useStickHint";
import { venueLabelOf, type TVenueId } from "@/features/pet/meet/venues";
import { useCallMeetMutation, useCarePetMutation } from "@/features/pet/mutations";
import { usePet } from "@/features/pet/queries";
import { furnishedOf } from "@/features/pet/room/homePlan";
import { OUR_ROOM } from "@/features/pet/room/roomPlan";
import { useSharedRoom } from "@/features/pet/room/useSharedRoom";
import { petSound } from "@/features/pet/sound/player";
import { usePetSound } from "@/features/pet/sound/usePetSound";
import { useHudTray } from "@/features/pet/useHudTray";
import type { IMe } from "@/shared/api/types";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { usePageVisible } from "@/shared/hooks/usePageVisible";
import { colorsOf } from "@/shared/lib/colors";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { isTextField, useKeyboardOpen } from "@/shared/lib/keyboard";
import { newId } from "@/shared/lib/newId";
import { usePageScrollLock } from "@/shared/lib/pageScrollLock";
import { IS_FINE_POINTER } from "@/shared/lib/shell";
import { LoadState } from "@/shared/ui/LoadState";
import { goBackOr } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { cx, TAP_AREA, useIsOverlayOpen } from "@/shared/ui/ui";
import { sanitizeCharacter, withGender } from "./Character";
import { FindBookIcon } from "./FindArt";
import { FindCard } from "./FindCard";
import { FindSheet } from "./FindSheet";
import { GardenLayer } from "./GardenLayer";
import { MailBadge } from "./KeepsakeIcons";
import { KeepsakeLayer } from "./KeepsakeLayer";
import { LevelUpSplash, type ILevelUp } from "./LevelUpSplash";
import { MeetCamera } from "./MeetCamera";
import { MeetCameraButton } from "./MeetCameraButton";
import { MeetDock, type TMeetTray } from "./MeetDock";
import { MapIcon } from "./MeetIcons";
import { MeetTaskOverlay } from "./MeetTaskOverlay";
import { MinigameChip, MinigameInvite, MinigameSheet } from "./MinigameInvite";
import { MinigamePanel } from "./MinigamePanel";
import { DoodleButton, DoorIcon, RoomIcon } from "./PetIcons";
import { RoomEditor } from "./RoomEditor";
import { TalkPanel } from "./TalkPanel";
import { TouchStick } from "./TouchStick";
import { VenueSheet } from "./VenueSheet";

const reducesMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

/**
 * 만나기. 풍경을 누른 채 끌거나 톡 눌러서 내 캐릭터를 몰아 집과 동네, 공원, 바닷가 같은 장소를 다니고, 상대가 들어와 있으면 상대 캐릭터와 같은 장소에서 논다.
 * 상대가 없으면 상대 캐릭터는 제집에서 혼자 놀고 있다
 */
export const MeetPage = ({ me, startAt }: { me: IMe; startAt?: TVenueId }) => {
  usePageScrollLock();
  const petQuery = usePet();
  const pet = petQuery.data;
  const leave = goBackOr("/gifts/pet");
  const soundProps = usePetSound(me.quietMode ?? false);
  return (
    // 대화의 키보드가 올라오면 --kb만큼 줄여서 입력칸이 키보드 바로 위에 오고 두 캐릭터도 그 위에 남는다.
    <main {...soundProps} className="game-page relative mx-auto h-[calc(100dvh-var(--kb,0px))] max-w-3xl overflow-hidden bg-[#bfe0f6]">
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
  const topRowRef = useRef<HTMLDivElement>(null);
  const bottomRowRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<TMeetStage>(undefined);
  const coverRef = useCueCover(stageRef, canvasRef);
  const linkRef = useRef<TMeetLink>(undefined);
  const [hud, setHud] = useState<IMeetHud>({ venue: startAt, isSeated: false, isMateNear: false, isLinked: false });
  const [isTalking, setIsTalking] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  const [isDecorating, setIsDecorating] = useState(false);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [line, setLine] = useState("");
  const tray = useHudTray<TMeetTray>();
  const groupPress = useGroupPress();
  const isActive = useIsScreenActive();
  const isVisible = usePageVisible();
  const isOn = isActive && isVisible;
  const toast = useToast();
  const partnerName = me.partner?.nickname ?? "상대";
  const colors = useMemo(() => colorsOf(me.user, me.partner), [me.user, me.partner]);
  const [levelUp, setLevelUp] = useState<ILevelUp>();
  const care = useCarePetMutation({
    onLevelUp: level => {
      haptic("success");
      petSound.play("levelUp");
      setLevelUp({ level, key: Date.now() });
    },
  });
  const call = useCallMeetMutation();
  const weather = useMapWeather(undefined, undefined);
  const mine = pet.mine;
  const minigame = useMinigame({ stageRef, partnerName, isOn, onStale: () => linkRef.current?.flush() });
  const { board, invite } = minigame;
  const shooting = useShot();
  const closeCamera = () => {
    setIsCameraOpen(false);
    shooting.drop();
  };
  // 미니게임이 찍는 화면을 가려도 남기지 않은 사진이 있으면 들고 있다가, 접거나 끝내면 미리 보던 데로 돌아온다.
  const isShooting = isCameraOpen && !minigame.isOpen;
  if (isCameraOpen && minigame.isOpen && shooting.shot?.venue !== hud.venue) closeCamera();
  const finding = useFinding({ onShare: id => linkRef.current?.push({ k: "find", id }) });
  const keepsakes = useKeepsakes({ stageRef, venue: hud.venue, startAt });
  const garden = useGarden({ myId: me.user.id, stageRef, startAt });
  // 미니게임을 하거나 사진을 찍는 동안에는 그 화면이 자리를 쓰고, 접으면 열어 두었던 대화로 돌아온다.
  const isTalkOpen = isTalking && !minigame.isOpen && !isShooting;
  // 대화를 여는 동안에는 장면이 낮아서 카드가 캐릭터와 말풍선을 덮고, 찍는 동안에는 사진을 덮는다.
  const tasks = useMeetTasks({ stageRef, hud, finding, isCovered: !!levelUp || isTalkOpen || isShooting || keepsakes.isOpen || garden.isOpen || garden.isShowing || minigame.isEnding });
  const openToy = (toyId: string) => {
    if (toyId !== GARDEN.toy) return keepsakes.open(toyId);
    garden.open();
    // 물을 준 뒤에 배포로 오늘의 할 일이 바뀌어 텃밭이 나오면 더 줄 물이 없다. 이미 준 것으로 센다.
    if (garden.state?.watered.mine) tasks.tell({ kind: "toy", ...GARDEN });
  };
  const isKeyboardOpen = useKeyboardOpen();
  const talk = useMeetTalk({
    myId: me.user.id,
    isWatching: isTalkOpen && isOn,
    onSaid: ({ body }) => {
      haptic("light");
      stageRef.current?.say(bubbleTextOf(body));
    },
    onFailed: (error, body) => {
      haptic("error");
      toast(errorText(error), "error");
      setLine(prev => prev || body);
    },
  });

  const ours = useSharedRoom({
    onFailed: error => {
      haptic("error");
      toast(errorText(error), "error");
    },
  });
  const { room } = ours;

  const input = useMemo<IMeetInput>(
    () => ({
      me: withGender(sanitizeCharacter(mine?.character), mine?.gender),
      mate: withGender(sanitizeCharacter(pet.character), pet.gender),
      genders: { me: mine?.gender, mate: pet.gender },
      names: { me: mine?.name || me.user.nickname, mate: pet.name || partnerName },
      givesWay: !!me.partner && me.user.id > me.partner.id,
      homes: { mine: furnishedOf(sanitizeHome(mine?.home), mine?.homeItems), partner: furnishedOf(sanitizeHome(pet.home), pet.homeItems), ours: room },
      weather: { mine: weather?.mine, partner: weather?.partner },
      isLoaded: !!weather && !!ours.query.data,
    }),
    // 연인 키우기 정보는 다시 받을 때마다 새 객체라서, 그림에 쓰는 값이 바뀌었을 때만 장면을 다시 만든다.
    [JSON.stringify([mine?.character, mine?.gender, mine?.name, mine?.home, mine?.homeItems, pet.character, pet.gender, pet.name, pet.home, pet.homeItems, weather]), room, !!ours.query.data, me.user.id, me.user.nickname, me.partner?.id, partnerName],
  );

  const handlers = useRef({ care: care.mutate, onGame: minigame.receive, onSent: tasks.onSent, onMateDuo: tasks.onMateDuo, onUse: tasks.onUse, onMateFind: finding.showMate, onWrite: openToy });
  useLayoutEffect(() => {
    handlers.current = { care: care.mutate, onGame: minigame.receive, onSent: tasks.onSent, onMateDuo: tasks.onMateDuo, onUse: tasks.onUse, onMateFind: finding.showMate, onWrite: openToy };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const stage = createMeetStage(
      canvas,
      {
        onHud: setHud,
        onSend: event => {
          linkRef.current?.push(event);
          handlers.current.onSent(event);
        },
        onFlush: () => linkRef.current?.flush(),
        onCare: action => handlers.current.care({ action }),
        onHaptic: haptic,
        onMateDuo: name => handlers.current.onMateDuo(name),
        onUse: (...used) => handlers.current.onUse(...used),
        onMateFind: id => handlers.current.onMateFind(id),
        onWrite: toyId => handlers.current.onWrite(toyId),
      },
      startAt,
      reducesMotion(),
      !isForced2d,
    );
    stageRef.current = stage;
    const measure = () => stage.resize(canvas.clientWidth, canvas.clientHeight, { top: topRowRef.current!.offsetHeight, bottom: bottomRowRef.current!.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    observer.observe(bottomRowRef.current!);
    return () => {
      observer.disconnect();
      stage.destroy();
      stageRef.current = undefined;
    };
  }, [startAt]);

  useLayoutEffect(() => stageRef.current?.set(input), [input]);
  const gpuHostRef = useMeetGpu(stageRef, startAt);

  // 우리 방을 꾸미는 동안에는 꾸미기 화면이 덮고 있어서 그리지 않는다. 나간 것은 아니라서 소식은 계속 주고받는다.
  useEffect(() => stageRef.current?.setPaused(!isOn || isDecorating), [isOn, isDecorating]);

  const isBehind = useIsOverlayOpen();
  useEffect(() => stageRef.current?.setBehind(isBehind), [isBehind, startAt]);

  // 가려진 화면은 자리를 올리지 않고 나간 것으로 알린다. 돌아오면 다시 들어간다.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (!isOn) return;
    const link = openMeetLink(stage, raw => handlers.current.onGame(raw));
    linkRef.current = link;
    return () => {
      linkRef.current = undefined;
      link.close();
      stage.letGo();
    };
  }, [isOn]);

  const hasDock = !minigame.isOpen && !isTalkOpen && !isShooting;

  useLayoutEffect(() => {
    if (!isTalkOpen) return;
    const stage = stageRef.current;
    stage?.setClose(true);
    return () => stage?.setClose(false);
  }, [isTalkOpen]);

  // 꾸미는 사이에 상대가 받아서 게임이 시작되면 판이 꾸미기 화면에 가려진다.
  if (isDecorating && minigame.isOpen) setIsDecorating(false);

  const isCovered = isPicking || isChoosing || isDecorating || isBookOpen || keepsakes.isOpen || garden.isOpen || minigame.isOpen;
  const isSpotFree = !isTalking && !isShooting && !invite && !board && !finding.shown && !garden.harvested && !tasks.card;
  const isNoticeFree = isSpotFree && !tasks.notice;
  const stickHint = useStickHint(isSpotFree && !isCovered && !keepsakes.hasMail);
  // 펼쳐 둔 채 상대와 멀어지면 누를 것이 없어서 접는다.
  if (tray.open === "duo" && !hud.isMateNear) tray.close();
  const learnStick = useLatestRef(stickHint.learn);
  const steerByTouch = (dx: number, dy: number) => {
    stageRef.current?.steer(dx, dy);
    if (dx || dy) stickHint.learn();
  };
  // 펼친 묶음이 있을 때는 접기만 한다. 걷기까지 하면 상대 곁을 떠나서 같이 하기가 사라진다.
  const tapScene = (x: number, y: number) => (tray.open ? tray.close() : stageRef.current?.tap(x, y));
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
      if (length) learnStick.current();
    };
    const down = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTextField(document.activeElement)) return;
      if (KEY_DIRECTIONS[event.code]) {
        event.preventDefault();
        held.add(event.code);
        steer();
      } else if (event.code === "Space" && !event.repeat && !(document.activeElement instanceof HTMLButtonElement)) {
        event.preventDefault();
        // 찍는 동안에는 가까이 있는 것의 표시를 감춰서 무엇을 쓸지 알 수 없다.
        if (!isShooting) stageRef.current?.act();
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
  }, [isCovered, isOn, isShooting]);

  const callPartner = async () => {
    try {
      await call.mutateAsync(hud.venue);
      haptic("success");
      playMeetSound("call");
      toast(`${partnerName}님을 불렀어요`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "부르지 못했어요", "error");
    }
  };

  // 미니게임의 초대나 접어 둔 판이 있으면 그 아래에 띄워서 답하는 버튼을 가리지 않는다.
  const cardClass = (invite && !isTalkOpen) || board ? cx("top-[calc(max(0.75rem,env(safe-area-inset-top))+8rem)]", !isTalkOpen && "lying:top-[calc(max(0.75rem,env(safe-area-inset-top))+4.25rem)]") : "top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)]";

  const dock = {
    hud,
    partnerName,
    tray,
    onAct: () => {
      haptic("light");
      stageRef.current?.act();
    },
    onLink: () => stageRef.current?.link(),
    onDuo: (name: TDuo) => stageRef.current?.duo(name),
    onEmote: (name: TEmote) => stageRef.current?.emote(name),
    onCall: () => void callPartner(),
    isCalling: call.isPending,
    onFollow: () => {
      haptic("light");
      stageRef.current?.travel(hud.mateAt!);
    },
    unread: talk.unread,
    onTalk: () => {
      haptic("selection");
      setIsTalking(true);
    },
    onMinigame: () => {
      haptic("selection");
      setIsChoosing(true);
    },
  };

  return (
    <div className="flex h-full flex-col lying:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <canvas ref={canvasRef} aria-hidden className="absolute inset-0 size-full" />
        <div ref={gpuHostRef} aria-hidden className="pointer-events-none absolute inset-0" />
        {/* 위쪽과 아래쪽 버튼 줄이 차지하는 높이. 카메라가 캐릭터를 그 사이에 세운다. */}
        <div ref={topRowRef} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 box-content h-11 pt-[max(0.75rem,env(safe-area-inset-top))]" />
        {/* 펼친 판까지 더한 높이다. 눕힌 폰에서는 판이 버튼 옆에 펼쳐져서 더하지 않는다. */}
        <div ref={bottomRowRef} aria-hidden className={cx("pointer-events-none invisible absolute bottom-0 left-0 box-content pb-[max(0.75rem,env(safe-area-inset-bottom))]", tray.open ? "h-33 lying:h-14" : "h-14")} />
        {/* 장소를 옮기거나 대화처럼 아래 줄을 치우는 화면이 열리면 새로 만들어서, 대고 있던 손가락을 뗀 것으로 본다. */}
        <TouchStick key={`${hud.venue} ${hasDock}`} canSteer={!isCovered && !isShooting && isOn && !levelUp} onSteer={steerByTouch} onTap={tapScene} onGrab={tray.close} />
        <p className="sr-only">방향키나 W, A, S, D로 움직이고 스페이스로 가까이 있는 것을 써요.</p>

        {/* 키보드가 올라오면 장면이 낮아져서 말풍선이 이 버튼들 뒤로 들어간다. */}
        {!minigame.isOpen && !isShooting && !(isTalkOpen && isKeyboardOpen) && (
          <div {...groupPress} className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-1.5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] *:pointer-events-auto">
            <DoodleButton label="나가기" className="shrink-0" onClick={onLeave}>
              <DoorIcon className="size-8" />
            </DoodleButton>
            <button
              type="button"
              onClick={() => {
                haptic("selection");
                setIsPicking(true);
              }}
              className={cx("game-key flex h-11 min-w-0 items-center gap-1 rounded-full pr-4 pl-1.5 text-[0.95rem] font-bold", TAP_AREA)}
            >
              <MapIcon className="size-7 shrink-0" />
              <span className="truncate">{venueLabelOf(hud.venue, partnerName)}</span>
              {keepsakes.unread > 0 && (
                <>
                  <span className="sr-only">, 동네에 안 읽은 편지 있음</span>
                  <MailBadge className="absolute -top-1.5 -left-1" />
                </>
              )}
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <MeetCameraButton onOpen={() => setIsCameraOpen(true)} />
              {/* 우리 방에는 찾을 것이 없고, 꾸미기와 나란히 놓으면 장소 이름이 잘린다. */}
              {hud.venue !== "ourRoom" && (
                <DoodleButton
                  label="줍도감"
                  onClick={() => {
                    haptic("selection");
                    setIsBookOpen(true);
                  }}
                >
                  <FindBookIcon className="size-8" />
                </DoodleButton>
              )}
              {hud.venue === "ourRoom" && (
                <button
                  type="button"
                  onClick={() => {
                    haptic("selection");
                    ours.forget();
                    setIsTalking(false);
                    setIsDecorating(true);
                  }}
                  className={cx("game-key flex h-11 shrink-0 items-center gap-1 rounded-full pr-4 pl-1.5 text-[0.95rem] font-bold max-[359px]:pr-1.5", TAP_AREA)}
                >
                  <RoomIcon className="size-7 shrink-0" />
                  <span className="max-[359px]:sr-only">꾸미기</span>
                </button>
              )}
            </div>
          </div>
        )}

        {isShooting && <MeetCamera stageRef={stageRef} hud={hud} shooting={shooting} partnerName={partnerName} isTitleCovered={!!board && !invite} onClose={closeCamera} />}

        {invite && !minigame.isOpen ? (
          !isDecorating && !isTalkOpen && <MinigameInvite ref={coverRef} spot={isShooting ? "camera" : "scene"} game={invite} partnerName={partnerName} isPending={minigame.isPending} onAccept={() => void minigame.accept()} onQuit={() => void minigame.quit()} />
        ) : (
          board && !minigame.isOpen && <MinigameChip ref={coverRef} isShooting={isShooting} game={board} onOpen={minigame.unfold} />
        )}

        {finding.shown && !tasks.card && (
          <FindCard
            key={finding.shown.key}
            find={finding.shown}
            partnerName={partnerName}
            className={cardClass}
            onClose={finding.dismiss}
          />
        )}

        <MeetTaskOverlay tasks={tasks} noticeRef={coverRef} partnerName={partnerName} isLow={!minigame.isOpen && (!!invite || !!board)} isHigh={minigame.isOpen} isBusy={isTalking || isShooting || stickHint.isShown || !!invite || !!board || !!finding.shown || !!garden.harvested} />

        {stickHint.isShown && (
          <p className="pointer-events-none absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+4rem)] z-10 mx-auto w-fit lying:top-[calc(max(0.75rem,env(safe-area-inset-top))+0.25rem)] max-w-[calc(100%-1.5rem)] rounded-full bg-[#4a3a34]/80 px-4 py-2 text-center text-[0.82rem] text-balance break-keep text-white">
            화면을 누른 채 끌면 걸어요. 가고 싶은 곳을 톡 눌러도 돼요
          </p>
        )}

        <KeepsakeLayer keepsakes={keepsakes} partnerName={partnerName} canNotify={isNoticeFree} />
        <GardenLayer garden={garden} partnerName={partnerName} cardClass={cardClass} isBusy={!!finding.shown || isShooting} />

        {hasDock && <MeetDock {...dock} />}
      </div>

      {board && minigame.isOpen && (
        <MinigamePanel
          key={board.id}
          game={board}
          rev={minigame.rev}
          invite={invite}
          names={input.names}
          specs={{ me: input.me, mate: input.mate }}
          isMateIn={hud.mateAt !== undefined}
          isPending={minigame.isPending}
          onPlace={at => void minigame.place(at)}
          onAgain={() => void minigame.again()}
          onAccept={() => void minigame.accept()}
          onFold={minigame.fold}
          onClose={minigame.dismiss}
          onQuit={() => void minigame.quit()}
        />
      )}

      {isTalkOpen && (
        <TalkPanel
          talk={talk}
          myId={me.user.id}
          colors={colors}
          partnerName={partnerName}
          mate={{ name: input.names.mate, spec: input.mate }}
          isMateIn={hud.mateAt !== undefined}
          // 대화를 여는 동안에는 장면이 낮아서 초대 카드가 캐릭터의 얼굴을 가린다.
          notice={invite && !minigame.isOpen && <MinigameInvite spot="talk" game={invite} partnerName={partnerName} isPending={minigame.isPending} onAccept={() => void minigame.accept()} onQuit={() => void minigame.quit()} />}
          line={line}
          onLine={setLine}
          onClose={() => setIsTalking(false)}
        />
      )}

      {levelUp && <LevelUpSplash key={levelUp.key} level={levelUp.level} onClose={() => setLevelUp(undefined)} />}

      {isChoosing && (
        <MinigameSheet
          partnerName={partnerName}
          isMateIn={hud.mateAt !== undefined}
          isCalling={call.isPending}
          onPick={kind => {
            haptic("light");
            void (hud.mateAt === undefined ? minigame.playAlone : minigame.ask)(kind);
          }}
          onCall={() => void callPartner()}
          onClose={() => setIsChoosing(false)}
        />
      )}

      {isDecorating && (
        <RoomEditor
          label="우리 방 꾸미기"
          plan={OUR_ROOM}
          room={room}
          edit={ours.edit}
          undo={ours.undo}
          canUndo={ours.canUndo}
          loading={ours.query.data ? undefined : ours.query}
          sky={weather?.mine}
          isOn={isOn}
          idOf={newId}
          done={
            <button autoFocus={IS_FINE_POINTER} type="button" onClick={() => setIsDecorating(false)} className="game-key ml-auto h-11 shrink-0 rounded-full px-5.5 text-[1rem] font-bold outline-offset-2 [--key:#ffb65c]">
              완료
            </button>
          }
          onShop={pet.shop && (() => navigate("/gifts/pet?tab=shop"))}
          onEscape={() => setIsDecorating(false)}
        />
      )}
      {isDecorating && invite && (
        // 꾸미기 화면이 장면의 초대 카드를 덮어서, 꾸미는 동안에는 그 위에 띄운다.
        <div className="pointer-events-none absolute inset-0 z-40 *:pointer-events-auto lying:right-72">
          <MinigameInvite spot="room" game={invite} partnerName={partnerName} isPending={minigame.isPending} onAccept={() => void minigame.accept()} onQuit={() => void minigame.quit()} />
        </div>
      )}

      {isBookOpen && <FindSheet here={hud.venue} partnerName={partnerName} onGo={id => (id === hud.venue ? stageRef.current?.guideTo(findKindAt(id)?.toys ?? []) : stageRef.current?.travel(id))} onClose={() => setIsBookOpen(false)} />}

      {isPicking && (
        <VenueSheet
          me={{ at: hud.venue, name: input.names.me, spec: input.me, color: colors.mine }}
          // 상대가 들어와 있지 않으면 상대 캐릭터는 제집에 있다.
          mate={{ at: hud.mateAt ?? "partnerHome", name: input.names.mate, spec: input.mate, color: colors.partner }}
          partnerName={partnerName}
          homes={input.homes}
          hasMail={keepsakes.unread > 0}
          garden={garden.state}
          isNight={!!weather?.mine?.night}
          onPick={id => stageRef.current?.travel(id)}
          onClose={() => setIsPicking(false)}
        />
      )}
    </div>
  );
};
