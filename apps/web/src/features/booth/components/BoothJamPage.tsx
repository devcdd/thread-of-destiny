import { useRef, useState } from "react";
import { navigate } from "@/app/router";
import type { IBoothJam, IBoothJamSlot } from "@/features/booth/api";
import { cellAspectOf } from "@/features/booth/camera";
import { LAYOUTS } from "@/features/booth/frames";
import { jamProgressOf } from "@/features/booth/jam";
import { useClearJamSlotMutation, useDeleteBoothJamMutation, useFillJamSlotMutation } from "@/features/booth/mutations";
import { useBoothJams } from "@/features/booth/queries";
import { readLocalPhoto } from "@/features/booth/photos";
import { BOOTH_SHEET_PRICE } from "@/features/booth/price";
import type { IMe } from "@/shared/api/types";
import { errorText } from "@/shared/lib/errorText";
import { formatRelativeTime } from "@/shared/lib/dates";
import { HEIC_ACCEPT } from "@/shared/lib/heic";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx } from "@/shared/ui/ui";
import { BoothCamera } from "./BoothCamera";
import { ICONS } from "./parts";

const goBack = goBackOr("/gifts/booth");

// 세로 한 줄은 길어서 좁게, 칸이 많은 배열은 넓게 그린다.
const GRID_WIDTH: Record<IBoothJam["layout"], string> = { s4: "max-w-[10.5rem]", q4: "max-w-[17rem]", g6: "max-w-[17rem]", g9: "max-w-[20rem]" };

/**
 * 같이 찍기 한 장. 두 사람이 칸을 번갈아 나눠 내 칸만 채우고, 다 차면 누구든 꾸며서 보관함에 넣는다.
 * 내 칸은 연속 촬영이나 앨범으로 앞 칸부터 채우고, 칸 하나를 눌러 그 칸만 채우거나 바꾸거나 뺀다
 */
