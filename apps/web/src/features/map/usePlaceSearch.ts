import { useEffect, useRef, useState } from "react";
import { searchPlaces } from "@/features/map/api";
import type { ILatLng, IPlace } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { errorText } from "@/shared/lib/errorText";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

/**
 * 장소 칸마다 같이 쓰는 검색 상태. 서버가 사람마다 찾는 횟수를 막아서 입력할 때마다 찾지 않고 부를 때만 찾는다.
 * 찾은 뒤에 기기 위치가 생기면 같은 말로 가까운 순으로 다시 찾는다
 */
export const usePlaceSearch = ({
  near,
  onSearched,
}: {
  /** 기기 위치. 있으면 가게 이름을 가까운 순으로 찾는다 */
  near?: ILatLng;
  onSearched?: (text: string) => void;
} = {}) => {
  const [results, setResults] = useState<IPlace[]>();
  const [searched, setSearched] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const busyRef = useRef(false);
  const nearRef = useLatestRef(near);
  const onSearchedRef = useLatestRef(onSearched);
  const searchedRef = useLatestRef(searched);

  const search = async (text: string) => {
    if (!text || busyRef.current) return;
    busyRef.current = true;
    setIsBusy(true);
    setError(undefined);
    try {
      setResults(await searchPlaces(text, nearRef.current));
      setSearched(text);
      onSearchedRef.current?.(text);
    } catch (reason) {
      haptic("error");
      setError(errorText(reason));
    } finally {
      busyRef.current = false;
      setIsBusy(false);
    }
  };

  const hasNear = near !== undefined;
  useEffect(() => {
    if (hasNear && searchedRef.current) void search(searchedRef.current);
  }, [hasNear]);

  const clear = () => {
    setResults(undefined);
    setSearched(undefined);
  };

  return { results, searched, isBusy, error, hasNear, search, clear };
};
