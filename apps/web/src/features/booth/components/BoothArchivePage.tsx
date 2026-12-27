import { useEffect, useState } from "react";
import { navigate } from "@/app/router";
import type { IBoothJam, IBoothSheet } from "@/features/booth/api";
import { jamProgressOf } from "@/features/booth/jam";
import { LAYOUT_CHOICES } from "@/features/booth/layouts";
import { useCreateBoothJamMutation, useDeleteBoothSheetMutation } from "@/features/booth/mutations";
import { useBoothJams, useBoothSheets } from "@/features/booth/queries";
import { errorText } from "@/shared/lib/errorText";
import type { IMe } from "@/shared/api/types";
import { formatDayLabel, koreanDayOf } from "@/shared/lib/dates";
import { AuthorLegend } from "@/shared/ui/AuthorLegend";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, PersonDots } from "@/shared/ui/ui";
import { BoothIcon } from "./BoothIcon";

const goBack = goBackOr("/gifts");

const make = () => navigate("/gifts/booth/new");

const openJam = (jam: IBoothJam) => navigate(`/gifts/booth/jam/${jam.id}`);

/** 열어 둔 같이 찍기. 내가 채울 칸이 남았거나 다 차서 꾸밀 수 있는 것을 눈에 띄게 둔다 */
const JamList = ({ jams, me, partnerName }: { jams: IBoothJam[]; me: IMe; partnerName: string }) => (
  <section className="mb-5">
    <h2 className="mb-2 px-1 text-[0.85rem] text-muted">같이 찍는 중</h2>
    <ul className="flex flex-col gap-2">
      {jams.map(jam => {
        const progress = jamProgressOf(jam, me.user.id);
        const choice = LAYOUT_CHOICES.find(each => each.id === jam.layout);
        const status = progress.isFull ? "다 찼어요, 꾸며서 완성해요" : progress.myEmptySlots.length > 0 ? `내 칸 ${progress.myEmptySlots.length}개를 채워 주세요` : `${partnerName}님 차례예요`;
        const isMyTurn = progress.isFull || progress.myEmptySlots.length > 0;
        return (
          <li key={jam.id}>
            <button type="button" onClick={() => openJam(jam)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-3 text-left active:opacity-70">
              <span className="flex shrink-0 gap-0.5">
                {jam.slots.slice(0, 4).map(slot =>
                  slot.photo ? (
                    <img key={slot.slot} src={slot.photo.thumbUrl} alt="" className="h-12 w-9 rounded-sm object-cover" />
                  ) : (
                    <span key={slot.slot} className="h-12 w-9 rounded-sm bg-line/60" />
                  ),
                )}
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[0.95rem]">{choice ? `${choice.count}컷 ${choice.name}` : "같이 찍기"}</strong>
                <span className={cx("block truncate text-[0.85rem]", isMyTurn ? "text-ink" : "text-muted")}>{status}</span>
              </span>
              {isMyTurn && <span aria-hidden className="size-2 shrink-0 rounded-full bg-thread" />}
            </button>
          </li>
        );
      })}
    </ul>
  </section>
);

/** 같이 찍을 배열을 고른다. 칸은 번갈아 나눠서 청한 사람이 첫 칸을 찍는다 */
const JamStarter = ({ partnerName, onClose }: { partnerName: string; onClose: () => void }) => {
  const toast = useToast();
  const create = useCreateBoothJamMutation();
  return (
    <Modal label="같이 찍기" title="같이 찍기" onClose={onClose}>
      <p className="mb-4 text-[0.95rem] leading-relaxed text-muted">칸을 번갈아 나눠서 각자 자기 칸을 찍어요. 다 차면 누구든 꾸며서 완성해요. {partnerName}님에게 알림이 가요.</p>
      <div className="grid grid-cols-2 gap-2">
        {LAYOUT_CHOICES.map(choice => (
          <button
            key={choice.id}
            type="button"
            disabled={create.isPending}
            onClick={() =>
              create.mutate(choice.id, {
                onSuccess: jam => {
                  onClose();
                  openJam(jam);
                },
                onError: reason => toast(errorText(reason), "error"),
              })
            }
            className="flex flex-col items-start gap-0.5 rounded-2xl border border-line bg-card px-4 py-3 text-left active:opacity-70 disabled:opacity-60"
          >
            <strong className="text-[1rem]">
              {choice.count}컷 {choice.name}
            </strong>
            <span className="text-[0.82rem] text-muted">내 칸 {Math.ceil(choice.count / 2)}개, {partnerName} 칸 {Math.floor(choice.count / 2)}개</span>
          </button>
        ))}
      </div>
    </Modal>
  );
};

/**
 * 두 사람이 완성한 네컷을 최근 것부터 모아 보는 보관함. 눌러 크게 보고, 거기서 저장하거나 지우거나 다시 꾸민다. focusSheetId를 주면 그 네컷을 바로 연다.
 * 다시 꾸미기는 앱에 있는 사진으로만 만든 네컷에서 보인다. 열어 둔 같이 찍기는 맨 위에 모아 둔다
 */
export const BoothArchivePage = ({ me, colors, focusSheetId }: { me: IMe; colors: { mine: string; partner: string }; focusSheetId?: string }) => {
  const toast = useToast();
  const sheetsQuery = useBoothSheets();
  const jams = useBoothJams().data ?? [];
  const remove = useDeleteBoothSheetMutation();
  const [isStartingJam, setIsStartingJam] = useState(false);
  // 알림으로 들어오면 그 네컷을 바로 크게 연다. 목록을 받기 전이면 받은 뒤에 연다.
  const [openedId, setOpenedId] = useState<string | undefined>(focusSheetId);
  useEffect(() => {
    if (focusSheetId) setOpenedId(focusSheetId);
  }, [focusSheetId]);
  const [removing, setRemoving] = useState<IBoothSheet>();
  const sheets = sheetsQuery.data;
  const openedIndex = sheets?.findIndex(sheet => sheet.id === openedId) ?? -1;
  const partnerName = me.partner?.nickname ?? "";

  const whoOf = (sheet: IBoothSheet) => (sheet.authorId === me.user.id ? "나" : partnerName);
  const dayOf = (sheet: IBoothSheet) => formatDayLabel(koreanDayOf(sheet.createdAt), me.today);

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader
        end={
          <div className="flex gap-1.5">
            <Button onClick={() => setIsStartingJam(true)}>같이 찍기</Button>
            <Button variant="primary" onClick={make}>
              만들기
            </Button>
          </div>
        }
      >
        <BackTitle title="네컷" onBack={goBack} />
      </PageHeader>
      {jams.length > 0 && <JamList jams={jams} me={me} partnerName={partnerName} />}
      {!sheets && <LoadState query={sheetsQuery} />}
      {sheets?.length === 0 && jams.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <BoothIcon className="size-14" />
          <p className="leading-relaxed text-muted">
            아직 만든 네컷이 없어요
            <br />
            완성한 네컷은 여기에 모여요
          </p>
          <div className="flex gap-2">
            <Button size="lg" onClick={() => setIsStartingJam(true)}>
              같이 찍기
            </Button>
            <Button variant="primary" size="lg" onClick={make}>
              네컷 만들기
            </Button>
          </div>
        </div>
      )}
      {sheets && sheets.length > 0 && (
        <>
          <div className="mb-2 flex items-center justify-between gap-3 px-1">
            <p className="text-[0.85rem] text-muted">{sheets.length}장</p>
            <AuthorLegend colors={colors} partnerName={partnerName} />
          </div>
          <ul className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4">
            {sheets.map(sheet => (
              <li key={sheet.id}>
                <button type="button" aria-label={`${whoOf(sheet)}, ${dayOf(sheet)}에 만든 네컷 크게 보기`} onClick={() => setOpenedId(sheet.id)} className="flex w-full flex-col gap-1.5 text-left active:opacity-70">
                  {/* 네컷마다 배열이 달라 가로세로 비가 제각각이라, 같은 칸 안에 잘리지 않게 넣는다. 썸네일 긴 변이 칸 높이의 세 배쯤이라 흐리지 않다. */}
                  {/* 이미지를 띄워 두지 않으면 긴 4컷 줄의 높이가 칸을 밀어 늘린다. */}
                  <span className="block aspect-[3/4] w-full rounded-2xl border border-line bg-paper p-2">
                    <span className="relative block size-full">
                      <img src={sheet.thumbUrl} alt="" loading="lazy" draggable={false} className="absolute inset-0 m-auto max-h-full max-w-full shadow-[0_2px_8px_rgba(45,43,40,0.14)]" />
                    </span>
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 px-1 text-[0.75rem] text-muted">
                    <PersonDots {...(sheet.authorId === me.user.id ? { mine: colors.mine } : { partner: colors.partner })} className="shrink-0" />
                    <span className="truncate">{dayOf(sheet)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {sheets && openedIndex >= 0 && (
        <ImageViewer
          images={sheets.map(sheet => ({ id: sheet.id, url: sheet.url, fileName: `운명의실-네컷-${koreanDayOf(sheet.createdAt)}.jpg` }))}
          index={openedIndex}
          title={`${whoOf(sheets[openedIndex]!)} · ${dayOf(sheets[openedIndex]!)}`}
          actions={[
            {
              label: "다시 꾸미기",
              shows: index => Boolean(sheets[index]?.recipe),
              onClick: index => navigate(`/gifts/booth/new?edit=${sheets[index]!.id}`),
            },
            {
              label: "지우기",
              // 크게 보기가 확인 창보다 위에 떠서 닫고 묻는다.
              onClick: index => {
                setRemoving(sheets[index]);
                setOpenedId(undefined);
              },
            },
          ]}
          onIndexChange={index => setOpenedId(sheets[index]!.id)}
          onClose={() => setOpenedId(undefined)}
        />
      )}
      {isStartingJam && <JamStarter partnerName={partnerName} onClose={() => setIsStartingJam(false)} />}
      {removing && (
        <ConfirmDialog
          title="이 네컷을 지울까요?"
          description="두 사람 모두의 보관함에서 사라져요. 휴대폰에 저장해 둔 사진은 그대로 남아요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await remove.mutateAsync(removing.id);
            toast("네컷을 지웠어요");
          }}
          onClose={() => setRemoving(undefined)}
        />
      )}
    </main>
  );
};
