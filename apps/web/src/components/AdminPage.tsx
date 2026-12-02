import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  getAdminPassGrants,
  getAdminSummary,
  getAdminUsers,
  grantCouplePasses,
  type IAdminSummary,
  type IAdminUser,
  type TAdminProvider,
} from "../api";
import { queryKeys } from "../queries";
import { BackTitle, goBackOr, PageHeader } from "./PageHeader";
import { useToast } from "./Toast";
import { Button, cx, Modal } from "./ui";

const goBack = goBackOr("/settings");

const PROVIDER_LABELS: Record<TAdminProvider, string> = { apple: "애플", kakao: "카카오", email: "이메일", dev: "개발용" };

const SUMMARY_TILES: { key: keyof IAdminSummary; label: string }[] = [
  { key: "users", label: "전체 가입자" },
  { key: "couples", label: "연결된 커플" },
  { key: "waitingPartner", label: "상대 기다리는 중" },
  { key: "signedUpWeek", label: "최근 7일 가입" },
  { key: "activeToday", label: "최근 24시간 접속" },
  { key: "activeWeek", label: "최근 7일 접속" },
  { key: "leaving", label: "탈퇴 대기" },
];

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "2-digit", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 계정 현황과 이용권만 다룬다. 기록 내용은 서버가 보내지 않아서 건수만 보인다 */
export const AdminPage = () => {
  const summary = useQuery({ queryKey: [...queryKeys.admin, "summary"], queryFn: getAdminSummary });
  const users = useQuery({ queryKey: [...queryKeys.admin, "users"], queryFn: getAdminUsers });
  const grants = useQuery({ queryKey: [...queryKeys.admin, "grants"], queryFn: getAdminPassGrants });
  const [search, setSearch] = useState("");
  const [granting, setGranting] = useState<IAdminUser[]>();

  const groups = useMemo(() => groupByCouple(users.data ?? []), [users.data]);
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return groups;
    // 한 사람만 맞아도 커플 카드째 보여서 상대를 함께 본다.
    return groups.filter(members =>
      members.some(
        user => user.nickname.toLowerCase().includes(keyword) || user.email?.toLowerCase().includes(keyword) || user.id.startsWith(keyword),
      ),
    );
  }, [groups, search]);
  const shownUsers = filtered.reduce((count, members) => count + members.length, 0);

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader>
        <BackTitle title="어드민" onBack={goBack} />
      </PageHeader>

      <section aria-label="요약" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SUMMARY_TILES.map(({ key, label }) => (
          <div key={key} className="rounded-2xl border border-line bg-card px-4 py-3">
            <p className="text-[0.8rem] text-muted">{label}</p>
            <p className="mt-0.5 text-[1.4rem] font-bold tabular-nums">{summary.data ? summary.data[key].toLocaleString() : "–"}</p>
          </div>
        ))}
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">
            유저 <span className="text-muted tabular-nums">{users.data ? shownUsers : ""}</span>
          </h2>
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="닉네임, 이메일, ID"
            className="h-10 w-48 min-w-0 rounded-xl border border-line bg-card px-3 text-[0.9rem] outline-none placeholder:text-muted/70 focus:border-ink/40"
          />
        </div>
        {users.isError && <p className="mt-3 text-[0.9rem] text-thread">{users.error.message}</p>}
        {users.isPending && <p className="mt-3 text-muted">불러오는 중</p>}
        <ul className="mt-3 flex flex-col gap-2">
          {filtered.map(members => (
            <UserGroupCard key={members[0]!.coupleId ?? members[0]!.id} members={members} onGrant={() => setGranting(members)} />
          ))}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="font-bold">이용권 부여 내역</h2>
        {grants.data?.length === 0 && <p className="mt-2 text-[0.9rem] text-muted">아직 없어요</p>}
        <ul className="mt-2 flex flex-col rounded-2xl border border-line bg-card px-4 empty:hidden">
          {grants.data?.map(grant => (
            <li key={grant.id} className="flex items-baseline gap-3 border-b border-line py-2.5 text-[0.9rem] last:border-b-0">
              <span className={cx("w-12 shrink-0 font-bold tabular-nums", grant.amount < 0 && "text-thread")}>
                {grant.amount > 0 ? `+${grant.amount}` : grant.amount}
              </span>
              <span className="min-w-0 flex-1 break-keep">
                {grant.nickname || "(닉네임 없음)"} <span className="text-muted">· {grant.reason}</span>
              </span>
              <span className="shrink-0 text-[0.8rem] text-muted">{formatDateTime(grant.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>

      {granting?.[0]?.coupleId && <GrantModal coupleId={granting[0].coupleId} members={granting} onClose={() => setGranting(undefined)} />}
    </main>
  );
};

/** 연결된 두 사람을 한 묶음으로 모은다. 목록이 가입한 최신 순이라 묶음도 더 늦게 가입한 사람 자리에 선다 */
const groupByCouple = (users: IAdminUser[]) => {
  const groups: IAdminUser[][] = [];
  const byCouple = new Map<string, IAdminUser[]>();
  for (const user of users) {
    const existing = user.coupleId ? byCouple.get(user.coupleId) : undefined;
    if (existing) {
      existing.push(user);
      continue;
    }
    const group = [user];
    groups.push(group);
    if (user.coupleId) byCouple.set(user.coupleId, group);
  }
  return groups;
};

const UserGroupCard = ({ members, onGrant }: { members: IAdminUser[]; onGrant: () => void }) => {
  const first = members[0]!;
  return (
    <li className="rounded-2xl border border-line bg-card px-4 py-3 text-[0.85rem]">
      {first.coupleId ? (
        <div className="mb-3 flex items-center gap-3">
          <p className="min-w-0 flex-1 text-muted">
            커플 · {first.startedOn}부터{members.length < 2 && " · 상대가 떠남"}
          </p>
          <Button size="sm" onClick={onGrant}>
            이용권 주기
          </Button>
        </div>
      ) : (
        <p className="mb-3 text-muted">연결 전</p>
      )}
      <div className={cx("grid gap-4", members.length > 1 && "sm:grid-cols-2")}>
        {members.map(user => (
          <UserInfo key={user.id} user={user} />
        ))}
      </div>
    </li>
  );
};

const UserInfo = ({ user }: { user: IAdminUser }) => {
  const { activity } = user;
  return (
    <div className="min-w-0">
      <p className="text-[0.95rem] font-bold">
        {user.nickname || <span className="text-muted">(닉네임 없음)</span>}
      </p>
      {user.leavingOn && (
        <p className="mt-0.5 text-thread">
          {user.leavingRequestedAt && `${formatDateTime(user.leavingRequestedAt)} 탈퇴 신청 · `}
          {user.leavingOn} 삭제 예정
        </p>
      )}
      <p className="mt-0.5 break-all text-muted">
        {user.providers.map(provider => PROVIDER_LABELS[provider]).join(", ") || "로그인 수단 없음"}
        {user.email && ` · ${user.email}`}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-muted">가입</dt>
        <dd>{formatDateTime(user.createdAt)}</dd>
        <dt className="text-muted">마지막 접속</dt>
        <dd>{user.lastActive ? formatDateTime(user.lastActive) : "–"}</dd>
        {user.passes && (
          <>
            <dt className="text-muted">이용권</dt>
            <dd className="tabular-nums">
              {user.passes.left}장 남음 (받은 {user.passes.granted}장, 쓴 {user.passes.used}장
              {user.extraPasses !== 0 && `, 추가 ${user.extraPasses > 0 ? "+" : ""}${user.extraPasses}장`})
            </dd>
          </>
        )}
        <dt className="text-muted">활동</dt>
        <dd className="tabular-nums">
          글 {activity.entries} · 사진 {activity.photos} · 댓글 {activity.comments} · 질문 {activity.questions} · 일정 {activity.schedules}
        </dd>
      </dl>
      <p className="mt-1.5 truncate font-mono text-[0.7rem] text-muted/70 select-all">{user.id}</p>
    </div>
  );
};

const GrantModal = ({ coupleId, members, onClose }: { coupleId: string; members: IAdminUser[]; onClose: () => void }) => {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [amount, setAmount] = useState("1");
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();
  const parsed = Number(amount);
  const isValid = Number.isInteger(parsed) && parsed !== 0 && reason.trim() !== "";
  const names = members.map(member => member.nickname).join(", ");

  const submit = async () => {
    setIsSaving(true);
    setError(undefined);
    try {
      await grantCouplePasses(coupleId, parsed, reason.trim());
      await Promise.all([queryClient.invalidateQueries({ queryKey: queryKeys.admin }), queryClient.invalidateQueries({ queryKey: queryKeys.me })]);
      toast(parsed > 0 ? `${names}에게 각각 ${parsed}장을 줬어요` : `${names}에게서 각각 ${-parsed}장을 거뒀어요`);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal label="이용권 주기" title="이용권 주기" onClose={onClose}>
      <p className="text-[0.9rem] break-keep text-muted">두 명에게 이용권을 줍니다.</p>
      <ul className="mt-2 flex flex-col gap-0.5 text-[0.9rem]">
        {members.map(member => (
          <li key={member.id} className="break-all">
            {member.nickname || "(닉네임 없음)"} <span className="text-muted">{member.email ?? "이메일 없음"}</span>
          </li>
        ))}
      </ul>
      <label className="mt-4 block text-[0.85rem] text-muted">
        한 사람당 장 수
        <input
          type="number"
          inputMode="numeric"
          value={amount}
          onChange={event => setAmount(event.target.value)}
          className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none focus:border-ink/40"
        />
      </label>
      <label className="mt-3 block text-[0.85rem] text-muted">
        사유
        <input
          value={reason}
          maxLength={100}
          onChange={event => setReason(event.target.value)}
          placeholder="예: 오류 보상"
          className="mt-1 block h-12 w-full rounded-xl border border-line bg-card px-4 text-ink outline-none placeholder:text-muted/70 focus:border-ink/40"
        />
      </label>
      {error && <p className="mt-3 text-[0.85rem] text-thread">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant="primary" disabled={!isValid || isSaving} onClick={() => void submit()}>
          {isSaving ? "주는 중" : "주기"}
        </Button>
      </div>
    </Modal>
  );
};
