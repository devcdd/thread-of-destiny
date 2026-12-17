import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getMap, getWeather } from "./api";

export const useMapState = () => useQuery({ queryKey: queryKeys.map, queryFn: getMap });

// 기상청이 한 시간마다 새 예보를 내서 지도를 오래 켜 두어도 그 안에 한 번은 다시 받는다.
const WEATHER_REFRESH_MS = 15 * 60 * 1000;

export const useMapWeather = () =>
  useQuery({ queryKey: queryKeys.mapWeather, queryFn: getWeather, staleTime: WEATHER_REFRESH_MS, refetchInterval: WEATHER_REFRESH_MS });
