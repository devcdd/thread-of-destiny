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

// 큰 원본은 FullSide보다 조금만 크게 만든다. 4000x3000이면 -race에서 한 테스트에 10초 넘게 걸린다.
func TestProcessPhoto(t *testing.T) {
	t.Parallel()
	big := image.NewRGBA(image.Rect(0, 0, 2000, 1500))
	jpg := encode(t, big, func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	got, err := ProcessPhoto(withOrientation(t, jpg, 6, binary.BigEndian), GradeFull)
	if err != nil {
		t.Fatal(err)
	}
	// 시계 방향으로 세웠으니 세로 사진이 된다.
	if got.Width != 1200 || got.Height != 1600 {
		t.Fatalf("크기 %dx%d", got.Width, got.Height)
	}
	thumb, _, err := image.DecodeConfig(bytes.NewReader(got.Thumb))
	if err != nil || thumb.Width != 360 || thumb.Height != 480 {
		t.Fatalf("썸네일 %v %v", thumb, err)
	}

	small := encode(t, image.NewRGBA(image.Rect(0, 0, 300, 200)), func(b *bytes.Buffer, m image.Image) error { return png.Encode(b, m) })
	if got, err := ProcessPhoto(small, GradeFull); err != nil || got.Width != 300 || got.Height != 200 {
		t.Fatalf("작은 PNG는 키우지 않는다: %v %v", got.Width, err)
	}

	gifBytes := encode(t, image.NewPaletted(image.Rect(0, 0, 10, 10), color.Palette{color.Black}), func(b *bytes.Buffer, m image.Image) error { return gif.Encode(b, m, nil) })
	if _, err := ProcessPhoto(gifBytes, GradeFull); err == nil {
		t.Fatal("GIF는 막아야 한다")
	}
	if _, err := ProcessPhoto([]byte("not an image"), GradeFull); err == nil {
		t.Fatal("이미지가 아니면 막아야 한다")
	}
}

func TestBoothKeepsUploadedJPEG(t *testing.T) {
	t.Parallel()
	jpg := encode(t, image.NewRGBA(image.Rect(0, 0, 1600, 2400)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, &jpeg.Options{Quality: 92}) })
	got, err := ProcessPhoto(jpg, GradeBooth)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got.Full, jpg) || got.Width != 1600 || got.Height != 2400 {
		t.Fatalf("줄여 올린 JPEG는 그대로 써야 한다: %dx%d 같음=%v", got.Width, got.Height, bytes.Equal(got.Full, jpg))
	}
	if thumb, _, err := image.DecodeConfig(bytes.NewReader(got.Thumb)); err != nil || thumb.Height != 480 {
		t.Fatalf("썸네일은 만들어야 한다: %v %v", thumb, err)
	}

	for name, data := range map[string][]byte{
		"회전값이 있는 JPEG": withOrientation(t, jpg, 6, binary.BigEndian),
		"긴 변이 넘는 JPEG": encode(t, image.NewRGBA(image.Rect(0, 0, 1600, 2600)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) }),
		"PNG":          encode(t, image.NewRGBA(image.Rect(0, 0, 160, 240)), func(b *bytes.Buffer, m image.Image) error { return png.Encode(b, m) }),
	} {
		got, err := ProcessPhoto(data, GradeBooth)
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Equal(got.Full, data) || max(got.Width, got.Height) > GradeBooth.Side {
			t.Fatalf("%s는 다시 만들어야 한다: %dx%d", name, got.Width, got.Height)
		}
	}
	if got, err := ProcessPhoto(jpg, GradeFull); err != nil || bytes.Equal(got.Full, jpg) {
		t.Fatalf("다른 사진은 그대로 두지 않는다: %v", err)
	}
}

