import { useEffect, useRef, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { ApiError } from "@/shared/api/client";
import { useDebouncedFlush } from "@/shared/hooks/useDebouncedFlush";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { useNow } from "@/shared/hooks/useNow";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import type { IPet, TPetAction } from "./api";
import type { IActionInfo } from "./careActions";
import { addToBatch, RAPID_ACTIONS, RAPID_DEBOUNCE_MS, type ICareBatch } from "./careBatch";
import { GAIN_LEAVE_MS, heldStats, raiseOf, withGain, withOwed, type ICareGain, type IHeldGauge, type TOwed } from "./careGain";
import { effectAtOf } from "./careRoutines";
import { CARE_RULES, gainOf, waitLeftOf } from "./careRules";
import { holdGain, holdLevelUp, takeLevelUp, useWaitingLevelUp } from "./levelUps";
import { useCarePetMutation } from "./mutations";
import type { ICharacterSpec } from "./parts.js";
import { petSound } from "./sound/player";

/** 재생 중인 돌보기 반응 */
export interface IReaction {
  info: IActionInfo;
  pose: Partial<ICharacterSpec>;
  line: string;
  key: number;
  /** 반응이 끝나기 전에 이어서 누른 횟수 */
  count: number;
}

/** 누른 뒤 수치를 띄워 두는 시간. 연타를 모아 보내고 받은 애정이 떠 있는 동안 붙게 RAPID_DEBOUNCE_MS보다 넉넉히 길다 */
const GAIN_HOLD_MS = 1500;
/** 애정까지 붙은 뒤에 읽을 시간 */
const XP_HOLD_MS = 1000;
/** 반응이 끝나고 기지개나 하품 같은 끝맺음까지 본 뒤에 레벨 축하를 띄운다 */
const LEVEL_UP_DELAY_MS = 1700;

export const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]!;

// 같은 음식이 두 번 연달아 나오지 않게 행동마다 직전 것을 빼고 고른다.
const lastPoses = new Map<TPetAction, Partial<ICharacterSpec>>();
const pickPose = (info: IActionInfo) => {
  const pose = pick(info.poses.length > 1 ? info.poses.filter(item => item !== lastPoses.get(info.action)) : info.poses);
  lastPoses.set(info.action, pose);
  return pose;
};

/**
 * 돌보기를 눌렀을 때 캐릭터가 보이는 반응과 서버에 보내는 일. loadedAt은 pet을 받은 시각이다. 서버가 준 남은 초를 이 시각부터 화면에서 센다.
 * busyLine은 돌볼 수 없을 때처럼 반응 없이 잠깐 하는 말이다
 */
