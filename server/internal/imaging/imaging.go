// Package imaging은 올린 사진을 줄인다. 원본(최대 20MB)을 받아 긴 변 1600px(슈퍼 프리미엄은 2560px) 본 사진과 480px 썸네일을 JPEG로 만든다.
// Go 표준 라이브러리에는 WebP 인코더가 없고 서버에 libvips도 없어서 JPEG로 저장한다.
// 다시 인코딩하면서 EXIF(촬영 위치 등)는 사라지고, 회전값만 읽어서 픽셀에 반영한다.
package imaging

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	_ "image/png"

	"golang.org/x/image/draw"
	"golang.org/x/image/math/f64"
	_ "golang.org/x/image/webp"
)

const (
	MaxBytes       = 20 << 20
	photoMaxPixels = 50_000_000
	// 디코딩한 이미지가 차지할 메모리 상한. 4800만 화소 JPEG(4:2:0)는 72MB지만 같은 화소의 16비트 PNG는 384MB,
	// 프로그레시브 JPEG는 계수를 int32로 들고 있어서 화소당 7.5바이트 넘게 쓴다. 변환 두 개가 동시에 돌아도
	// 서버(1.8GB)가 버티게 화소 수와 따로 막는다.
	photoMaxDecodedBytes = 200 << 20
	FullSide             = 1600
	// 슈퍼 프리미엄이 올린 끄적끄적 사진의 긴 변. 화소 수가 FullSide의 2.56배다.
	SuperFullSide = 2560
	// 먹도감 사진은 카드와 편집 창에서만 작게 보여서 끄적끄적 사진의 절반으로 둔다.
	FoodSide = 800
	// 놀도감 포스터도 카드와 편집 창에서만 보여서 먹도감 사진과 같게 둔다.
	PosterSide = 800
	// 네컷 저장본의 긴 변. 웹이 이 크기로 만들어 올려서 다시 줄이지 않는다.
	BoothSide = 2400
	// 같이 찍기 칸에 넣는 사진의 긴 변. 저장본 칸보다 크게 둬서 자리 맞추기에서 키워도 덜 흐리다. 웹이 이 크기로 줄여 올린다.
	BoothPhotoSide = 2048
	photoThumbSide = 480
	photoQuality   = 82
	superQuality   = 90
	thumbQuality   = 78
)

// Grade는 본 사진을 줄일 긴 변과 JPEG 품질이다.
type Grade struct {
	Side, Quality int
	// 이미 Side 안으로 줄여 바로 세운 JPEG면 다시 인코딩하지 않고 받은 바이트를 그대로 본 사진으로 쓴다. 다시 인코딩하면 크기는 그대로인데 화질만 한 번 더 깎인다.
	KeepJPEG bool
}

var (
	GradeFull   = Grade{Side: FullSide, Quality: photoQuality}
	GradeSuper  = Grade{Side: SuperFullSide, Quality: superQuality}
	GradeFood   = Grade{Side: FoodSide, Quality: photoQuality}
	GradePoster = Grade{Side: PosterSide, Quality: photoQuality}
	// 네컷은 보관함에 남기고 사진 보관함에도 저장하는 원본이라 화질을 높게 둔다. 웹이 긴 변 BoothSide JPEG로 만들어 올린다.
	GradeBooth      = Grade{Side: BoothSide, Quality: superQuality, KeepJPEG: true}
	GradeBoothPhoto = Grade{Side: BoothPhotoSide, Quality: superQuality, KeepJPEG: true}
)

// Photo는 저장할 본 사진과 썸네일의 JPEG 바이트, 그리고 본 사진의 크기다.
type Photo struct {
	Full, Thumb   []byte
	Width, Height int
}

// Size는 디스크에 쓰는 바이트 수다.
func (p Photo) Size() int { return len(p.Full) + len(p.Thumb) }

// ProcessPhoto는 원본을 디코딩해서 바로 세우고, 긴 변이 grade.Side를 넘지 않는 사진과 썸네일 두 크기로 줄인다.
func ProcessPhoto(data []byte, grade Grade) (Photo, error) {
	src, orientation, format, err := decode(data)
	if err != nil {
		return Photo{}, err
	}
	var full image.Image
	var fullBytes []byte
	if b := src.Bounds(); grade.KeepJPEG && format == "jpeg" && orientation == 1 && b.Dx() <= grade.Side && b.Dy() <= grade.Side {
		full, fullBytes = src, data
	} else {
		resized := orient(resizeToFit(src, grade.Side), orientation)
		var fullBuf bytes.Buffer
		if err := jpeg.Encode(&fullBuf, resized, &jpeg.Options{Quality: grade.Quality}); err != nil {
			return Photo{}, err
		}
		full, fullBytes = resized, fullBuf.Bytes()
	}
	var thumbBuf bytes.Buffer
	if err := jpeg.Encode(&thumbBuf, resizeToFit(full, photoThumbSide), &jpeg.Options{Quality: thumbQuality}); err != nil {
		return Photo{}, err
	}
	b := full.Bounds()
	return Photo{Full: fullBytes, Thumb: thumbBuf.Bytes(), Width: b.Dx(), Height: b.Dy()}, nil
}

