import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type RefObject } from "react";
import type { IFinder, IMeetHud, TDuo, TEmote, TMeetStage } from "@/features/pet/meet/meetStage";
import { encodeSnap, finderIn, SNAP_SIDE } from "@/features/pet/meet/snapshot";
import type { TVenueId } from "@/features/pet/meet/venueIds";
import { useKeepMeetPhotoMutation } from "@/features/pet/mutations";
import { useMeetPhotos } from "@/features/pet/queries";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { useEscapeKey } from "@/shared/hooks/useEscapeKey";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { newId } from "@/shared/lib/newId";
import { useToast } from "@/shared/ui/Toast";
import { AlbumIcon, CheerIcon, DanceIcon, FiveIcon, HeartEmoteIcon, HopIcon, WaveIcon } from "./MeetIcons";
import { BackIcon, CameraIcon, DoodleButton, HugIcon, LoveIcon, NearIcon, PatIcon, WholeIcon } from "./PetIcons";
import { PhotoAlbumSheet } from "./PhotoAlbumSheet";

type TFrame = Omit<IFinder, "isNear">;
type TIcon = ComponentType<{ className?: string }>;

const DUO_POSES: readonly { name: TDuo; label: string; Icon: TIcon }[] = [
  { name: "embrace", label: "안아주기", Icon: HugIcon },
  { name: "kiss", label: "뽀뽀", Icon: LoveIcon },
  { name: "stroke", label: "쓰다듬기", Icon: PatIcon },
  { name: "five", label: "하이파이브", Icon: FiveIcon },
];

const POSES: readonly { name: TEmote; label: string; Icon: TIcon }[] = [
  { name: "wave", label: "인사", Icon: WaveIcon },
  { name: "hop", label: "폴짝", Icon: HopIcon },
  { name: "dance", label: "춤추기", Icon: DanceIcon },
  { name: "love", label: "하트", Icon: HeartEmoteIcon },
  { name: "cheer", label: "신나", Icon: CheerIcon },
];

interface IShot {
  /** 답을 못 받고 다시 남겨도 한 장만 남게 찍을 때 정한다 */
  id: string;
  venue: TVenueId;
  blob: Blob;
  url: string;
}

/**
 * 만나기의 장면을 사진으로 찍는 화면. 네모만 비워 두고 둘레를 종이색으로 가리고, 카메라는 meetStage가 네모 안에 캐릭터를 담는다.
 * 네모 안을 누르면 평소처럼 걸어간다. 찍으면 같은 자리에 미리 보여 주고, 남기기를 눌러야 사진첩에 올라간다
 */
