import { haptic } from "@/shared/lib/haptics";
import { CameraIcon, DoodleButton } from "./PetIcons";

/** 만나기에서 사진 찍는 화면(MeetCamera)을 여는 버튼. 사진첩은 그 화면 안에서 연다. */
export const MeetCameraButton = ({ onOpen }: { onOpen: () => void }) => (
  <DoodleButton
    label="사진 찍기"
    onClick={() => {
      haptic("selection");
      onOpen();
    }}
  >
    <CameraIcon className="size-8" />
  </DoodleButton>
);
