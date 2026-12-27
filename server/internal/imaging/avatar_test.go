package imaging

import (
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"testing"
)

func encodeTestImage(t *testing.T, w, h int, enc func(*bytes.Buffer, image.Image) error) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := enc(&buf, image.NewRGBA(image.Rect(0, 0, w, h))); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func pngEnc(b *bytes.Buffer, m image.Image) error  { return png.Encode(b, m) }
func jpegEnc(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) }
func gifEnc(b *bytes.Buffer, m image.Image) error  { return gif.Encode(b, m, nil) }

// RIFF/WEBP 헤더와 VP8L 비트스트림으로 된 1×1 투명 픽셀. x/image에는 WebP 인코더가 없어서 바이트를 박아 둔다.
var tinyWebP = []byte{
	0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
	0x56, 0x50, 0x38, 0x4c, 0x0d, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00,
	0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0x00,
}

// 줄이는 길을 타면서도 -race에서 느리지 않게, 원본은 AvatarSide보다 조금만 크게 만든다.
func TestProcessAvatar(t *testing.T) {
	t.Parallel()
	// 가로로 긴 원본은 가운데 정사각형을 잘라 한 변 AvatarSide인 JPEG가 된다.
	out, contentType, err := ProcessAvatar(encodeTestImage(t, 1100, AvatarSide+1, jpegEnc))
	if err != nil {
		t.Fatal(err)
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(out))
	if err != nil || format != "jpeg" || contentType != "image/jpeg" || cfg.Width != AvatarSide || cfg.Height != AvatarSide {
		t.Fatalf("got %s %dx%d, %v", format, cfg.Width, cfg.Height, err)
	}
	// 작은 원본은 키우지 않는다.
	out, _, err = ProcessAvatar(encodeTestImage(t, 100, 300, pngEnc))
	if err != nil {
		t.Fatal(err)
	}
	if cfg, _, _ := image.DecodeConfig(bytes.NewReader(out)); cfg.Width != 100 || cfg.Height != 100 {
		t.Errorf("작은 원본: %dx%d", cfg.Width, cfg.Height)
	}
	// 가운데만 빨갛게 칠한 원본을 자르면 결과 전체가 빨개야 한다. 왼쪽 위부터 자르면 검은 부분이 섞인다.
	const third = 110
	src := image.NewRGBA(image.Rect(0, 0, third*3, third))
	for y := range third {
		for x := third; x < third*2; x++ {
			src.SetRGBA(x, y, color.RGBA{R: 255, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, src); err != nil {
		t.Fatal(err)
	}
	out, _, err = ProcessAvatar(buf.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	cropped, _, err := image.Decode(bytes.NewReader(out))
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range []image.Point{{5, 5}, {third / 2, third / 2}, {third - 6, third - 6}} {
		if r, g, _, _ := cropped.At(p.X, p.Y).RGBA(); r>>8 < 200 || g>>8 > 60 {
			t.Errorf("%v는 가운데의 빨간 부분이어야 한다: r=%d g=%d", p, r>>8, g>>8)
		}
	}
	if _, _, err := ProcessAvatar(encodeTestImage(t, 10, 10, gifEnc)); err == nil {
		t.Error("GIF는 막아야 한다")
	}
	if _, _, err := ProcessAvatar([]byte("not an image")); err == nil {
		t.Error("이미지가 아니면 막아야 한다")
	}
}

// 작은 이미지도 다시 인코딩해서 EXIF(촬영 위치)를 남기지 않는다.
func TestProcessAvatarStripsExif(t *testing.T) {
	small := withOrientation(t, encodeTestImage(t, 64, 64, jpegEnc), 1, binary.BigEndian)
	if !bytes.Contains(small, []byte("Exif")) {
		t.Fatal("시험용 원본에 EXIF가 있어야 한다")
	}
	out, contentType, err := ProcessAvatar(small)
	if err != nil || contentType != "image/jpeg" {
		t.Fatalf("%s %v", contentType, err)
	}
	if bytes.Contains(out, []byte("Exif")) {
		t.Fatal("EXIF가 남았다")
	}
}

// 투명한 PNG와 WebP는 JPEG로 바꾸면 검게 칠해져서 PNG로 둔다.
func TestProcessAvatarKeepsTransparency(t *testing.T) {
	for name, data := range map[string][]byte{"png": encodeTestImage(t, 40, 40, pngEnc), "webp": tinyWebP} {
		out, contentType, err := ProcessAvatar(data)
		if err != nil || contentType != "image/png" {
			t.Fatalf("%s: %s %v", name, contentType, err)
		}
		img, err := png.Decode(bytes.NewReader(out))
		if err != nil {
			t.Fatal(err)
		}
		if _, _, _, a := img.At(0, 0).RGBA(); a != 0 {
			t.Fatalf("%s: 투명해야 한다: %d", name, a)
		}
	}
}