export const MeetCamera = ({ stageRef, hud, partnerName, onClose }: { stageRef: RefObject<TMeetStage | undefined>; hud: IMeetHud; partnerName: string; onClose: () => void }) => {
  const slotRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<TFrame>();
  const [isNear, setIsNear] = useState(true);
  const [isSnapping, setIsSnapping] = useState(false);
  const [shot, setShot] = useState<IShot>();
  const [isAlbumOpen, setIsAlbumOpen] = useState(false);
  const isGoneRef = useRef(false);
  const keep = useKeepMeetPhotoMutation();
  const latest = useMeetPhotos().data?.pages[0]?.items[0];
  const toast = useToast();

  useLayoutEffect(() => {
    const slot = slotRef.current!;
    const measure = () => setFrame(finderIn({ left: slot.offsetLeft, top: slot.offsetTop, width: slot.offsetWidth, height: slot.offsetHeight }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (frame && frame.width > 0) stageRef.current?.setFinder({ ...frame, isNear });
  }, [stageRef, frame, isNear]);

  useLayoutEffect(() => {
    isGoneRef.current = false;
    return () => {
      isGoneRef.current = true;
      // 화면을 통째로 나갈 때는 stage가 먼저 치워져서 비어 있다.
      stageRef.current?.setFinder(undefined);
    };
  }, [stageRef]);

  useEffect(() => shot && (() => URL.revokeObjectURL(shot.url)), [shot]);

  const retake = () => {
    if (!keep.isPending) setShot(undefined);
  };
  useEscapeKey(shot ? retake : onClose);

  const snap = async () => {
    setIsSnapping(true);
    try {
      const { venue } = hud;
      const image = await stageRef.current?.snap(SNAP_SIDE);
      const blob = image && (await encodeSnap(image));
      if (isGoneRef.current) return;
      if (!blob) return toast("지금은 찍을 수 없어요. 잠시 뒤에 다시 찍어 주세요", "warning");
      haptic("medium");
      setShot({ id: newId(), venue, blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      haptic("error");
      toast(errorText(error), "error");
    } finally {
      setIsSnapping(false);
    }
  };

  const keepShot = ({ id, venue, blob }: IShot) =>
    keep.mutate(
      { id, venue, blob },
      {
        onSuccess: () => {
          haptic("success");
          toast("사진첩에 남겼어요");
          setShot(undefined);
        },
        onError: error => {
          haptic("error");
          toast(errorText(error), "error");
        },
      },
    );

  return (
    <>
      <section aria-label="사진 찍기" className="pointer-events-none absolute inset-0 z-10 flex flex-col overflow-hidden text-ink select-none lying:flex-row">
        {frame && (
          <div
            aria-hidden
            className="absolute rounded-lg shadow-[0_0_0_200vmax_var(--color-paper)] outline-(length:--game-line-width) outline-(--game-line) outline-solid"
            style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
          />
        )}
        {frame && shot && (
          <img
            src={shot.url}
            alt="방금 찍은 사진"
            draggable={false}
            className="pointer-events-auto absolute rounded-lg object-cover outline-(length:--game-line-width) outline-(--game-line) outline-solid motion-safe:animate-[fade-in_150ms_ease-out]"
            style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
          />
        )}

        <div className="pointer-events-auto relative flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 lying:flex-col lying:py-3 lying:pr-2 lying:pl-[max(0.75rem,env(safe-area-inset-left))]">
          <DoodleButton label="사진 그만 찍기" disabled={keep.isPending} className="disabled:opacity-45" onClick={onClose}>
            <BackIcon className="size-8" />
          </DoodleButton>
          <p className="min-w-0 truncate text-[1rem] font-bold lying:sr-only">{shot ? "이 사진을 남길까요?" : "사진 찍기"}</p>
          <DoodleButton label={isNear ? "멀리서 담기" : "가까이 담기"} className={shot && "invisible"} onClick={() => setIsNear(prev => !prev)}>
            {isNear ? <WholeIcon className="size-8" /> : <NearIcon className="size-8" />}
          </DoodleButton>
        </div>

        {/* 네모 위를 누르면 그 아래의 canvas가 받아서 걸어간다. */}
        <div ref={slotRef} className="mx-3 min-h-0 min-w-0 flex-1 lying:mx-0 lying:my-3" />

        <div className="pointer-events-auto relative flex flex-col gap-2 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] lying:w-76 lying:justify-center lying:pr-[max(0.75rem,env(safe-area-inset-right))]">
          {shot ? (
            <div className="flex h-15 items-center gap-2.5">
              <button type="button" disabled={keep.isPending} onClick={retake} className="game-key h-12 min-w-0 flex-1 rounded-full text-[1rem] font-bold disabled:opacity-45">
                다시 찍기
              </button>
              <button type="button" autoFocus disabled={keep.isPending} onClick={() => keepShot(shot)} className="game-key h-12 min-w-0 flex-1 rounded-full text-[1rem] font-bold [--key:#ffb65c] disabled:opacity-45">
                {keep.isPending ? "남기는 중" : "남기기"}
              </button>
            </div>
          ) : (
            <div role="group" aria-label="포즈" className="-mx-3 flex h-15 overflow-x-auto overscroll-contain px-3 [scrollbar-width:none] *:first:ml-auto *:last:mr-auto">
              {hud.isMateNear && DUO_POSES.map(({ name, label, Icon }) => <PoseButton key={name} label={label} Icon={Icon} hasOwnSound onPress={() => stageRef.current?.duo(name)} />)}
              {POSES.map(({ name, label, Icon }) => (
                <PoseButton key={name} label={label} Icon={Icon} onPress={() => stageRef.current?.emote(name)} />
              ))}
            </div>
          )}
          <div className="grid grid-cols-3 items-center">
            <button
              type="button"
              aria-label="사진첩"
              onClick={() => {
                haptic("selection");
                setIsAlbumOpen(true);
              }}
              className="game-key flex size-13 items-center justify-center overflow-hidden rounded-2xl p-1"
            >
              {latest ? <img src={latest.thumbUrl} alt="" draggable={false} className="size-full rounded-xl object-cover" /> : <AlbumIcon className="size-9" />}
            </button>
            <button
              type="button"
              autoFocus
              aria-label="찍기"
              disabled={isSnapping || !!shot}
              onClick={() => void snap()}
              className="game-key flex size-18 items-center justify-center justify-self-center rounded-full [--key:#ffb9c9] disabled:opacity-45"
            >
              <CameraIcon className="size-12" />
            </button>
          </div>
        </div>

      </section>
      {/* 안에 두면 z-index가 이 화면에 갇혀서 찾은 것을 알리는 카드가 사진첩 위에 뜬다. */}
      {isAlbumOpen && <PhotoAlbumSheet partnerName={partnerName} onClose={() => setIsAlbumOpen(false)} />}
    </>
  );
};

const PoseButton = ({ label, Icon, hasOwnSound, onPress }: { label: string; Icon: TIcon; hasOwnSound?: boolean; onPress: () => void }) => (
  <button type="button" {...(hasOwnSound && OWN_SOUND)} onClick={onPress} className="group flex w-14 shrink-0 flex-col items-center">
    <span className="game-key flex size-11 items-center justify-center rounded-full group-active:translate-y-0.5">
      <Icon className="size-7" />
    </span>
    <span className="mt-0.5 text-[0.66rem] leading-tight font-bold whitespace-nowrap">{label}</span>
  </button>
);
