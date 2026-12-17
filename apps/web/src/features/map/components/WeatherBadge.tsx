import type { ReactNode } from "react";
import type { IWeather, TWeatherKind } from "@/features/map/api";

const SUN = "#d98a1c";
const MOON = "#b8902e";
const CLOUD = "#6b7280";
const RAIN = "#4a73a3";
const SNOW = "#7aa6d1";

const sunRays = "M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6";
const highCloud = "M7.5 14h9a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 8.1 3 3 0 0 0 7.5 14z";
const smallCloud = "M10.5 19.5h7a3 3 0 0 0 .3-6 4.5 4.5 0 0 0-8.6 1A2.5 2.5 0 0 0 10.5 19.5z";

const shapes: Record<TWeatherKind, { day: ReactNode; night?: ReactNode }> = {
  clear: {
    day: (
      <g stroke={SUN}>
        <circle cx="12" cy="12" r="4.2" />
        <path d={sunRays} />
      </g>
    ),
    night: <path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10z" stroke={MOON} />,
  },
  partly: {
    day: (
      <>
        <circle cx="9" cy="9" r="3.2" stroke={SUN} />
        <path d="M9 2.8v1.4M2.8 9h1.4M4.6 4.6l1 1M13.4 4.6l-1 1" stroke={SUN} />
        <path d={smallCloud} stroke={CLOUD} className="fill-card" />
      </>
    ),
    night: (
      <>
        <path d="M13 10.5A5 5 0 1 1 6.5 4a4 4 0 0 0 6.5 6.5z" stroke={MOON} />
        <path d={smallCloud} stroke={CLOUD} className="fill-card" />
      </>
    ),
  },
  cloudy: { day: <path d="M7.5 17h9a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 6.4 11.1 3 3 0 0 0 7.5 17z" stroke={CLOUD} /> },
  rain: {
    day: (
      <>
        <path d={highCloud} stroke={CLOUD} />
        <path d="M9 17.5l-1 3M13 17.5l-1 3M17 17.5l-1 3" stroke={RAIN} />
      </>
    ),
  },
  snow: {
    day: (
      <>
        <path d={highCloud} stroke={CLOUD} />
        <path d="M8.5 17.5v.1M12.5 19.5v.1M16.5 17.5v.1M10.5 21v.1M14.5 21.5v.1" stroke={SNOW} strokeWidth={3.2} />
      </>
    ),
  },
};

const labels: Record<TWeatherKind, string> = { clear: "맑음", partly: "구름 조금", cloudy: "흐림", rain: "비", snow: "눈" };

/** 프로필 사진 아래에 겹쳐 붙이는 날씨 딱지. 사진과 함께 세로로 쌓으면 위로 끌어 올려 사진 아래쪽을 덮는다 */
export const WeatherBadge = ({ weather }: { weather: IWeather }) => {
  const shape = shapes[weather.kind];
  return (
    <span className="relative -mt-1.5 inline-flex items-center gap-0.5 rounded-full border-[1.5px] border-ink bg-card py-px pr-1.5 pl-1 text-[0.75rem] leading-none font-bold whitespace-nowrap text-ink">
      <svg viewBox="0 0 24 24" fill="none" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="size-[0.85rem]" aria-hidden>
        {(weather.night && shape.night) || shape.day}
      </svg>
      <span className="sr-only">{labels[weather.kind]}</span>
      <span>
        {weather.tempC}
        <span className="ml-px">°</span>
      </span>
    </span>
  );
};