func TestJpegFrame(t *testing.T) {
	jpg := encode(t, image.NewRGBA(image.Rect(0, 0, 16, 16)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	samples, components, progressive, ok := jpegFrame(jpg)
	if !ok || samples != 1.5 || components != 3 || progressive {
		t.Fatalf("Go 인코더는 4:2:0 베이스라인이다: %v %v %v %v", samples, components, progressive, ok)
	}
	// SOF0을 SOF2로 바꾸면 프로그레시브로 읽어야 한다.
	prog := bytes.Replace(jpg, []byte{0xFF, 0xC0}, []byte{0xFF, 0xC2}, 1)
	if _, _, progressive, ok := jpegFrame(prog); !ok || !progressive {
		t.Fatal("SOF2는 프로그레시브다")
	}
	if _, _, _, ok := jpegFrame([]byte{0xFF, 0xD8, 0xFF, 0xDA, 0, 2}); ok {
		t.Fatal("SOF가 없으면 모른다고 해야 한다")
	}
}

func TestCheckDecodeSize(t *testing.T) {
	jpg := encode(t, image.NewRGBA(image.Rect(0, 0, 16, 16)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	prog := bytes.Replace(jpg, []byte{0xFF, 0xC0}, []byte{0xFF, 0xC2}, 1)
	pngHeader := encode(t, image.NewRGBA(image.Rect(0, 0, 1, 1)), func(b *bytes.Buffer, m image.Image) error { return png.Encode(b, m) })
	cases := []struct {
		name   string
		data   []byte
		format string
		model  color.Model
		w, h   int
		ok     bool
	}{
		{"4800만 화소 베이스라인 JPEG", jpg, "jpeg", color.YCbCrModel, 8000, 6000, true},
		{"5천만 화소를 넘는 JPEG", jpg, "jpeg", color.YCbCrModel, 10000, 6000, false},
		{"2400만 화소 프로그레시브 JPEG", prog, "jpeg", color.YCbCrModel, 6000, 4000, true},
		{"3500만 화소 프로그레시브 JPEG", prog, "jpeg", color.YCbCrModel, 7000, 5000, false},
		{"3천만 화소 8비트 PNG", pngHeader, "png", color.NRGBAModel, 6000, 5000, true},
		{"3천만 화소 16비트 PNG", pngHeader, "png", color.NRGBA64Model, 6000, 5000, false},
	}
	for _, c := range cases {
		err := checkDecodeSize(c.data, image.Config{ColorModel: c.model, Width: c.w, Height: c.h}, c.format)
		if (err == nil) != c.ok {
			t.Errorf("%s: err=%v, want ok=%v", c.name, err, c.ok)
		}
	}
}

// 큰 원본을 두 단계로 줄여도 가장자리까지 칠해져야 한다. Transform이 마지막 줄을 빠뜨리면 검게 남는다.
func TestScaleIntoFillsEdges(t *testing.T) {
	t.Parallel()
	src := image.NewRGBA(image.Rect(0, 0, 2000, 1500))
	red := color.RGBA{R: 255, A: 255}
	for i := 0; i < len(src.Pix); i += 4 {
		copy(src.Pix[i:], []byte{red.R, red.G, red.B, red.A})
	}
	dst := resizeToFit(src, FullSide)
	b := dst.Bounds()
	for _, p := range []image.Point{{0, 0}, {b.Max.X - 1, 0}, {0, b.Max.Y - 1}, {b.Max.X - 1, b.Max.Y - 1}, {800, 600}} {
		if got := dst.RGBAAt(p.X, p.Y); got.R < 250 || got.G > 5 || got.A != 255 {
			t.Fatalf("%v: %v", p, got)
		}
	}
}

func TestSuperPhotoIsLargerAndLessCompressed(t *testing.T) {
	t.Parallel()
	// 긴 변만 SuperFullSide를 넘기면 돼서 화소가 적은 길쭉한 그림을 쓴다. 품질 차이가 파일 크기로 드러나게 단색으로 두지 않는다.
	src := image.NewRGBA(image.Rect(0, 0, 2600, 130))
	for i := range src.Pix {
		src.Pix[i] = uint8(i * 31 % 251)
	}
	jpg := encode(t, src, func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, &jpeg.Options{Quality: 95}) })
	super, err := ProcessPhoto(jpg, GradeSuper)
	if err != nil || super.Width != 2560 || super.Height != 128 {
		t.Fatalf("슈퍼 프리미엄 사진 크기 %dx%d, %v", super.Width, super.Height, err)
	}
	full, err := ProcessPhoto(jpg, GradeFull)
	if err != nil || full.Width != 1600 || full.Height != 80 {
		t.Fatalf("보통 사진 크기 %dx%d, %v", full.Width, full.Height, err)
	}
	if len(super.Full) <= len(full.Full) {
		t.Fatalf("슈퍼 프리미엄 사진이 더 커야 한다: %d <= %d", len(super.Full), len(full.Full))
	}
	thumb, _, err := image.DecodeConfig(bytes.NewReader(super.Thumb))
	if err != nil || thumb.Width != 480 || thumb.Height != 24 {
		t.Fatalf("썸네일은 등급과 상관없이 같아야 한다: %v %v", thumb, err)
	}
}

func TestFoodPhotoIsHalfSize(t *testing.T) {
	t.Parallel()
	jpg := encode(t, image.NewRGBA(image.Rect(0, 0, 1000, 750)), func(b *bytes.Buffer, m image.Image) error { return jpeg.Encode(b, m, nil) })
	got, err := ProcessPhoto(jpg, GradeFood)
	if err != nil || got.Width != 800 || got.Height != 600 {
		t.Fatalf("먹도감 사진 크기 %dx%d, %v", got.Width, got.Height, err)
	}
	thumb, _, err := image.DecodeConfig(bytes.NewReader(got.Thumb))
	if err != nil || thumb.Width != 480 || thumb.Height != 360 {
		t.Fatalf("썸네일 %v %v", thumb, err)
	}
}
