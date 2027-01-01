import { useState } from "react";
import { photosByDay, toViewerImage, type IMeetPhoto } from "@/features/pet/meet/photos";
import { venueLabelOf } from "@/features/pet/meet/venues";
import { useDeleteMeetPhotoMutation } from "@/features/pet/mutations";
import { useMeetPhotos } from "@/features/pet/queries";
import { formatWrittenDay } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadMore } from "@/shared/ui/LoadMore";
import { LoadState } from "@/shared/ui/LoadState";
import { AlbumIcon } from "./MeetIcons";

/** 크게 보다가 끝에서 이만큼 남으면 다음 쪽을 미리 받는다 */
const AHEAD = 3;

/** 사진첩. 둘이 만나기에서 찍어 남긴 사진을 찍은 날마다 묶어 보여 준다. 누르면 크게 보고, 내가 찍은 사진은 거기서 지운다 */
export const PhotoAlbumSheet = ({ partnerName, onClose }: { partnerName: string; onClose: () => void }) => {
  const query = useMeetPhotos();
  const photos = query.data?.pages.flatMap(page => page.items);
  const total = query.data?.pages[0]?.total ?? 0;
  const [openedId, setOpenedId] = useState<string>();
  const [deleting, setDeleting] = useState<IMeetPhoto>();
  const remove = useDeleteMeetPhotoMutation();
  const openedIndex = photos?.findIndex(({ id }) => id === openedId) ?? -1;
  const opened = photos?.[openedIndex];
  const whoOf = ({ mine }: IMeetPhoto) => (mine ? "내가" : josa(partnerName, "이", "가"));

  return (
    <>
      <BottomSheet label="사진첩" onClose={onClose}>
        {() => (
          <>
            <div className="sticky top-0 z-10 -mx-4 flex items-baseline justify-between gap-3 bg-card px-5 pb-2.5">
              <h2 className="text-[1.05rem] font-bold">사진첩</h2>
              {total > 0 && (
                <p className="text-[0.95rem] font-bold text-muted tabular-nums">
                  <span className="text-[1.25rem] text-ink">{total}</span>장
                </p>
              )}
            </div>
            {!photos ? (
              <LoadState query={query} />
            ) : photos.length === 0 ? (
              <div className="flex items-center gap-3 px-1 pt-1 pb-3">
                <AlbumIcon className="size-18 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[1rem] font-bold break-keep">아직 남긴 사진이 없어요</p>
                  <p className="mt-0.5 text-[0.85rem] leading-snug break-keep wrap-break-word text-muted">만나기에서 찍어 남긴 사진이 여기에 모여요. {josa(partnerName, "과", "와")} 둘만 볼 수 있어요.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-4">
                  {photosByDay(photos).map(({ day, photos: taken }) => (
                    <section key={day} aria-label={formatWrittenDay(taken[0]!.createdAt)}>
                      <h3 className="px-1 pb-1.5 text-[0.88rem] font-bold text-muted">{formatWrittenDay(taken[0]!.createdAt)}</h3>
                      <ul className="grid grid-cols-3 gap-2 lying:grid-cols-6">
                        {taken.map(photo => (
                          <li key={photo.id}>
                            <button
                              type="button"
                              aria-label={`${whoOf(photo)} 찍은 ${venueLabelOf(photo.venue, partnerName)} 사진`}
                              onClick={() => {
                                haptic("selection");
                                setOpenedId(photo.id);
                              }}
                              className="game-tile block aspect-3/4 w-full game-corner p-1.5 active:translate-y-0.5"
                            >
                              <img src={photo.thumbUrl} alt="" loading="lazy" draggable={false} className="size-full rounded-[0.7rem] object-cover" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
                <LoadMore query={query} />
              </>
            )}
          </>
        )}
      </BottomSheet>
      {photos && opened && (
        <ImageViewer
          images={photos.map(toViewerImage)}
          index={openedIndex}
          total={total}
          title={`${whoOf(opened)} 찍은 ${venueLabelOf(opened.venue, partnerName)}`}
          actions={[{ label: "지우기", shows: index => !!photos[index]?.mine, onClick: index => setDeleting(photos[index]) }]}
          onIndexChange={index => {
            setOpenedId(photos[index]!.id);
            if (index >= photos.length - AHEAD && query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          onClose={() => setOpenedId(undefined)}
        />
      )}
      {deleting && photos && (
        <ConfirmDialog
          title="사진을 지울까요?"
          description={`${partnerName}의 사진첩에서도 사라져요. 되돌릴 수 없어요.`}
          confirmLabel="지우기"
          workingLabel="지우는 중"
          isAboveViewer
          onConfirm={async () => {
            const at = photos.findIndex(({ id }) => id === deleting.id);
            await remove.mutateAsync(deleting.id);
            haptic("light");
            setOpenedId((photos[at + 1] ?? photos[at - 1])?.id);
          }}
          onClose={() => setDeleting(undefined)}
        />
      )}
    </>
  );
};