// decode는 JPEG, PNG, WebP 원본을 풀고 EXIF 회전값과 형식을 함께 준다. 풀었을 때 메모리를 너무 많이 쓸 사진은 풀지 않고 거절한다.
func decode(data []byte) (image.Image, int, string, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return nil, 0, "", errors.New("사진 파일을 읽지 못했어요. JPEG, PNG, WebP 사진만 올릴 수 있어요")
	}
	switch format {
	case "jpeg", "png", "webp":
	default:
		return nil, 0, "", errors.New("JPEG, PNG, WebP 사진만 올릴 수 있어요")
	}
	if err := checkDecodeSize(data, cfg, format); err != nil {
		return nil, 0, "", err
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, 0, "", errors.New("사진 파일을 읽지 못했어요")
	}
	orientation := 1
	if format == "jpeg" {
		orientation = jpegOrientation(data)
	}
	return src, orientation, format, nil
}

// fitSize는 긴 변이 side를 넘지 않게 비율을 지켜 줄인 크기다. 작은 사진은 키우지 않는다.
func fitSize(w, h, side int) (int, int) {
	if w <= side && h <= side {
		return w, h
	}
	if w >= h {
		return side, max(1, h*side/w)
	}
	return max(1, w*side/h), side
}

func resizeToFit(src image.Image, side int) *image.RGBA {
	b := src.Bounds()
	w, h := fitSize(b.Dx(), b.Dy(), side)
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	scaleInto(dst, src, b)
	return dst
}

// scaleInto는 src의 sr 영역을 dst 크기에 맞춰 줄인다.
// CatmullRom.Scale은 "결과 폭 × 원본 높이 × 32바이트" 임시 버퍼를 잡아서 4800만 화소 사진 하나에 300MB를 쓴다.
// 그래서 큰 원본은 ApproxBiLinear로 결과의 2배까지 먼저 줄이고, 임시 버퍼가 없는 Transform으로 마무리한다.
func scaleInto(dst *image.RGBA, src image.Image, sr image.Rectangle) {
	dw, dh := dst.Bounds().Dx(), dst.Bounds().Dy()
	if sr.Dx() > 2*dw || sr.Dy() > 2*dh {
		mid := image.NewRGBA(image.Rect(0, 0, min(sr.Dx(), 2*dw), min(sr.Dy(), 2*dh)))
		draw.ApproxBiLinear.Scale(mid, mid.Bounds(), src, sr, draw.Src, nil)
		src, sr = mid, mid.Bounds()
	}
	sx, sy := float64(dw)/float64(sr.Dx()), float64(dh)/float64(sr.Dy())
	origin := dst.Bounds().Min
	s2d := f64.Aff3{
		sx, 0, float64(origin.X) - sx*float64(sr.Min.X),
		0, sy, float64(origin.Y) - sy*float64(sr.Min.Y),
	}
	draw.CatmullRom.Transform(dst, s2d, src, sr, draw.Src, nil)
}

// checkDecodeSize는 픽셀을 디코딩하기 전에 헤더만 보고 메모리를 너무 많이 쓸 사진을 막는다.
func checkDecodeSize(data []byte, cfg image.Config, format string) error {
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width*cfg.Height > photoMaxPixels {
		return fmt.Errorf("사진이 너무 커요. %d만 화소까지 올릴 수 있어요", photoMaxPixels/10_000)
	}
	if decodedBytes(data, cfg, format) > photoMaxDecodedBytes {
		return errors.New("사진이 너무 커서 줄이지 못했어요. 해상도를 낮추거나 다른 형식으로 저장해서 올려 주세요")
	}
	return nil
}

// decodedBytes는 image.Decode가 이 사진에 잡을 메모리를 어림한다. 모르는 경우는 크게 잡는다.
func decodedBytes(data []byte, cfg image.Config, format string) int64 {
	pixels := float64(cfg.Width) * float64(cfg.Height)
	perPixel := 8.0
	switch format {
	case "jpeg":
		samples, components, progressive, ok := jpegFrame(data)
		if !ok {
			samples, components, progressive = 3, 3, true
		}
		perPixel = samples
		if components == 4 { // CMYK는 YCbCr 평면을 거쳐 CMYK 이미지로 한 번 더 옮긴다.
			perPixel += 4
		}
		if progressive { // 모든 스캔을 받을 때까지 8×8 블록 계수를 int32로 들고 있다.
			perPixel += samples * 4
		}
	case "png":
		perPixel = bytesPerPixel(cfg.ColorModel)
		if pngInterlaced(data) { // 일곱 단계 이미지를 따로 만든 뒤 합친다.
			perPixel *= 2
		}
	case "webp":
		switch cfg.ColorModel {
		case color.YCbCrModel:
			perPixel = 1.5
		case color.NYCbCrAModel:
			perPixel = 2.5
		default: // 무손실 WebP는 ARGB 배열을 만든 뒤 NRGBA로 옮긴다.
			perPixel = 8
		}
	}
	return int64(pixels * perPixel)
}

