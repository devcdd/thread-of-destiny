import { setWorkModeOwner } from "@/features/chat/workMode";
import { dropUnownedLiveShare } from "@/features/map/liveSharePermission";
import { setDraftOwner } from "@/shared/lib/drafts";
import { claimRecentPlaceSearches } from "@/shared/lib/settings";

let owner: string | undefined;

/** 이 기기에 남긴 것 가운데 누구의 것을 쓸지 정한다. 아래 화면들이 읽기 전에 맞아야 해서 App이 그리면서 부른다 */
export const setDeviceOwner = (userId: string | undefined) => {
  if (userId === owner) return;
  owner = userId;
  if (userId) {
    claimRecentPlaceSearches(userId);
    dropUnownedLiveShare(userId);
  }
  setDraftOwner(userId);
  setWorkModeOwner(userId);
};
