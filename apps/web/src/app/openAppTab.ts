import { lastWhisperTab } from "@/shared/lib/settings";
import { openTab, parseRoute } from "./router";
import { tabEntryPathOf } from "./tabs";

/** 웹 하단 앱바와 앱의 자체 탭바에서 탭을 눌렀을 때 부른다 */
export const openAppTab = (tab: string) => openTab(tabEntryPathOf(tab, parseRoute(location.pathname + location.search), lastWhisperTab()));
