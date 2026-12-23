import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getAttendance, getPointHistory, getReceivedGifts, getUnseenGifts, listGifts } from "./api";

export const useGifts = () => useQuery({ queryKey: queryKeys.gifts, queryFn: listGifts });

export const useAttendance = () => useQuery({ queryKey: queryKeys.attendance, queryFn: getAttendance });

// 방금 쓰거나 받은 것이 보이게 창을 열 때마다 새로 받는다.
export const usePointHistory = () => useQuery({ queryKey: queryKeys.pointHistory, queryFn: getPointHistory, staleTime: 0 });

export const useReceivedGifts = () => useQuery({ queryKey: queryKeys.receivedGifts, queryFn: getReceivedGifts });

// 앱을 열 때 바로 보고, 그 뒤로는 ChangeWatcher가 선물이 왔다고 알려 줄 때 다시 본다. 푸시를 받았든 아니든 열어 보기 전까지 팝업으로 알린다.
export const useUnseenGifts = (enabled: boolean) => useQuery({ queryKey: queryKeys.unseenGifts, queryFn: getUnseenGifts, enabled });
