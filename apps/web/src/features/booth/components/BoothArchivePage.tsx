import { useEffect, useState } from "react";
import { navigate } from "@/app/router";
import type { IBoothJam, IBoothPreset, IBoothSheet } from "@/features/booth/api";
import { daysCaptionOf, frameTextOf } from "@/features/booth/caption";
import type { ISavedDraft } from "@/features/booth/draft";
import { loadPreviewFonts, loadTypefaces } from "@/features/booth/fonts";
import { FRAMES } from "@/features/booth/frames";
import { jamProgressOf } from "@/features/booth/jam";
import { LAYOUT_CHOICES } from "@/features/booth/layouts";
import { useCreateBoothJamMutation, useDeleteBoothDraftMutation, useDeleteBoothPresetMutation, useDeleteBoothSheetMutation, useSaveBoothPresetMutation } from "@/features/booth/mutations";
import { BOOTH_SHEET_PRICE } from "@/features/booth/price";
import { useBoothJams, useBoothPresets, useBoothSheets, useSavedBoothDrafts } from "@/features/booth/queries";
import { canEditAgain, styleOf, type IBoothStyle } from "@/features/booth/recipe";
import { errorText } from "@/shared/lib/errorText";
import type { IMe } from "@/shared/api/types";
import { formatDayLabel, formatRelativeTime, koreanDayOf } from "@/shared/lib/dates";
import { AuthorLegend } from "@/shared/ui/AuthorLegend";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { LoadState } from "@/shared/ui/LoadState";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { useToast } from "@/shared/ui/Toast";
import { Button, cx, Modal, PersonDots, TAP_AREA } from "@/shared/ui/ui";
import { BoothIcon } from "./BoothIcon";
import { Sheet } from "./Sheet";

const goBack = goBackOr("/gifts");

const make = () => navigate("/gifts/booth/new");

const openJam = (jam: IBoothJam) => navigate(`/gifts/booth/jam/${jam.id}`);

const makeWith = (preset: IBoothPreset) => navigate(`/gifts/booth/new?preset=${preset.id}`);

const MenuIcon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
    <path d={d} />
  </svg>
);

const TRASH = "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 10.5v6M13.8 10.5v6";
const BOOKMARK = "M7 4.5h10v15l-5-3.6-5 3.6Z";

const PREVIEW_MAX = { w: 54, h: 81 };
const PREVIEW_MAX_TALL = { w: 27, h: 81 };

/** 저장한 세팅 하나. 사진 자리는 비워 두고 프레임과 멘트, 글꼴만 그려서 무엇을 저장했는지 알아보게 한다 */
const PresetCard = ({ preset, style, me, onRemove }: { preset: IBoothPreset; style: IBoothStyle; me: IMe; onRemove: () => void }) => {
  const frame = FRAMES.find(each => each.id === style.frameId) ?? FRAMES[0]!;
  const choice = LAYOUT_CHOICES.find(each => each.id === style.layout);
  const text = frameTextOf({ mine: me.user.nickname, partner: me.partner?.nickname ?? "" }, me.today, style.caption, daysCaptionOf(me.couple?.startedOn, me.today));
  const count = choice ? `${choice.count}컷` : "";
  const name = count ? `${frame.name} ${count}` : frame.name;
  return (
    <li className="relative shrink-0">
      <button type="button" aria-label={`${name} 세팅으로 만들기`} onClick={() => makeWith(preset)} className="flex w-[5.5rem] flex-col items-center gap-1.5 rounded-2xl border border-line bg-card px-2 pt-3 pb-2 active:opacity-70">
        <span className="flex h-[81px] items-center">
          <Sheet frame={frame} layout={style.layout} tone={style.tone < frame.tones.length ? style.tone : 0} text={text} cells={[]} srcOf={() => ""} max={style.layout === "s4" ? PREVIEW_MAX_TALL : PREVIEW_MAX} />
        </span>
        <span className="flex w-full flex-col items-center leading-tight">
          <span className="w-full truncate text-center text-[0.75rem]">{frame.name}</span>
          {count && <span className="text-[0.68rem] text-muted">{count}</span>}
        </span>
      </button>
      <div className="absolute -top-1.5 -right-1.5">
        <button
          type="button"
          aria-label={`${name} 세팅 지우기`}
          onClick={onRemove}
          className={cx(TAP_AREA, "flex size-6 items-center justify-center rounded-full border border-line bg-card text-[0.85rem] leading-none text-muted shadow-sm active:opacity-60")}
        >
          ×
        </button>
      </div>
    </li>
  );
};

