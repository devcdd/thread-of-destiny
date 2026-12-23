import { getScheduleDownloadLink } from "./api";
import { nativeApp, supports } from "@/shared/lib/nativeApp";

/** 내 캘린더에 추가하는 버튼 곁에 쓰는 안내 */
export const DOWNLOAD_NOTE = "추가하면 지금 일정을 한 번 복사해 넣어요. 나중에 일정을 고쳐도 내 캘린더는 바뀌지 않으니, 계속 맞춰 두려면 캘린더 구독을 써 주세요.";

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
