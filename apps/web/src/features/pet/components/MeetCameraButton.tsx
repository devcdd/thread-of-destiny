import { haptic } from "@/shared/lib/haptics";
import { CameraIcon, DoodleButton } from "./PetIcons";

/** 만나기에서 사진 찍는 화면(MeetCamera)을 여는 버튼. 사진첩은 그 화면 안에서 연다. 위쪽 줄에 놓고, 줄이 좁으면 장소 이름이 잘리지 않게 줄 아래 오른쪽으로 내려간다 */
export const MeetCameraButton = ({ isCrowded, onOpen }: { isCrowded: boolean; onOpen: () => void }) => (
  <span className={isCrowded ? "absolute top-full right-3 mt-2" : "max-[359px]:absolute max-[359px]:top-full max-[359px]:right-3 max-[359px]:mt-2"}>
    <DoodleButton
      label="사진 찍기"
      onClick={() => {
        haptic("selection");
        onOpen();
      }}
    >
      <CameraIcon className="size-8" />
    </DoodleButton>
  </span>
);
