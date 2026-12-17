import { getScheduleDownloadLink } from "./api";
import { nativeApp, supports } from "@/shared/lib/nativeApp";

/**
 * ics를 내려받는다. scheduleId를 빼면 일정 전체와 기념일이다.
 * 앱 웹뷰는 파일을 내려받지 못해서 사파리 창으로 열고, 그러면 iOS가 캘린더에 추가하는 화면을 띄운다.
 */
export const downloadICS = async (scheduleId?: string) => {
  const { url } = await getScheduleDownloadLink(scheduleId);
  if (await supports("openInApp")) {
    await nativeApp.openInApp(url);
    return;
  }
  const link = document.createElement("a");
  link.href = url;
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
};
