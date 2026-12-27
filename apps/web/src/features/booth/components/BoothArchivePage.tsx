import { useEffect, useState } from "react";
import { navigate } from "@/app/router";
import type { IBoothSheet } from "@/features/booth/api";
import { useDeleteBoothSheetMutation } from "@/features/booth/mutations";
import { useBoothSheets } from "@/features/booth/queries";
import type { IMe } from "@/shared/api/types";
import { formatDayLabel, koreanDayOf } from "@/shared/lib/dates";
import { AuthorLegend } from "@/shared/ui/AuthorLegend";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, PersonDots } from "@/shared/ui/ui";
import { BoothIcon } from "./BoothIcon";

const goBack = goBackOr("/gifts");

const make = () => navigate("/gifts/booth/new");

/**
 * 두 사람이 완성한 네컷을 최근 것부터 모아 보는 보관함. 눌러 크게 보고, 거기서 저장하거나 지우거나 다시 꾸민다. focusSheetId를 주면 그 네컷을 바로 연다.
 * 다시 꾸미기는 앱에 있는 사진으로만 만든 네컷에서 보인다
 */
export const BoothArchivePage = ({ me, colors, focusSheetId }: { me: IMe; colors: { mine: string; partner: string }; focusSheetId?: string }) => {
  const toast = useToast();
  const sheetsQuery = useBoothSheets();
  const remove = useDeleteBoothSheetMutation();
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
          <Button variant="primary" onClick={make}>
            만들기
          </Button>
        }
      >
        <BackTitle title="네컷" onBack={goBack} />
      </PageHeader>
      {!sheets && <LoadState query={sheetsQuery} />}
      {sheets?.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <BoothIcon className="size-14" />
          <p className="leading-relaxed text-muted">
            아직 만든 네컷이 없어요
            <br />
            완성한 네컷은 여기에 모여요
          </p>
          <Button variant="primary" size="lg" onClick={make}>
            네컷 만들기
          </Button>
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
