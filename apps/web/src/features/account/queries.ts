import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { ApiError, loadSession } from "@/shared/api/client";
import { getMe } from "./api";

/** null은 로그인하지 않은 상태다. 세션이 만료돼 401이 나도 null로 본다 */
export const useMe = () =>
  useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      if (!loadSession()) return null;
      try {
        return await getMe();
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    // 초대를 보내고 상대를 기다리는 동안은 상대가 받았는지 5초마다 본다. 그 밖에는 폴링하지 않는다.
    refetchInterval: query => {
      const me = query.state.data;
      return me && !me.couple && me.user.nickname.trim() ? 5000 : false;
    },
  });