export const BoothJamPage = ({ me, colors, jamId }: { me: IMe; colors: { mine: string; partner: string }; jamId: string }) => {
  const toast = useToast();
  const jamsQuery = useBoothJams();
  const jam = jamsQuery.data?.find(each => each.id === jamId);
  const fill = useFillJamSlotMutation();
  const clear = useClearJamSlotMutation();
  const remove = useDeleteBoothJamMutation();
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  // 고른 파일을 넣을 칸. 칸 하나를 눌렀으면 그 칸만, 아니면 비어 있는 내 칸 전부다.
  const targetRef = useRef<number[]>([]);
  const [isReading, setIsReading] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [openedSlot, setOpenedSlot] = useState<number>();
  const [isQuitting, setIsQuitting] = useState(false);
  const partnerName = me.partner?.nickname ?? "상대";

  if (!jam) {
    return (
      <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
        <PageHeader>
          <BackTitle title="같이 찍기" onBack={goBack} />
        </PageHeader>
        {jamsQuery.data ? (
          <div className="flex flex-col items-center gap-4 py-20 text-center">
            <p className="leading-relaxed text-muted">이미 완성했거나 그만둔 같이 찍기예요</p>
            <Button variant="primary" size="lg" onClick={() => navigate("/gifts/booth", { replace: true })}>
              네컷 보관함 보기
            </Button>
          </div>
        ) : (
          <LoadState query={jamsQuery} />
        )}
      </main>
    );
  }

  const progress = jamProgressOf(jam, me.user.id);
  const isBusy = isReading || fill.isPending || clear.isPending;
  const uploadingSlot = fill.isPending ? fill.variables?.slot : undefined;
  const { cols } = LAYOUTS[jam.layout];
  const aspect = cellAspectOf(jam.layout);
  const filledSlots = jam.slots.filter(slot => slot.photo);
  const opened = openedSlot === undefined ? undefined : jam.slots[openedSlot];
  const isMine = (slot: IBoothJamSlot) => slot.ownerId === me.user.id;

  const fillSlots = async (files: File[]) => {
    const slots = targetRef.current;
    if (files.length === 0 || slots.length === 0) return;
    setIsReading(true);
    try {
      for (const [i, file] of files.slice(0, slots.length).entries()) {
        const photo = await readLocalPhoto(file);
        URL.revokeObjectURL(photo.src);
        await fill.mutateAsync({ jam: jam.id, slot: slots[i]!, blob: photo.blob ?? file });
      }
      if (files.length > slots.length) toast(`빈 내 칸이 ${slots.length}개라 ${slots.length}장만 넣었어요`, "warning");
    } catch (reason) {
      toast(errorText(reason), "error");
    } finally {
      setIsReading(false);
    }
  };

  const pickFiles = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = "";
    void fillSlots(files);
  };

  const pickFor = (slots: number[], input: HTMLInputElement | null) => {
    targetRef.current = slots;
    input?.click();
  };

  const draftBy = jam.draft && (jam.draft.savedBy === me.user.id ? "내가" : `${partnerName}님이`);
  const status = progress.isFull && jam.draft
    ? `${draftBy} ${formatRelativeTime(jam.draft.savedAt)} 임시 저장했어요. 누구든 이어서 꾸밀 수 있어요. 완성하는 사람이 실타래 ${BOOTH_SHEET_PRICE.toLocaleString("ko-KR")}개를 써요`
    : progress.isFull
    ? `칸이 다 찼어요. 누구든 꾸며서 완성하면 보관함에 들어가요. 완성하는 사람이 실타래 ${BOOTH_SHEET_PRICE.toLocaleString("ko-KR")}개를 써요`
    : progress.myEmptySlots.length > 0
      ? `내 칸 ${progress.mine.total - progress.mine.filled}개를 채워 주세요`
      : `${partnerName}님이 남은 칸을 채우면 알려 드려요`;

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
      <PageHeader
        end={
          <Button variant="ghost" onClick={() => setIsQuitting(true)}>
            그만두기
          </Button>
        }
      >
        <BackTitle title="같이 찍기" onBack={goBack} />
      </PageHeader>
      <div className="flex flex-col items-center gap-4 pt-2">
        <p className="flex items-center gap-3 text-[0.9rem] text-muted">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: colors.mine }} />내 칸 {progress.mine.filled}/{progress.mine.total}
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: colors.partner }} />
            {partnerName} 칸 {progress.partner.filled}/{progress.partner.total}
          </span>
        </p>
        <ol
          className={cx("grid w-full gap-1.5 rounded-xl bg-white p-2 shadow-[0_2px_10px_rgba(45,43,40,0.12)]", GRID_WIDTH[jam.layout])}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {jam.slots.map(slot => {
            const color = isMine(slot) ? colors.mine : colors.partner;
            const label = `${slot.slot + 1}번 칸, ${isMine(slot) ? "내 칸" : `${partnerName} 칸`}`;
            return (
              <li key={slot.slot} className="relative" style={{ aspectRatio: aspect }}>
                {slot.photo ? (
                  <button type="button" aria-label={`${label} 크게 보기`} onClick={() => setOpenedSlot(slot.slot)} className="block size-full overflow-hidden active:opacity-70">
                    <img src={slot.photo.thumbUrl} alt="" draggable={false} className="size-full object-cover" />
                  </button>
                ) : isMine(slot) ? (
                  <button
                    type="button"
                    aria-label={`${label} 채우기`}
                    disabled={isBusy}
                    onClick={() => pickFor([slot.slot], fileRef.current)}
                    className="flex size-full flex-col items-center justify-center gap-0.5 border-[1.5px] border-dashed text-[0.8rem] disabled:opacity-60"
                    style={{ borderColor: color }}
                  >
                    {ICONS.photo}내 칸
                  </button>
                ) : (
                  <span aria-label={`${label}, 비어 있음`} className="flex size-full items-center justify-center bg-line/50 text-[0.8rem] text-muted">
                    {partnerName}
                  </span>
                )}
                <span aria-hidden className="absolute top-1 left-1 size-2 rounded-full ring-2 ring-white" style={{ background: color }} />
                {uploadingSlot === slot.slot && <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-[0.8rem]">올리는 중</span>}
              </li>
            );
          })}
        </ol>
        <p className="px-4 text-center text-[0.95rem]">{status}</p>
        {/* 아래 탭이 떠 있는 화면이라 버튼을 바닥에 붙이지 않고 안내 바로 아래에 둔다. */}
        <div className="flex w-full max-w-md gap-2 px-2">
          {progress.isFull ? (
            <Button variant="primary" size="lg" className="flex-1" onClick={() => navigate(`/gifts/booth/new?jam=${jam.id}`)}>
              {jam.draft ? "이어서 꾸미기" : "꾸미기"}
            </Button>
          ) : progress.myEmptySlots.length > 0 ? (
            <>
              <Button variant="line" size="lg" className="flex-1" disabled={isBusy} onClick={() => pickFor(progress.myEmptySlots, fileRef.current)}>
                {isReading ? "넣는 중" : "앨범에서 넣기"}
              </Button>
              <Button variant="primary" size="lg" className="flex-1" disabled={isBusy} onClick={() => setIsCameraOpen(true)}>
                연속 촬영
              </Button>
            </>
          ) : (
            <Button variant="line" size="lg" className="flex-1" onClick={() => navigate("/gifts/booth")}>
              네컷 보관함 보기
            </Button>
          )}
        </div>
      </div>
      <input ref={fileRef} type="file" accept={`image/*${HEIC_ACCEPT}`} multiple hidden onChange={event => pickFiles(event.target)} />
      <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden onChange={event => pickFiles(event.target)} />
      {isCameraOpen && (
        <BoothCamera
          choices={[progress.myEmptySlots.length]}
          aspectOf={() => aspect}
          onDone={shots => {
            setIsCameraOpen(false);
            targetRef.current = progress.myEmptySlots;
            void fillSlots(
              shots.map(
                (blob, i) =>
                  new File([blob], `같이찍기-${i + 1}.jpg`, {
                    type: "image/jpeg",
                  }),
              ),
            );
          }}
          onFallback={() => {
            setIsCameraOpen(false);
            pickFor(progress.myEmptySlots, cameraRef.current);
          }}
          onClose={() => setIsCameraOpen(false)}
        />
      )}
      {opened?.photo && (
        <ImageViewer
          images={filledSlots.map(slot => ({
            id: slot.photo!.id,
            url: slot.photo!.url,
            fileName: `운명의실-같이찍기-${slot.slot + 1}.jpg`,
          }))}
          index={Math.max(0, filledSlots.indexOf(opened))}
          title={isMine(opened) ? "내 칸" : `${partnerName} 칸`}
          actions={[
            {
              label: "바꾸기",
              shows: index => Boolean(filledSlots[index] && isMine(filledSlots[index])),
              onClick: index => {
                setOpenedSlot(undefined);
                pickFor([filledSlots[index]!.slot], fileRef.current);
              },
            },
            {
              label: "빼기",
              shows: index => Boolean(filledSlots[index] && isMine(filledSlots[index])),
              onClick: index => {
                setOpenedSlot(undefined);
                clear.mutate({ jam: jam.id, slot: filledSlots[index]!.slot }, { onError: reason => toast(errorText(reason), "error") });
              },
            },
          ]}
          onIndexChange={index => setOpenedSlot(filledSlots[index]?.slot)}
          onClose={() => setOpenedSlot(undefined)}
        />
      )}
      {isQuitting && (
        <ConfirmDialog
          title="같이 찍기를 그만둘까요?"
          description="두 사람이 칸에 넣은 사진도 같이 지워져요."
          confirmLabel="그만두기"
          workingLabel="그만두는 중"
          onConfirm={async () => {
            await remove.mutateAsync(jam.id);
            navigate("/gifts/booth", { replace: true });
          }}
          onClose={() => setIsQuitting(false)}
        />
      )}
    </main>
  );
};
