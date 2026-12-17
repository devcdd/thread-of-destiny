import { useQuery } from "@tanstack/react-query";
import { getAdminStatus } from "@/features/admin/api";
import { queryKeys } from "@/shared/api/queryClient";
import { formatAdminTime } from "@/features/admin/format";

const formatBytes = (bytes: number) => {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
};

// 디스크가 이만큼 차면 경고 색으로 보여 준다.
const DISK_WARN_RATIO = 0.85;

export const AdminStatus = () => {
  const status = useQuery({ queryKey: [...queryKeys.admin, "status"], queryFn: getAdminStatus });
  if (status.isPending) return <p className="text-muted">불러오는 중</p>;
  if (status.isError) return <p className="text-[0.9rem] text-thread">{status.error.message}</p>;
  const { dbBytes, photoBytes, voiceBytes, diskFree, diskTotal, push, live, startedAt } = status.data;
  const usedRatio = diskTotal > 0 ? 1 - diskFree / diskTotal : 0;
  const isDiskTight = usedRatio >= DISK_WARN_RATIO;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-2xl border border-line bg-card px-4 py-3 text-[0.85rem] tabular-nums">
      {live && (
        <>
          <dt className="text-muted">접속 중</dt>
          <dd>
            화면 {live.streams}개 · 커플 {live.couples}쌍
            <span className="block text-[0.75rem] text-muted">지금 화면을 켜고 보는 중인 수. 이 어드민 화면은 뺐어요</span>
          </dd>
        </>
      )}
      <dt className="text-muted">디스크</dt>
      <dd className={isDiskTight ? "font-bold text-thread" : undefined}>
        {formatBytes(diskTotal - diskFree)} / {formatBytes(diskTotal)} 사용 ({Math.round(usedRatio * 100)}%)
        {isDiskTight && " · 곧 가득 차요"}
      </dd>
      <dt className="text-muted">사진</dt>
      <dd>{formatBytes(photoBytes)}</dd>
      <dt className="text-muted">음성 댓글</dt>
      <dd>{formatBytes(voiceBytes)}</dd>
      <dt className="text-muted">DB</dt>
      <dd>{formatBytes(dbBytes)}</dd>
      <dt className="text-muted">알림</dt>
      <dd>
        보냄 {push.sent} · 실패 {push.failed} · 지운 기기 {push.gone}
        <span className="block text-[0.75rem] text-muted">서버를 켠 {formatAdminTime(startedAt)}부터 센 수</span>
      </dd>
      {push.lastError && (
        <>
          <dt className="text-muted">마지막 실패</dt>
          <dd className="break-all">
            {push.lastErrorAt && `${formatAdminTime(push.lastErrorAt)} · `}
            {push.lastError}
          </dd>
        </>
      )}
    </dl>
  );
};
