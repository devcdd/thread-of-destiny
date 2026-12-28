import { useEffect, useState } from "react";
import type { IPhoto } from "@/features/diary/api";
import { srcSetOf } from "@/features/diary/components/Photos";
import { VoicePlayer } from "@/features/diary/components/VoiceComment";
import type { IRecording } from "@/features/diary/voice";
import { cx } from "@/shared/ui/ui";

const PHOTO_WIDTH = 224;
const PHOTO_MAX_HEIGHT = 300;

/** 채팅의 사진. 받기 전에도 자리를 잡아 둬서 다 받았을 때 대화가 밀리지 않는다 */
export const PhotoBubble = ({ photo, scale, onOpen }: { photo: IPhoto; scale: number; onOpen: () => void }) => {
  const maxHeight = PHOTO_MAX_HEIGHT * scale;
  const width = Math.max(96, Math.min(PHOTO_WIDTH * scale, Math.round((maxHeight * photo.width) / photo.height)));
  return (
    <button type="button" data-opens-on-tap aria-label="사진 크게 보기" onClick={onOpen} className="max-w-[80%] overflow-hidden rounded-2xl bg-line active:opacity-70" style={{ width }}>
      <img
        src={photo.url}
        srcSet={srcSetOf(photo)}
        sizes={`${width}px`}
        alt=""
        draggable={false}
        className="w-full object-cover"
        style={{ aspectRatio: `${photo.width} / ${photo.height}`, maxHeight }}
      />
    </button>
  );
};

/** 파일의 미리 보기 주소. 화면에서 빠지면 메모리를 돌려준다 */
const useObjectUrl = (blob: Blob) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
};

export const OutgoingPhoto = ({ file, isDim }: { file: File; isDim: boolean }) => (
  <img src={useObjectUrl(file)} alt="보내는 사진" className={cx("min-h-24 w-[14em] max-w-[80%] rounded-2xl bg-line object-cover", isDim && "opacity-60")} style={{ maxHeight: PHOTO_MAX_HEIGHT }} />
);

export const VoiceBubble = ({ url, durationMs, wave, color, isDim = false }: { url: string | undefined; durationMs: number; wave?: string; color: string; isDim?: boolean }) => (
  <VoicePlayer
    url={url}
    durationMs={durationMs}
    wave={wave}
    color={color}
    label="음성 메시지"
    className={cx("w-[16em] max-w-[80%] rounded-2xl border border-line bg-card px-[0.625em] py-[0.5em]", isDim && "opacity-60")}
  />
);

export const OutgoingVoice = ({ recording, color, isDim }: { recording: IRecording; color: string; isDim: boolean }) => {
  // 주소가 아직 없을 때도 그려 둔다. 나중에 채워지면 맨 아래로 내려간 뒤에 말풍선이 커져서 가려진다.
  const url = useObjectUrl(recording.blob);
  return <VoiceBubble url={url} durationMs={recording.durationMs} wave={recording.wave} color={color} isDim={isDim} />;
};