export const useCare = ({ pet, loadedAt, onLevelUp }: { pet: IPet; loadedAt: number; onLevelUp: (level: number) => void }) => {
  const toast = useToast();
  const [reaction, setReaction] = useState<IReaction>();
  const [busyLine, setBusyLine] = useState<string>();
  const now = useNow();
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const batchRef = useRef<ICareBatch>(undefined);
  const [gain, setGain] = useState<ICareGain>();
  const gainTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const owedRef = useRef<TOwed>({});
  const [held, setHeld] = useState<IHeldGauge>();
  /** 지금 반응의 차례. 늦게 온 실패가 그 뒤에 시작한 반응을 끊지 않게 견준다 */
  const turnRef = useRef(0);
  /** 다른 화면으로 옮긴 뒤에 온 수치를 그 화면의 캐릭터 위에 띄우지 않는다 */
  const isClearedRef = useRef(false);
  const gainActionRef = useRef<TPetAction>(undefined);
  const effectRef = useRef<{ action: TPetAction; xp: number; timer: ReturnType<typeof setTimeout> }>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
      clearTimeout(gainTimerRef.current);
      clearTimeout(effectRef.current?.timer);
      holdGain(false);
    },
    [],
  );

  const showGain = (action: TPetAction, rise: { amount?: number; xp?: number }) => {
    if (isClearedRef.current || (!rise.amount && !rise.xp)) return;
    gainActionRef.current = action;
    setGain(prev => withGain(prev, action, rise, Date.now()));
    clearTimeout(gainTimerRef.current);
    gainTimerRef.current = setTimeout(() => {
      setGain(prev => prev && { ...prev, isLeaving: true });
      gainTimerRef.current = setTimeout(() => setGain(undefined), GAIN_LEAVE_MS);
    }, rise.xp && !rise.amount ? XP_HOLD_MS : GAIN_HOLD_MS);
  };
  const clearGain = () => {
    clearTimeout(gainTimerRef.current);
    setGain(undefined);
  };

  /** 붙들어 둔 게이지를 놓아서 실제 값을 보인다 */
  const release = () => {
    clearTimeout(effectRef.current?.timer);
    effectRef.current = undefined;
    setHeld(undefined);
    holdGain(false);
  };
  /** 안무에서 효과가 나는 때까지 오른 수치와 게이지를 미룬다. 서버에는 이미 보냈다 */
  const showAtEffect = (info: IActionInfo, amount: number) => {
    const { action } = info;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { gauge } = CARE_RULES[action];
    release();
    holdGain(true);
    setHeld({ gauge, value: pet.stats[gauge] });
    const timer = setTimeout(
      () => {
        const xp = effectRef.current?.xp ?? 0;
        release();
        showGain(action, { amount, xp });
      },
      effectAtOf(action, info.ms / 1000, pet.stats, isStill) * 1000,
    );
    effectRef.current = { action, xp: 0, timer };
  };

  const carePetMutation = useCarePetMutation({
    onLevelUp: holdLevelUp,
    onXp: (action, xp) => {
      if (effectRef.current?.action === action) effectRef.current.xp += xp;
      else showGain(action, { xp });
    },
  });
  const waitingLevel = useWaitingLevelUp();
  const isActive = useIsScreenActive();
  const celebrateRef = useLatestRef((level: number) => {
    // 로그아웃하고 다른 사람으로 들어온 사이에 남은 레벨은 버린다.
    if (level !== pet.affection?.level) return;
    haptic("success");
    petSound.play("levelUp");
    onLevelUp(level);
  });
  useEffect(() => {
    if (waitingLevel === undefined || reaction || !isActive) return;
    const timer = setTimeout(() => {
      const level = takeLevelUp();
      if (level !== undefined) celebrateRef.current(level);
    }, LEVEL_UP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [waitingLevel, reaction, isActive, celebrateRef]);

  /** 한 번 눌러 오르는 양을 셈해 둔다 */
  const raise = (action: TPetAction) => {
    const amount = raiseOf(action, pet.stats, owedRef.current);
    owedRef.current = withOwed(owedRef.current, action, amount);
    return amount;
  };
  const sendCare = async (action: TPetAction, raised: number, count = 1) => {
    try {
      await carePetMutation.mutateAsync({ action, count });
    } catch (error) {
      if (effectRef.current?.action === action) release();
      if (gainActionRef.current === action) clearGain();
      throw error;
    } finally {
      owedRef.current = withOwed(owedRef.current, action, -raised);
    }
  };

  // 연타를 모으는 중에 화면을 떠나도 센 만큼은 보낸다.
  const { schedule: scheduleRapid, flushNow: flushRapid } = useDebouncedFlush(() => {
    const batch = batchRef.current;
    batchRef.current = undefined;
    if (!batch) return;
    sendCare(batch.action, batch.raised, batch.count).catch((error: unknown) => toast(error instanceof Error ? error.message : "돌보지 못했어요", "error"));
  }, RAPID_DEBOUNCE_MS);

  const waitOf = (action: TPetAction) => waitLeftOf(pet.waitSeconds[action], loadedAt, now);

  const say = (line: string, ms = 1800) => {
    setBusyLine(line);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setBusyLine(undefined), ms);
  };

  /** 서버에 보내지 않고 반응만 재생한다 */
  const react = (info: IActionInfo) => {
    turnRef.current += 1;
    isClearedRef.current = false;
    haptic("light");
    petSound.play(info.sound);
    setBusyLine(undefined);
    setReaction({
      info,
      pose: pickPose(info),
      line: pick(info.lines),
      key: Date.now(),
      count: 1,
    });
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setReaction(undefined), info.ms);
  };

  const care = async (info: IActionInfo) => {
    // 반응이 재생되는 동안에는 다른 돌보기를 받지 않는다. 연타하는 돌보기는 같은 버튼만 계속 누를 수 있다.
    if (reaction && reaction.info.action !== info.action) return;
    if (RAPID_ACTIONS.has(info.action)) {
      turnRef.current += 1;
      isClearedRef.current = false;
      // 기다림 없는 돌보기는 누를 때마다 바로 반응하고, 서버에는 손을 멈춘 뒤 모아서 한 번만 보낸다.
      haptic("light");
      petSound.play(info.sound, reaction?.count ?? 0);
      setBusyLine(undefined);
      const pose = pickPose(info);
      const line = pick(info.lines);
      setReaction(prev => ({ info, pose, line, key: Date.now(), count: (prev?.info.action === info.action ? prev.count : 0) + 1 }));
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setReaction(undefined), info.ms);
      const amount = raise(info.action);
      showGain(info.action, { amount });
      const { flushed, batch, isFull } = addToBatch(batchRef.current, info.action, amount);
      if (flushed) flushRapid();
      batchRef.current = batch;
      if (isFull) flushRapid();
      else scheduleRapid();
      return;
    }
    if (reaction) return;
    // 개발 모드에서는 남은 시간이 보이거나 게이지가 가득 차도 바로 다시 돌볼 수 있다.
    const refusal = waitOf(info.action) > 0 ? info.busy : gainOf(info.action, pet.stats) === 0 ? info.full : undefined;
    if (refusal && !pet.devMode) {
      haptic("warning");
      petSound.play("tap");
      say(refusal);
      return;
    }
    react(info);
    const turn = turnRef.current;
    const amount = raise(info.action);
    showAtEffect(info, amount);
    try {
      await sendCare(info.action, amount);
    } catch (error) {
      const isMine = turn === turnRef.current;
      if (isMine) {
        clearTimeout(timerRef.current);
        setReaction(undefined);
      }
      if (isMine && error instanceof ApiError && error.status === 409) say(error.message);
      else toast(error instanceof Error ? error.message : "돌보지 못했어요", "error");
    }
  };

  /** 재생 중인 반응과 하던 말을 바로 끝낸다 */
  const clear = () => {
    turnRef.current += 1;
    isClearedRef.current = true;
    clearTimeout(timerRef.current);
    setReaction(undefined);
    setBusyLine(undefined);
    release();
    clearGain();
  };

  return { reaction, gain, stats: heldStats(pet.stats, held), busyLine, waitOf, say, react, care, clear };
};
