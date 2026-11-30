package main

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

func TestFitSize(t *testing.T) {
	cases := []struct{ w, h, side, wantW, wantH int }{
		{4032, 3024, 1600, 1600, 1200},
		{3024, 4032, 1600, 1200, 1600},
		{800, 600, 1600, 800, 600},
		{10000, 10, 1600, 1600, 1},
	}
	for _, c := range cases {
		if w, h := fitSize(c.w, c.h, c.side); w != c.wantW || h != c.wantH {
			t.Errorf("fitSize(%d,%d,%d) = %d,%d, want %d,%d", c.w, c.h, c.side, w, h, c.wantW, c.wantH)
		}
	}
}

// withOrientation은 JPEG 바이트 앞(SOI 뒤)에 회전값만 든 EXIF 조각을 끼워 넣는다.
func withOrientation(t *testing.T, jpg []byte, orientation uint16, order binary.ByteOrder) []byte {
	t.Helper()
	tiff := make([]byte, 8+2+12+4)
	if order == binary.LittleEndian {
		copy(tiff, "II")
	} else {
		copy(tiff, "MM")
	}
	order.PutUint16(tiff[2:], 42)
	order.PutUint32(tiff[4:], 8)
	order.PutUint16(tiff[8:], 1)
	order.PutUint16(tiff[10:], 0x0112)
	order.PutUint16(tiff[12:], 3)
	order.PutUint32(tiff[14:], 1)
	order.PutUint16(tiff[18:], orientation)
	payload := append([]byte("Exif\x00\x00"), tiff...)
	segment := []byte{0xFF, 0xE1, 0, 0}
	binary.BigEndian.PutUint16(segment[2:], uint16(len(payload)+2))
	segment = append(segment, payload...)
	out := append([]byte{}, jpg[:2]...)
	out = append(out, segment...)
	return append(out, jpg[2:]...)
}

func encode(t *testing.T, img image.Image, enc func(*bytes.Buffer, image.Image) error) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := enc(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestJpegOrientation(t *testing.T) {
	base := encode(t, image.NewRGBA(image.Rect(0, 0, 4, 2)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	if got := jpegOrientation(base); got != 1 {
		t.Fatalf("EXIF가 없으면 1이어야 한다: %d", got)
	}
	for _, order := range []binary.ByteOrder{binary.LittleEndian, binary.BigEndian} {
		if got := jpegOrientation(withOrientation(t, base, 6, order)); got != 6 {
			t.Fatalf("%v: got %d, want 6", order, got)
		}
	}
	if got := jpegOrientation([]byte{0xFF, 0xD8, 0xFF, 0xE1, 0xFF}); got != 1 {
		t.Fatalf("깨진 헤더는 1이어야 한다: %d", got)
	}
}

func TestOrientRotatesPixels(t *testing.T) {
	// 가로 2, 세로 1. 왼쪽이 빨강, 오른쪽이 파랑이다.
	src := image.NewRGBA(image.Rect(0, 0, 2, 1))
	red, blue := color.RGBA{255, 0, 0, 255}, color.RGBA{0, 0, 255, 255}
	src.Set(0, 0, red)
	src.Set(1, 0, blue)
	// 6은 시계 방향 90도: 세로로 서고 빨강이 위로 간다.
	got := orient(src, 6)
	if b := got.Bounds(); b.Dx() != 1 || b.Dy() != 2 {
		t.Fatalf("크기 %v", b)
	}
	if got.RGBAAt(0, 0) != red || got.RGBAAt(0, 1) != blue {
		t.Fatalf("픽셀 위치가 틀렸다: %v %v", got.RGBAAt(0, 0), got.RGBAAt(0, 1))
	}
	// 3은 180도: 좌우가 뒤집힌다.
	got = orient(src, 3)
	if got.RGBAAt(0, 0) != blue || got.RGBAAt(1, 0) != red {
		t.Fatal("180도 회전이 틀렸다")
	}
}

func TestProcessPhoto(t *testing.T) {
	big := image.NewRGBA(image.Rect(0, 0, 4000, 3000))
	jpg := encode(t, big, func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	got, err := processPhoto(withOrientation(t, jpg, 6, binary.BigEndian))
	if err != nil {
		t.Fatal(err)
	}
	// 시계 방향으로 세웠으니 세로 사진이 된다.
	if got.width != 1200 || got.height != 1600 {
		t.Fatalf("크기 %dx%d", got.width, got.height)
	}
	thumb, _, err := image.DecodeConfig(bytes.NewReader(got.thumb))
	if err != nil || thumb.Width != 360 || thumb.Height != 480 {
		t.Fatalf("썸네일 %v %v", thumb, err)
	}

	small := encode(t, image.NewRGBA(image.Rect(0, 0, 300, 200)), func(b *bytes.Buffer, m image.Image) error { return png.Encode(b, m) })
	if got, err := processPhoto(small); err != nil || got.width != 300 || got.height != 200 {
		t.Fatalf("작은 PNG는 키우지 않는다: %v %v", got.width, err)
	}

	gifBytes := encode(t, image.NewPaletted(image.Rect(0, 0, 10, 10), color.Palette{color.Black}), func(b *bytes.Buffer, m image.Image) error { return gif.Encode(b, m, nil) })
	if _, err := processPhoto(gifBytes); err == nil {
		t.Fatal("GIF는 막아야 한다")
	}
	if _, err := processPhoto([]byte("not an image")); err == nil {
		t.Fatal("이미지가 아니면 막아야 한다")
	}
}
