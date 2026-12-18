import { useRef, useState, type PointerEvent } from "react";
import type { TDevKey } from "@/shared/api/client";
import type { IWeather, TWeatherKind } from "@/features/map/api";
import { setDevWeather, useDevWeather } from "@/features/map/devWeather";
import { DEV_POKE_EVENT } from "@/features/poke/pokeShake";
import { DEV_SUPER_POKE_EVENT, SUPER_POKE_MAX } from "@/features/poke/superPoke";
import { useHoldRepeat } from "@/shared/hooks/useHoldRepeat";
import { cx } from "@/shared/ui/ui";

/** 비로그인은 로그아웃해서 로그인 화면을 본다 */
export type TDevMode = TDevKey | "guest";

const MODES: { id: TDevMode; label: string; color: string }[] = [
  { id: "male", label: "남자 모드", color: "var(--color-male)" },
  { id: "female", label: "여자 모드", color: "var(--color-female)" },
  { id: "solo1", label: "새 사람 1 (상대 없음)", color: "#6f9a74" },
  { id: "solo2", label: "새 사람 2 (상대 없음)", color: "#c58b4b" },
  { id: "guest", label: "비로그인", color: "var(--color-muted)" },
];

interface IDevModeFabProps {
  current?: TDevMode;
  onSelect: (mode: TDevMode) => Promise<void>;
  /** 아래에 깔린 막대 수. 웹 하단 앱바와 채팅 입력칸이 있으면 그만큼 위로 올린다 */
  raise: number;
}

// 서버가 한 번에 받는 찌르기 수(pokesPerRequestMax)와 맞춘다.
const POKE_MAX = 200;

const receivePoke = (count: number) => window.dispatchEvent(new CustomEvent(DEV_POKE_EVENT, { detail: count }));

/** 상대가 찌른 것처럼 받는다. 누르면 1번이고, 꾹 누르고 있는 동안 횟수가 올라가다가 떼면 그 횟수로 받는다 */
const ReceivePokeButton = () => {
  const [count, setCount] = useState(0);
  const countRef = useRef(0);
  const setBoth = (next: number) => {
    countRef.current = next;
    setCount(next);
  };
  // 누르는 순간 1로 시작하니 꾹 누르기는 두 번째부터 센다.
  const hold = useHoldRepeat(() => setBoth(countRef.current + 1), 1, POKE_MAX);
  const letGo = (handler: () => void, sends: boolean) => () => {
    handler();
    if (sends && countRef.current > 0) receivePoke(countRef.current);
    setBoth(0);
  };

  return (
    <button
      type="button"
      ref={hold.ref}
      {...hold.handlers}
      onPointerDown={(event: PointerEvent) => {
        hold.handlers.onPointerDown(event);
        if (event.button === 0) setBoth(1);
      }}
      onPointerUp={letGo(hold.handlers.onPointerUp, true)}
      // 버튼 밖으로 손가락이 나가면 보내지 않고 그만둔다.
      onPointerLeave={letGo(hold.handlers.onPointerLeave, false)}
      onPointerCancel={letGo(hold.handlers.onPointerCancel, false)}
      // 키보드(Enter, Space)로 누를 때만 detail이 0이다. 포인터는 pointerup에서 이미 보냈다.
      onClick={event => {
        hold.consumeClick();
        if (event.detail === 0) receivePoke(1);
      }}
      className="flex h-9 shrink-0 touch-none items-center rounded-xl px-3 tabular-nums select-none hover:bg-paper active:bg-paper [-webkit-touch-callout:none]"
    >
      {count > 0 ? `${count}번 찔리는 중` : "찌르기 받기"}
    </button>
  );
};

/** 상대가 슈퍼 찌르기를 가득 채워 보낸 것처럼 받는다. 5초 동안 가장 세게 흔들린다 */
const ReceiveSuperPokeButton = () => (
  <button
    type="button"
    onClick={() => window.dispatchEvent(new CustomEvent(DEV_SUPER_POKE_EVENT, { detail: SUPER_POKE_MAX }))}
    className="flex h-9 shrink-0 items-center rounded-xl px-3 tabular-nums hover:bg-paper active:bg-paper"
  >
    슈퍼 찌르기 {SUPER_POKE_MAX}번 받기
  </button>
);

const SECTION_TITLE = "px-2 pt-1 pb-0.5 text-[11px] font-semibold text-muted";
const CHIP = "h-8 rounded-full border px-2.5 text-[12px]";
const chipClass = (isOn: boolean) => cx(CHIP, isOn ? "border-ink bg-ink font-semibold text-paper" : "border-line hover:bg-paper");

