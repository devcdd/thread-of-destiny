import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ILatLng } from "@/shared/api/types";
import { queryKeys } from "@/shared/api/queryClient";
import { getMap, getWeather, type ICoupleWeather } from "./api";
import { useDevWeather } from "./devWeather";

export const useMapState = () => useQuery({ queryKey: queryKeys.map, queryFn: getMap });

// 기상청이 한 시간마다 새 예보를 내서 지도를 오래 켜 두어도 그 안에 한 번은 다시 받는다.
const WEATHER_REFRESH_MS = 15 * 60 * 1000;

/** 공유 위치를 약 5km(기상청 격자 하나) 단위로 묶은 키. 이만큼 움직일 때만 날씨를 다시 받는다 */
export const weatherSpotKey = (at: ILatLng) => `${Math.round(at.lat * 20)},${Math.round(at.lng * 20)}`;

/** 공유 위치가 서버에 올라가 있으면 그 자리의 weatherSpotKey를 넘기고, 없으면 등록 위치로 본다. 개발 메뉴에서 날씨를 골랐으면 그 날씨를 준다 */
export const useMapWeather = (mineLiveKey: string | undefined, partnerLive: ILatLng | null | undefined): ICoupleWeather | undefined => {
  const { data } = useQuery({
    queryKey: [...queryKeys.mapWeather, mineLiveKey ?? "pin", partnerLive ? weatherSpotKey(partnerLive) : "pin"],
    queryFn: () => getWeather(mineLiveKey !== undefined),
    staleTime: WEATHER_REFRESH_MS,
    refetchInterval: WEATHER_REFRESH_MS,
    placeholderData: keepPreviousData,
  });
  const devWeather = useDevWeather();
  return devWeather ? { mine: devWeather, partner: devWeather } : data;
};
