import { type IGifts } from "@/features/gifts/api";
import { Modal } from "@/shared/ui/ui";
import { AttendanceWeek } from "./AttendanceWeek";

/** 머리의 실타래 수를 누르면 여는 창. 실타래를 받는 방법과 이번 주 출석을 보여 준다 */
export const WalletDialog = ({ gifts, onClose }: { gifts: IGifts; onClose: () => void }) => (
  <Modal label="내 실타래" title={`내 실타래 ${gifts.points.toLocaleString("ko-KR")}개`} onClose={onClose}>
    <p className="text-[0.95rem] break-keep text-muted">
      끄적끄적을 남기면 하루에 한 번 실타래 {gifts.pointsPerEntry}개를 받아요. 기념일과 생일에는 피버타임이라 {gifts.pointsPerFever}개를 받아요.
    </p>
    <h3 className="mt-5 mb-2 text-[0.95rem] font-bold">이번 주 출석</h3>
    <AttendanceWeek />
    <p className="mt-2 text-[0.85rem] break-keep text-muted">앱을 열면 하루에 한 번 저절로 받아요. 주말에는 더 많이 받아요.</p>
  </Modal>
);
