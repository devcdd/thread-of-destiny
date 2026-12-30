import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { TDevKey } from "@/shared/api/client";
import type { IWeather, TWeatherKind } from "@/features/map/api";
import { setDevWeather, useDevWeather } from "@/features/map/devWeather";
import { DEV_POKE_EVENT } from "@/features/poke/pokeShake";
import { DEV_SUPER_POKE_EVENT, SUPER_POKE_MAX } from "@/features/poke/superPoke";
import { useHoldRepeat } from "@/shared/hooks/useHoldRepeat";
import { isTextField } from "@/shared/lib/keyboard";
import { cx } from "@/shared/ui/ui";

/** 비로그인은 로그아웃해서 로그인 화면을 본다 */
export type TDevMode = TDevKey | "guest";

/** short는 떠 있는 버튼에 쓰는 이름이다. 화면을 덜 가리게 짧게 둔다 */
const MODES: { id: TDevMode; label: string; short: string; color: string }[] = [
  { id: "male", label: "남자 모드", short: "남자", color: "var(--color-male)" },
  { id: "female", label: "여자 모드", short: "여자", color: "var(--color-female)" },
  { id: "solo1", label: "새 사람 1 (상대 없음)", short: "새 사람 1", color: "#6f9a74" },
  { id: "solo2", label: "새 사람 2 (상대 없음)", short: "새 사람 2", color: "#c58b4b" },
  { id: "guest", label: "비로그인", short: "비로그인", color: "var(--color-muted)" },
];

interface IDevModeFabProps {
  current?: TDevMode;
  onSelect: (mode: TDevMode) => Promise<void>;
  /** 1이면 웹 하단 앱바나 채팅 입력칸 위로 올린다 */
  raise: 0 | 1;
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
      className={cx(
        "relative flex h-14 min-w-0 flex-1 touch-none flex-col items-start justify-center overflow-hidden rounded-xl border px-3 text-left select-none [-webkit-touch-callout:none]",
        count > 0 ? "border-ink" : "border-line hover:bg-paper",
      )}
    >
      {/* 꾹 누른 만큼 바탕이 차올라서 한 번에 보낼 수 있는 POKE_MAX까지 얼마나 남았는지 보인다. */}
      <span aria-hidden className="absolute inset-y-0 left-0 bg-ink/8 transition-[width] duration-75" style={{ width: `${(count / POKE_MAX) * 100}%` }} />
      <span className="relative font-semibold tabular-nums">{count > 0 ? `${count}번` : "찌르기"}</span>
      <span className="relative text-[11px] text-muted">{count > 0 ? "떼면 받아요" : "꾹 누르면 여러 번"}</span>
    </button>
  );
};

/** 상대가 슈퍼 찌르기를 가득 채워 보낸 것처럼 받는다. 5초 동안 가장 세게 흔들린다 */
const ReceiveSuperPokeButton = () => (
  <button
    type="button"
    onClick={() => window.dispatchEvent(new CustomEvent(DEV_SUPER_POKE_EVENT, { detail: SUPER_POKE_MAX }))}
    className="flex h-14 min-w-0 flex-1 flex-col items-start justify-center rounded-xl border border-thread/40 bg-thread/8 px-3 text-left hover:bg-thread/12 active:opacity-70"
  >
    <span className="font-semibold text-thread">슈퍼 찌르기</span>
    <span className="text-[11px] text-muted tabular-nums">{SUPER_POKE_MAX}번 가득</span>
  </button>
);

const POKE_PRESETS = [10, 50, POKE_MAX];

const SECTION_TITLE = "px-2 pt-1 pb-0.5 text-[11px] font-semibold text-muted";
const CHIP = "h-8 rounded-full border px-2.5 text-[12px]";
const chipClass = (isOn: boolean) => cx(CHIP, isOn ? "border-ink bg-ink font-semibold text-paper" : "border-line hover:bg-paper");

