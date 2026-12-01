package main

import (
	"bytes"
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

func TestValidateAvatar(t *testing.T) {
	cases := []struct {
		name     string
		data     []byte
		wantType string
	}{
		{"png", encodeTestImage(t, 256, 256, pngEnc), "image/png"},
		{"jpeg", encodeTestImage(t, 256, 256, jpegEnc), "image/jpeg"},
		{"webp", tinyWebP, "image/webp"},
		{"최대 크기", encodeTestImage(t, avatarMaxSide, avatarMaxSide, pngEnc), "image/png"},
		{"가로 초과", encodeTestImage(t, avatarMaxSide+1, 10, pngEnc), ""},
		{"gif는 거부", encodeTestImage(t, 10, 10, gifEnc), ""},
		{"이미지 아님", []byte("<svg xmlns='http://www.w3.org/2000/svg'/>"), ""},
		{"빈 본문", nil, ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := validateAvatar(c.data)
			if c.wantType == "" {
				if err == nil {
					t.Fatalf("got %q, want error", got)
				}
				return
			}
			if err != nil || got != c.wantType {
				t.Fatalf("got (%q, %v), want %q", got, err, c.wantType)
			}
		})
	}
}

func TestProcessAvatar(t *testing.T) {
	// 가로로 긴 원본은 가운데 정사각형을 잘라 256×256 JPEG가 된다.
	out, err := processAvatar(encodeTestImage(t, 1600, 900, jpegEnc))
	if err != nil {
		t.Fatal(err)
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(out))
	if err != nil || format != "jpeg" || cfg.Width != avatarSide || cfg.Height != avatarSide {
		t.Fatalf("got %s %dx%d, %v", format, cfg.Width, cfg.Height, err)
	}
	// 작은 원본은 키우지 않는다.
	out, err = processAvatar(encodeTestImage(t, 100, 300, pngEnc))
	if err != nil {
		t.Fatal(err)
	}
	if cfg, _, _ := image.DecodeConfig(bytes.NewReader(out)); cfg.Width != 100 || cfg.Height != 100 {
		t.Errorf("작은 원본: %dx%d", cfg.Width, cfg.Height)
	}
	// 가운데만 빨갛게 칠한 원본을 자르면 결과 전체가 빨개야 한다. 왼쪽 위부터 자르면 검은 부분이 섞인다.
	src := image.NewRGBA(image.Rect(0, 0, 1200, 400))
	for y := 0; y < 400; y++ {
		for x := 400; x < 800; x++ {
			src.Set(x, y, color.RGBA{R: 255, A: 255})
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, src); err != nil {
		t.Fatal(err)
	}
	out, err = processAvatar(buf.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	cropped, _, err := image.Decode(bytes.NewReader(out))
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range []image.Point{{5, 5}, {128, 128}, {250, 250}} {
		if r, g, _, _ := cropped.At(p.X, p.Y).RGBA(); r>>8 < 200 || g>>8 > 60 {
			t.Errorf("%v는 가운데의 빨간 부분이어야 한다: r=%d g=%d", p, r>>8, g>>8)
		}
	}
	if _, err := processAvatar(encodeTestImage(t, 10, 10, gifEnc)); err == nil {
		t.Error("GIF는 막아야 한다")
	}
	if _, err := processAvatar([]byte("not an image")); err == nil {
		t.Error("이미지가 아니면 막아야 한다")
	}
}