/** 저장한 세팅을 가로로 넘겨 본다. 누르면 그 세팅으로 사진 담기부터 새로 만든다 */
const PresetList = ({ presets, me, onRemove }: { presets: IBoothPreset[]; me: IMe; onRemove: (preset: IBoothPreset) => void }) => {
  const parsed = presets.flatMap(preset => {
    const style = styleOf(preset.style);
    return style ? [{ preset, style }] : [];
  });
  const hasFonts = parsed.some(({ style }) => style.caption.font.ko || style.caption.font.en);
  useEffect(() => (hasFonts ? loadTypefaces() : loadPreviewFonts()), [hasFonts]);
  if (parsed.length === 0) return null;
  return (
    <section className="mb-5">
      <h2 className="mb-2 px-1 text-[0.85rem] text-muted">저장한 세팅</h2>
      <ul className="-mx-3 flex gap-2 overflow-x-auto px-3 pt-1.5 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
        {parsed.map(({ preset, style }) => (
          <PresetCard key={preset.id} preset={preset} style={style} me={me} onRemove={() => onRemove(preset)} />
        ))}
      </ul>
    </section>
  );
};

/** 임시 저장한 네컷 하나. 칸에 넣은 사진을, 아직 넣기 전이면 담은 사진을 앞에서부터 보여 준다 */
const DraftRow = ({ draft, onRemove }: { draft: ISavedDraft; onRemove: () => void }) => {
  const [thumbs, setThumbs] = useState<string[]>([]);
  useEffect(() => {
    const placed = draft.cells.filter((key): key is string => key !== null);
    const photos = (placed.length > 0 ? placed : draft.picks).slice(0, 4).flatMap(key => draft.photos.find(photo => photo.key === key) ?? []);
    const made: string[] = [];
    setThumbs(
      photos.flatMap(photo => {
        if (!photo.blob) return photo.thumb ?? photo.src ?? [];
        const url = URL.createObjectURL(photo.blob);
        made.push(url);
        return url;
      }),
    );
    return () => made.forEach(url => URL.revokeObjectURL(url));
  }, [draft]);
  return (
    <li className="flex items-center rounded-2xl border border-line bg-card">
      <button type="button" onClick={() => navigate(`/gifts/booth/new?draft=${draft.savedId}`)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left active:opacity-70">
        <span className="flex shrink-0 gap-0.5">
          {thumbs.map((url, i) => (
            <img key={i} src={url} alt="" className="h-12 w-9 rounded-sm object-cover" />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <strong className="block truncate text-[0.95rem]">이어서 만들기</strong>
          <span className="block truncate text-[0.85rem] text-muted">
            사진 {draft.picks.length}장, {formatRelativeTime(new Date(draft.savedAt).toISOString())}
          </span>
        </span>
      </button>
      <button type="button" aria-label="임시 저장한 네컷 지우기" onClick={onRemove} className="flex size-11 shrink-0 items-center justify-center text-muted active:opacity-60">
        <MenuIcon d={TRASH} />
      </button>
    </li>
  );
};

/** 열어 둔 같이 찍기. 내가 채울 칸이 남았거나 다 차서 꾸밀 수 있는 것을 눈에 띄게 둔다 */
const JamList = ({ jams, me, partnerName }: { jams: IBoothJam[]; me: IMe; partnerName: string }) => (
  <section className="mb-5">
    <h2 className="mb-2 px-1 text-[0.85rem] text-muted">같이 찍는 중</h2>
    <ul className="flex flex-col gap-2">
      {jams.map(jam => {
        const progress = jamProgressOf(jam, me.user.id);
        const choice = LAYOUT_CHOICES.find(each => each.id === jam.layout);
        const status = progress.isFull ? (jam.draft ? "임시 저장한 것을 이어서 꾸며요" : "다 찼어요, 꾸며서 완성해요") : progress.myEmptySlots.length > 0 ? `내 칸 ${progress.myEmptySlots.length}개를 채워 주세요` : `${partnerName}님 차례예요`;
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
      <p className="mb-4 text-[0.95rem] leading-relaxed text-muted">
        칸을 번갈아 나눠서 각자 자기 칸을 찍어요. 다 차면 누구든 꾸며서 완성하고, 완성하는 사람이 실타래 {BOOTH_SHEET_PRICE.toLocaleString("ko-KR")}개를 써요. {partnerName}님에게 알림이 가요.
      </p>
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
 * 두 사람이 완성한 네컷을 최근 것부터 모아 보는 보관함. 눌러 크게 보고, 거기서 다시 꾸미거나 더보기 메뉴로 저장하고 세팅을 남기고 지운다. focusSheetId를 주면 그 네컷을 바로 연다.
 * 다시 꾸미기는 앱에 있는 사진으로만 만든 네컷에서 보인다. 열어 둔 같이 찍기와 저장한 세팅은 맨 위에 모아 둔다
 */
export const BoothArchivePage = ({ me, colors, focusSheetId }: { me: IMe; colors: { mine: string; partner: string }; focusSheetId?: string }) => {
  const toast = useToast();
  const sheetsQuery = useBoothSheets();
  const jams = useBoothJams().data ?? [];
  const remove = useDeleteBoothSheetMutation();
  const presets = useBoothPresets().data ?? [];
  const savePreset = useSaveBoothPresetMutation();
  const removePreset = useDeleteBoothPresetMutation();
  const [removingPreset, setRemovingPreset] = useState<IBoothPreset>();
  const drafts = useSavedBoothDrafts(me.user.id).data ?? [];
  const removeDraft = useDeleteBoothDraftMutation(me.user.id);
  const [removingDraft, setRemovingDraft] = useState<ISavedDraft>();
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
  const saveStyleOf = (sheet: IBoothSheet) => {
    const style = styleOf(sheet.recipe);
    if (!style) return;
    const isSaved = presets.some(preset => JSON.stringify(styleOf(preset.style)) === JSON.stringify(style));
    savePreset.mutate(style, {
      onSuccess: () => toast(isSaved ? "이미 저장한 세팅이에요" : "세팅을 저장했어요. 보관함 위에서 눌러 바로 만들 수 있어요"),
      onError: reason => toast(errorText(reason), "error"),
    });
  };
  // 지운 네컷 자리에는 다음 것을, 마지막이었으면 앞 것을 보여 주고, 남은 게 없으면 크게 보기를 닫는다.
  const neighborOf = (sheet: IBoothSheet) => {
    const at = sheets?.findIndex(each => each.id === sheet.id) ?? -1;
    return at < 0 ? undefined : (sheets?.[at + 1] ?? sheets?.[at - 1]);
  };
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
      {drafts.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-2 px-1 text-[0.85rem] text-muted">이 기기에 임시 저장한 네컷</h2>
          <ul className="flex flex-col gap-2">
            {drafts.map(draft => (
              <DraftRow key={draft.savedId} draft={draft} onRemove={() => setRemovingDraft(draft)} />
            ))}
          </ul>
        </section>
      )}
      {presets.length > 0 && <PresetList presets={presets} me={me} onRemove={setRemovingPreset} />}
      {!sheets && <LoadState query={sheetsQuery} />}
      {sheets?.length === 0 && jams.length === 0 && drafts.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <BoothIcon className="size-14" />
          <p className="leading-relaxed text-muted">
            아직 만든 네컷이 없어요
            <br />
            완성한 네컷은 여기에 모여요
            <br />
            <span className="text-[0.9rem]">한 장에 실타래 {BOOTH_SHEET_PRICE.toLocaleString("ko-KR")}개가 들어요</span>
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
              shows: index => canEditAgain(sheets[index]!),
              onClick: index => navigate(`/gifts/booth/new?edit=${sheets[index]!.id}`),
            },
          ]}
          menu={[
            {
              label: "세팅 저장",
              icon: <MenuIcon d={BOOKMARK} />,
              shows: index => styleOf(sheets[index]?.recipe) !== undefined,
              disabled: savePreset.isPending,
              onClick: index => saveStyleOf(sheets[index]!),
            },
            { label: "지우기", icon: <MenuIcon d={TRASH} />, isDanger: true, onClick: index => setRemoving(sheets[index]) },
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
          isAboveViewer
          onConfirm={async () => {
            const next = neighborOf(removing);
            await remove.mutateAsync(removing.id);
            setOpenedId(openedId === removing.id ? next?.id : openedId);
            toast("네컷을 지웠어요");
          }}
          onClose={() => setRemoving(undefined)}
        />
      )}
      {removingDraft && (
        <ConfirmDialog
          title="임시 저장한 네컷을 지울까요?"
          description="담은 사진과 꾸민 것이 이 기기에서 사라져요. 끄적끄적에 있는 사진은 그대로 남아요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await removeDraft.mutateAsync(removingDraft.savedId);
            toast("임시 저장한 네컷을 지웠어요");
          }}
          onClose={() => setRemovingDraft(undefined)}
        />
      )}
      {removingPreset && (
        <ConfirmDialog
          title="이 세팅을 지울까요?"
          description="두 사람 모두의 저장한 세팅에서 사라져요. 이 세팅으로 만든 네컷은 그대로 남아요."
          confirmLabel="지우기"
          workingLabel="지우는 중"
          onConfirm={async () => {
            await removePreset.mutateAsync(removingPreset.id);
            toast("세팅을 지웠어요");
          }}
          onClose={() => setRemovingPreset(undefined)}
        />
      )}
    </main>
  );
};