func bytesPerPixel(m color.Model) float64 {
	switch m {
	case color.GrayModel, color.AlphaModel:
		return 1
	case color.Gray16Model, color.Alpha16Model:
		return 2
	case color.RGBAModel, color.NRGBAModel:
		return 4
	}
	if _, ok := m.(color.Palette); ok {
		return 1
	}
	return 8
}

// jpegFrame은 SOF 헤더에서 화소당 표본 수(4:2:0이면 1.5)와 색 성분 수, 프로그레시브인지를 읽는다.
func jpegFrame(data []byte) (samples float64, components int, progressive, ok bool) {
	for i := 2; i+4 <= len(data); {
		if data[i] != 0xFF {
			return 0, 0, false, false
		}
		marker := data[i+1]
		if marker == 0xFF { // 표식 앞의 채움 바이트
			i++
			continue
		}
		if marker == 0xDA {
			return 0, 0, false, false
		}
		size := int(binary.BigEndian.Uint16(data[i+2:]))
		end := i + 2 + size
		if size < 2 || end > len(data) {
			return 0, 0, false, false
		}
		if marker >= 0xC0 && marker <= 0xCF && marker != 0xC4 && marker != 0xC8 && marker != 0xCC {
			return parseSOF(data[i+4:end], marker != 0xC0 && marker != 0xC1)
		}
		i = end
	}
	return 0, 0, false, false
}

func parseSOF(sof []byte, progressive bool) (float64, int, bool, bool) {
	if len(sof) < 6 {
		return 0, 0, false, false
	}
	n := int(sof[5])
	if n == 0 || len(sof) < 6+3*n {
		return 0, 0, false, false
	}
	hMax, vMax := 1, 1
	for c := range n {
		hv := sof[6+3*c+1]
		hMax, vMax = max(hMax, int(hv>>4)), max(vMax, int(hv&0x0F))
	}
	samples := 0.0
	for c := range n {
		hv := sof[6+3*c+1]
		samples += float64(int(hv>>4)*int(hv&0x0F)) / float64(hMax*vMax)
	}
	return samples, n, progressive, true
}

// pngInterlaced는 IHDR의 마지막 바이트(interlace method)를 본다.
func pngInterlaced(data []byte) bool {
	return len(data) > 28 && string(data[12:16]) == "IHDR" && data[28] == 1
}

// jpegOrientation은 EXIF의 회전값(1~8)을 읽는다. 없거나 깨졌으면 1(그대로)이다.
func jpegOrientation(data []byte) int {
	for i := 2; i+4 <= len(data); {
		if data[i] != 0xFF {
			return 1
		}
		marker := data[i+1]
		if marker == 0xDA { // 이미지 데이터가 시작되면 더 볼 헤더가 없다.
			return 1
		}
		size := int(binary.BigEndian.Uint16(data[i+2:]))
		end := i + 2 + size
		if size < 2 || end > len(data) {
			return 1
		}
		segment := data[i+4 : end]
		if marker == 0xE1 && len(segment) > 14 && string(segment[:6]) == "Exif\x00\x00" {
			return tiffOrientation(segment[6:])
		}
		i = end
	}
	return 1
}

func tiffOrientation(tiff []byte) int {
	if len(tiff) < 8 {
		return 1
	}
	var order binary.ByteOrder
	switch string(tiff[:2]) {
	case "II":
		order = binary.LittleEndian
	case "MM":
		order = binary.BigEndian
	default:
		return 1
	}
	ifd := int(order.Uint32(tiff[4:]))
	if ifd+2 > len(tiff) {
		return 1
	}
	count := int(order.Uint16(tiff[ifd:]))
	for n := range count {
		entry := ifd + 2 + n*12
		if entry+12 > len(tiff) {
			return 1
		}
		if order.Uint16(tiff[entry:]) == 0x0112 {
			if v := int(order.Uint16(tiff[entry+8:])); v >= 1 && v <= 8 {
				return v
			}
			return 1
		}
	}
	return 1
}

// orient는 EXIF 회전값대로 픽셀을 옮겨서 어느 뷰어에서든 바로 서 보이게 한다.
func orient(src *image.RGBA, orientation int) *image.RGBA {
	if orientation <= 1 || orientation > 8 {
		return src
	}
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	dw, dh := w, h
	if orientation >= 5 { // 5~8은 가로세로가 바뀐다.
		dw, dh = h, w
	}
	dst := image.NewRGBA(image.Rect(0, 0, dw, dh))
	for y := range h {
		for x := range w {
			var dx, dy int
			switch orientation {
			case 2:
				dx, dy = w-1-x, y
			case 3:
				dx, dy = w-1-x, h-1-y
			case 4:
				dx, dy = x, h-1-y
			case 5:
				dx, dy = y, x
			case 6:
				dx, dy = h-1-y, x
			case 7:
				dx, dy = h-1-y, w-1-x
			case 8:
				dx, dy = y, w-1-x
			}
			si := src.PixOffset(x, y)
			di := dst.PixOffset(dx, dy)
			copy(dst.Pix[di:di+4], src.Pix[si:si+4])
		}
	}
	return dst
}
