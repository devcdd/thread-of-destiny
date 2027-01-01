import { useEffect, useRef, useState } from "react";
import { useIsScreenActive } from "@/app/screenStack";
import { useMe } from "@/features/account/queries";
import { useMapWeather } from "@/features/map/queries";
import type { IPet } from "@/features/pet/api";
import { moodInfoOf } from "@/features/pet/mood";
import { careCueOf, careGreetingsOf, careTalkOf, mineGreetingsOf, mineTalkOf, pickLine, type IMineContext } from "@/features/pet/petLines";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { usePageVisible } from "@/shared/hooks/usePageVisible";
import { useIsOverlayOpen } from "@/shared/ui/ui";

// 말풍선이 모자를 가려서, 돌보기 반응이 아닌 평소 말은 잠깐만 보여 준다.
export const AMBIENT_BUBBLE_MS = 3000;

/** 가만히 둔 캐릭터가 말을 거는 사이 */
const QUIET_MS = { min: 25_000, max: 40_000 };
const quietMs = () => QUIET_MS.min + Math.random() * (QUIET_MS.max - QUIET_MS.min);

const SILENT: string[] = [];

// 화면을 나갔다 들어와도 방금 한 말로 맞지 않게 화면 밖에 둔다.
let said: string[] = [];
const sayOf = (groups: string[][]) => {
  const line = pickLine(groups, said);
  if (line === undefined) return [];
  said = [...said.filter(each => each !== line), line];
  return [line];
};

interface IIdleTalk {
  /** 상황에 정해진 말. 하나를 골라서, 들어왔을 때와 첫 말이 바뀔 때마다 한다 */
  cue?: string[];
  /** 돌보기 반응이나 다른 말이 떠 있다. 하던 말은 그만두고, 정해진 말은 끝난 뒤에 한다 */
  isBusy?: boolean;
  /** 가만히 두면 말을 건다 */
  canChat: boolean;
  greet: () => string[][];
  chat: (said: string[]) => string[][];
}

/** 캐릭터가 지금 하는 평소 말. 들어오면 cue나 인사를 하고, 가만히 두면 가끔 다른 말을 한다. 창이 열려 있거나 화면이 가려진 동안에는 시작하지 않는다 */
const useIdleTalk = ({ cue, isBusy = false, canChat, greet, chat }: IIdleTalk) => {
  // 앞의 것부터 하나씩 말한다.
  const [lines, setLines] = useState(SILENT);
  const isActive = useIsScreenActive();
  const isPageVisible = usePageVisible();
  const isCovered = useIsOverlayOpen();
  const isShown = isActive && isPageVisible && !isCovered;
  const talkRef = useLatestRef({ cue, greet, chat });
  const cueKey = cue?.[0] ?? "";
  const heardRef = useRef<string>(undefined);

  useEffect(() => {
    if (isBusy) {
      setLines(SILENT);
      // 배고프던 캐릭터가 밥을 먹은 것처럼 반응이 이미 답이 됐다.
      if (!cueKey) heardRef.current = cueKey;
      return;
    }
    if (!isShown || heardRef.current === cueKey) return;
    const isFirst = heardRef.current === undefined;
    heardRef.current = cueKey;
    const { cue, greet, chat } = talkRef.current;
    const opening = cue ? sayOf([cue]) : isFirst ? [] : sayOf(chat(said));
    setLines([...opening, ...(isFirst ? sayOf(greet()) : [])]);
  }, [cueKey, isBusy, isShown]);

  useEffect(() => {
    if (lines.length === 0) return;
    const timer = setTimeout(() => setLines(lines.slice(1)), AMBIENT_BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [lines]);

  const isQuiet = canChat && isShown && !isBusy && lines.length === 0;
  useEffect(() => {
    if (!isQuiet) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setLines(sayOf(talkRef.current.chat(said))), quietMs());
    };
    wait();
    // 캐릭터를 들거나 방을 끄는 동안에는 말을 걸지 않는다.
    window.addEventListener("pointerdown", wait);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", wait);
    };
  }, [isQuiet]);

  return lines[0];
};

/** 내가 돌보는 상대 캐릭터의 평소 말. override는 외형이나 상점처럼 돌보기가 아닌 화면에서 대신 하는 말이다 */
export const useCareTalk = (pet: IPet, { override, isBusy, canChat }: { override?: string; isBusy: boolean; canChat: boolean }) => {
  const me = useMe().data;
  const weather = useMapWeather(undefined, undefined);
  const state = { stats: pet.stats, mood: moodInfoOf(pet.mood?.mood), history: pet.history };
  const contextOf = () => ({
    ...state,
    now: new Date(),
    outside: weather?.partner,
    myWeather: weather?.mine,
    fever: pet.affection?.fever,
    level: pet.affection?.level,
    startedOn: me?.couple?.startedOn,
    myName: me?.user.nickname,
    partnerName: me?.partner?.nickname,
  });
  return useIdleTalk({
    cue: override ? [override] : careCueOf(state),
    isBusy,
    canChat,
    greet: () => (override ? [] : careGreetingsOf(contextOf())),
    chat: said => careTalkOf(contextOf(), said),
  });
};

/** 상대가 돌보는 내 캐릭터의 평소 말 */
export const useMineTalk = (state: Omit<IMineContext, "now" | "outside">, { cue, canChat }: { cue?: string; canChat: boolean }) => {
  const weather = useMapWeather(undefined, undefined);
  const contextOf = () => ({ ...state, now: new Date(), outside: weather?.mine });
  return useIdleTalk({ cue: cue ? [cue] : undefined, canChat, greet: () => mineGreetingsOf(contextOf()), chat: said => mineTalkOf(contextOf(), said) });
};