/** 꾸민 select. 화살표는 브라우저 것을 숨기고 직접 그린다 */
const Dropdown = ({ label, value, disabled, onChange, children, dot }: { label: string; value: string; disabled?: boolean; onChange: (value: string) => void; children: ReactNode; dot?: string }) => (
  <label className="relative mx-1.5 mb-1 flex h-10 shrink-0 items-center">
    <span className="sr-only">{label}</span>
    {dot && <span aria-hidden className="pointer-events-none absolute left-3 size-2.5 rounded-full" style={{ background: dot }} />}
    <select
      value={value}
      disabled={disabled}
      onChange={event => onChange(event.target.value)}
      className={cx("size-full appearance-none rounded-xl border border-line bg-paper pr-8 text-[13px] font-semibold outline-none focus:border-ink/40 disabled:opacity-60", dot ? "pl-8" : "pl-3")}
    >
      {children}
    </select>
    <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute right-3 size-3 text-muted">
      <path d="M3 4.5 6 7.5l3-3" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </label>
);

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
      <Dropdown
        label="날씨"
        value={weather?.kind ?? "real"}
        onChange={next => {
          const picked = WEATHER_KINDS.find(each => each.kind === next);
          setDevWeather(picked && { kind: picked.kind, tempC: weather?.tempC ?? picked.tempC, night: weather?.night ?? false, golden: weather?.golden ?? false });
        }}
      >
        <option value="real">실제 날씨</option>
        {WEATHER_KINDS.map(({ kind, label }) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </Dropdown>
      {weather && (
        <>
          <div className="flex gap-1 px-1.5 pb-1">
            <button type="button" onClick={() => update({ night: false, golden: false })} className={chipClass(!weather.night && !weather.golden)}>
              낮
            </button>
            <button type="button" onClick={() => update({ night: false, golden: true })} className={chipClass(!weather.night && !!weather.golden)}>
              노을
            </button>
            <button type="button" onClick={() => update({ night: true, golden: false })} className={chipClass(weather.night)}>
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

/** T를 누를 때마다 숨기고 보인다. 새로 고치면 다시 보여서 숨긴 것을 잊어도 버튼을 잃지 않는다 */
const useHiddenByKey = () => {
  const [isHidden, setIsHidden] = useState(false);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 한글 자판에서는 key가 ㅅ이라 자리로 본다.
      if (event.code !== "KeyT" || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isTextField(document.activeElement)) return;
      setIsHidden(hidden => !hidden);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
  return isHidden;
};

/** 테스트용. 서버가 DEV_LOGIN을 켰을 때만 보인다. 남자, 여자 더미 사용자와 비로그인을 오가고, 상대가 있으면 찌르기를 받아 보거나 날씨를 바꿔 본다. T 키로 숨기고 보인다 */
export const DevModeFab = ({ current, onSelect, raise }: IDevModeFabProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const isHidden = useHiddenByKey();
  const active = MODES.find(({ id }) => id === current);
  if (isHidden) return null;

  return (
    <div
      className={cx(
        "fixed right-4 z-40 flex flex-col items-end gap-2 font-sans text-[14px] select-none",
        raise === 0 && "bottom-[max(1rem,env(safe-area-inset-bottom))]",
        raise === 1 && "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
      )}
    >
      {isOpen && (
        <div className="flex max-h-[70dvh] w-60 origin-bottom-right animate-[fade-in_120ms_ease-out] flex-col gap-0.5 overflow-y-auto rounded-2xl border border-line bg-card/95 p-1.5 shadow-lg shadow-ink/10 backdrop-blur-md">
          <p className="flex items-center justify-between px-2 pt-1 pb-1.5">
            <span className="text-[13px] font-bold">테스트 모드</span>
            <span className="rounded-md bg-ink/6 px-1.5 py-px text-[10px] font-semibold tracking-wider text-muted">DEV</span>
          </p>
          <p className={SECTION_TITLE}>보는 사람</p>
          <Dropdown
            label="보는 사람"
            value={current ?? ""}
            dot={active?.color}
            disabled={isSwitching}
            onChange={next => {
              setIsSwitching(true);
              onSelect(next as TDevMode).finally(() => setIsSwitching(false));
            }}
          >
            {!current && (
              <option value="" disabled>
                고르지 않음
              </option>
            )}
            {MODES.map(({ id, label }) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Dropdown>
          {(current === "male" || current === "female") && (
            <>
              <p className={SECTION_TITLE}>상대가 한 일</p>
              <div className="flex gap-1.5 px-1.5">
                <ReceivePokeButton />
                <ReceiveSuperPokeButton />
              </div>
              <div className="flex gap-1 px-1.5 pt-1 pb-1">
                {POKE_PRESETS.map(count => (
                  <button key={count} type="button" onClick={() => receivePoke(count)} className={cx(chipClass(false), "flex-1 tabular-nums")}>
                    {count}번
                  </button>
                ))}
              </div>
              <WeatherPicker />
            </>
          )}
        </div>
      )}
      <button
        type="button"
        aria-expanded={isOpen}
        aria-label={`테스트 모드: ${active?.label ?? "고르지 않음"}`}
        onClick={() => setIsOpen(open => !open)}
        // 화면 위에 늘 떠 있어서 아래 카드가 비쳐 보이게 반투명하고 작게 둔다.
        className={cx(
          "flex h-9 items-center gap-1.5 rounded-full border pr-2.5 pl-2 text-[12px] font-semibold shadow-md shadow-ink/10 backdrop-blur-md transition-[transform,background-color] active:scale-95",
          isOpen ? "border-ink bg-ink text-paper" : "border-line bg-card/80 text-ink hover:bg-card",
        )}
      >
        <span className="rounded-md bg-current/10 px-1 py-px text-[9px] font-bold tracking-wider opacity-70">DEV</span>
        <span className="size-2 rounded-full ring-2 ring-current/15" style={{ background: active?.color ?? "var(--color-muted)" }} />
        {isSwitching ? "바꾸는 중" : (active?.short ?? "테스트")}
        <svg aria-hidden viewBox="0 0 12 12" className={cx("size-2.5 opacity-60 transition-transform", isOpen && "rotate-180")}>
          <path d="M3 7.5 6 4.5l3 3" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
};
