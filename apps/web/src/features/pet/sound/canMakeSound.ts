/**
 * 효과음을 내도 되는지. 업무모드는 채팅을 보는 동안이 아니어도 켜 둔 동안 내내 조용히 한다. 켜 둔 사람은 소리가 나면 곤란한 자리에 있다.
 * isShown은 소리를 내는 연인 키우기나 만나기가 맨 앞 화면인지다. 채팅이 위에 쌓이면 뒤에서 오른 레벨에도 소리를 내지 않는다
 */
export const canMakeSound = ({ isOn, isWorkMode, isQuiet, isShown }: { isOn: boolean; isWorkMode: boolean; isQuiet: boolean; isShown: boolean }) => isOn && !isWorkMode && !isQuiet && isShown;
