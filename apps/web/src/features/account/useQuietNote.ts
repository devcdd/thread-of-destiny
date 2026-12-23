import { useMe } from "./queries";

/** 남겼다는 토스트에 알림이 가지 않은 것을 덧붙인다. 살금살금 모드를 켠 것을 잊으면 상대가 보고도 답하지 않는 줄 안다 */
export const useQuietNote = () => {
  const isQuiet = useMe().data?.quietMode ?? false;
  return (done: string) => (isQuiet ? `${done}. 살금살금 모드라 알림은 보내지 않았어요` : done);
};
