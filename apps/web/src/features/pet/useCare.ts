import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api/client";
import { useDebouncedFlush } from "@/shared/hooks/useDebouncedFlush";
import { useNow } from "@/shared/hooks/useNow";
import { haptic } from "@/shared/lib/haptics";
import { useToast } from "@/shared/ui/Toast";
import type { IPet, TPetAction } from "./api";
import type { IActionInfo } from "./careActions";
import { addToBatch, RAPID_ACTIONS, RAPID_DEBOUNCE_MS, type ICareBatch } from "./careBatch";
import { GAIN_LEAVE_MS, raiseOf, withGain, withOwed, type ICareGain, type TOwed } from "./careGain";
import { gainOf, waitLeftOf } from "./careRules";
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

  useEffect(
    () => () => {
      clearTimeout(timerRef.current);
      clearTimeout(gainTimerRef.current);
    },
    [],
  );

  const showGain = (action: TPetAction, rise: { amount?: number; xp?: number }) => {
    if (!rise.amount && !rise.xp) return;
    setGain(prev => withGain(prev, action, rise, Date.now()));
    clearTimeout(gainTimerRef.current);
    gainTimerRef.current = setTimeout(() => {
      setGain(prev => prev && { ...prev, isLeaving: true });
      gainTimerRef.current = setTimeout(() => setGain(undefined), GAIN_LEAVE_MS);
    }, rise.xp ? XP_HOLD_MS : GAIN_HOLD_MS);
  };
  const clearGain = () => {
    clearTimeout(gainTimerRef.current);
    setGain(undefined);
  };

  const carePetMutation = useCarePetMutation({
    onLevelUp: level => {
      haptic("success");
      petSound.play("levelUp");
      onLevelUp(level);
    },
    onXp: (action, xp) => showGain(action, { xp }),
  });
  /** 한 번 눌러 오르는 만큼을 바로 띄운다. 게이지 줄은 서버가 답해야 차지만, 누른 손에는 바로 답해야 한다 */
  const raise = (action: TPetAction) => {
    const amount = raiseOf(action, pet.stats, owedRef.current);
    owedRef.current = withOwed(owedRef.current, action, amount);
    showGain(action, { amount });
    return amount;
  };
  const sendCare = async (action: TPetAction, raised: number, count = 1) => {
    try {
      await carePetMutation.mutateAsync({ action, count });
    } catch (error) {
      clearGain();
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
      // 기다림 없는 돌보기는 누를 때마다 바로 반응하고, 서버에는 손을 멈춘 뒤 모아서 한 번만 보낸다.
      haptic("light");
      petSound.play(info.sound, reaction?.count ?? 0);
      setBusyLine(undefined);
      const pose = pickPose(info);
      const line = pick(info.lines);
      setReaction(prev => ({ info, pose, line, key: Date.now(), count: (prev?.info.action === info.action ? prev.count : 0) + 1 }));
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setReaction(undefined), info.ms);
      const { flushed, batch, isFull } = addToBatch(batchRef.current, info.action, raise(info.action));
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
    try {
      await sendCare(info.action, raise(info.action));
    } catch (error) {
      clearTimeout(timerRef.current);
      setReaction(undefined);
      if (error instanceof ApiError && error.status === 409) say(error.message);
      else toast(error instanceof Error ? error.message : "돌보지 못했어요", "error");
    }
  };

  /** 재생 중인 반응과 하던 말을 바로 끝낸다 */
  const clear = () => {
    clearTimeout(timerRef.current);
    setReaction(undefined);
    setBusyLine(undefined);
    clearGain();
  };

  return { reaction, gain, busyLine, waitOf, say, react, care, clear };
};
