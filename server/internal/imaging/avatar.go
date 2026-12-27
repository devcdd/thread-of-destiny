package imaging

import (
	"bytes"
	"image"
	"image/jpeg"
	"image/png"
)

const (
	// 프로필을 누르면 화면 가득 크게 보여 줘서, 작은 아이콘 크기에 맞추면 흐리다.
	AvatarSide    = 1000
	avatarQuality = 85
)

// ProcessAvatar는 원본의 가운데 정사각형을 잘라 한 변 AvatarSide 이하로 만든다. 다시 인코딩하므로 EXIF는 남지 않는다.
// 투명한 부분이 있으면 JPEG로 바꿀 때 검게 칠해져서 PNG로 두고, 나머지는 JPEG로 둔다.
// 회전은 줄인 뒤에 한다. 가운데 정사각형은 돌려도 같은 영역이라 큰 원본 전체를 돌리지 않아도 된다.
func ProcessAvatar(data []byte) ([]byte, string, error) {
	src, orientation, _, err := decode(data)
	if err != nil {
		return nil, "", err
	}
	b := src.Bounds()
	side := min(b.Dx(), b.Dy())
	x0, y0 := b.Min.X+(b.Dx()-side)/2, b.Min.Y+(b.Dy()-side)/2
	crop := image.Rect(x0, y0, x0+side, y0+side)
	square := image.NewRGBA(image.Rect(0, 0, min(side, AvatarSide), min(side, AvatarSide)))
	scaleInto(square, src, crop)
	out := orient(square, orientation)
	var buf bytes.Buffer
	if !out.Opaque() {
		if err := png.Encode(&buf, out); err != nil {
			return nil, "", err
		}
		return buf.Bytes(), "image/png", nil
	}
	if err := jpeg.Encode(&buf, out, &jpeg.Options{Quality: avatarQuality}); err != nil {
		return nil, "", err
	}
	return buf.Bytes(), "image/jpeg", nil
}
