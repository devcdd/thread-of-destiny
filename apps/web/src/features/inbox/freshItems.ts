import type { IInboxItem } from "./api";
import { inboxItemKey } from "./inboxToast";

const unreadKeysOf = (items: readonly IInboxItem[]) => items.filter(item => item.unread).map(inboxItemKey);

/** 종 목록에서 새 소식으로 표시할 줄. 종을 열면 서버에는 모두 읽은 것으로 적혀서, 아직 눌러 보지 않은 줄을 따로 기억한다 */
export const createFreshItems = () => {
  let keys: ReadonlySet<string> = new Set();
  // 소식을 눌러 보러 나갔다가 아직 종을 다시 열지 않은 동안 true
  let isVisiting = false;
  return {
    /** 종을 열 때 표시할 줄. 새로 온 것이 있으면 지난번 표시를 거두고, 하나를 눌러 보고 돌아온 길이면 아직 누르지 않은 줄도 이어서 표시한다 */
    open: (items: readonly IInboxItem[]) => {
      const unread = unreadKeysOf(items);
      if (unread.length > 0) keys = new Set(isVisiting ? [...keys, ...unread] : unread);
      isVisiting = false;
      return keys;
    },
    /** 창을 보는 동안 새로 온 줄도 닫으면 읽은 것이 돼서 같이 기억한다 */
    close: (items: readonly IInboxItem[]) => {
      keys = new Set([...keys, ...unreadKeysOf(items)]);
    },
    /** 창을 닫고 이 줄을 보러 간다 */
    visit: (item: IInboxItem) => {
      keys = new Set([...keys].filter(key => key !== inboxItemKey(item)));
      isVisiting = true;
    },
  };
};

/** 종 버튼이 탭마다 따로 있어서 화면 밖에 하나만 둔다 */
export const freshItems = createFreshItems();