const WEATHER_KINDS: { kind: TWeatherKind; label: string; tempC: number }[] = [
  { kind: "clear", label: "맑음", tempC: 18 },
  { kind: "partly", label: "구름 조금", tempC: 15 },
  { kind: "cloudy", label: "흐림", tempC: 10 },
  { kind: "rain", label: "비", tempC: 8 },
  { kind: "snow", label: "눈", tempC: -3 },
];

/** 지도 날씨 딱지와 연인 키우기 창밖에 보일 날씨를 고른다. 실제 날씨를 고르면 서버 날씨로 돌아간다 */
const WeatherPicker = () => {
  const weather = useDevWeather();
  const update = (patch: Partial<IWeather>) => weather && setDevWeather({ ...weather, ...patch });
  return (
    <>
      <p className={SECTION_TITLE}>날씨</p>
      <div className="flex flex-wrap gap-1 px-1.5 pb-1">
        <button type="button" onClick={() => setDevWeather(undefined)} className={chipClass(!weather)}>
          실제 날씨
        </button>
        {WEATHER_KINDS.map(({ kind, label, tempC }) => (
          <button
            key={kind}
            type="button"
            onClick={() => setDevWeather({ kind, tempC: weather?.tempC ?? tempC, night: weather?.night ?? false })}
            className={chipClass(weather?.kind === kind)}
          >
            {label}
          </button>
        ))}
      </div>
      {weather && (
        <>
          <div className="flex gap-1 px-1.5 pb-1">
            <button type="button" onClick={() => update({ night: false })} className={chipClass(!weather.night)}>
              낮
            </button>
            <button type="button" onClick={() => update({ night: true })} className={chipClass(weather.night)}>
              밤
            </button>
          </div>
          <label className="flex h-9 shrink-0 items-center gap-2 px-2 text-[12px]">
            기온
            <input
              type="range"
              min={-20}
              max={35}
              value={weather.tempC}
              onChange={event => update({ tempC: Number(event.target.value) })}
              className="min-w-0 flex-1 accent-ink"
            />
            <span className="w-8 text-right tabular-nums">{weather.tempC}°</span>
          </label>
        </>
      )}
    </>
  );
};

/** 테스트용. 서버가 DEV_LOGIN을 켰을 때만 보인다. 남자, 여자 더미 사용자와 비로그인을 오가고, 상대가 있으면 찌르기를 받아 보거나 날씨를 바꿔 본다 */
export const DevModeFab = ({ current, onSelect, raise }: IDevModeFabProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const active = MODES.find(({ id }) => id === current);

  return (
    <div
      className={cx(
        "fixed right-4 z-40 flex flex-col items-end gap-2 font-sans text-[14px] select-none",
        raise === 0 && "bottom-[max(1rem,env(safe-area-inset-bottom))]",
        raise === 1 && "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
        raise >= 2 && "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      {isOpen && (
        <div className="flex max-h-[70dvh] w-60 flex-col gap-0.5 overflow-y-auto rounded-2xl border border-line bg-card p-1.5 shadow-lg shadow-ink/10">
          <p className={SECTION_TITLE}>보는 사람</p>
          {MODES.map(({ id, label, color }) => (
            <button
              key={id}
              type="button"
              disabled={isSwitching}
              onClick={() => {
                setIsSwitching(true);
                onSelect(id).finally(() => {
                  setIsSwitching(false);
                  setIsOpen(false);
                });
              }}
              className={cx("flex h-9 shrink-0 items-center gap-2 rounded-xl px-3", id === current ? "bg-paper font-semibold" : "hover:bg-paper")}
            >
              <span className="size-2.5 rounded-full" style={{ background: color }} />
              {label}
            </button>
          ))}
          {(current === "male" || current === "female") && (
            <>
              <p className={SECTION_TITLE}>상대가 한 일</p>
              <ReceivePokeButton />
              <ReceiveSuperPokeButton />
              <WeatherPicker />
            </>
          )}
        </div>
      )}
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className="flex h-11 items-center gap-2 rounded-full bg-ink px-4 text-[13px] font-semibold text-paper shadow-lg shadow-ink/20"
      >
        <span className="size-2.5 rounded-full" style={{ background: active?.color ?? "var(--color-muted)" }} />
        {isSwitching ? "바꾸는 중" : (active?.label ?? "테스트 모드")}
      </button>
    </div>
  );
};
