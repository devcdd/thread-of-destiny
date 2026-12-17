import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/shared/api/queryClient";
import { getInbox } from "./api";

/** 머리줄 종 버튼의 빨간 점과 목록. 상대가 무엇을 하면 ChangeWatcher가 inbox 영역으로 알려 준다 */
export const useInbox = () => useQuery({ queryKey: queryKeys.inbox, queryFn: getInbox });
