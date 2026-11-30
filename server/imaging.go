package main

// 사진 최적화. 원본(최대 20MB)을 받아 긴 변 1600px 본 사진과 480px 썸네일을 JPEG로 만든다.
// Go 표준 라이브러리에는 WebP 인코더가 없고 서버에 libvips도 없어서 JPEG로 저장한다.
// 다시 인코딩하면서 EXIF(촬영 위치 등)는 사라지고, 회전값만 읽어서 픽셀에 반영한다.

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	photoMaxBytes = 20 << 20
	// 4천만 화소 사진도 디코딩하면 YCbCr로 60MB쯤 된다. 서버 메모리가 1.8GB라 이보다 큰 사진은 받지 않는다.
	photoMaxPixels = 50_000_000
	photoFullSide  = 1600
	photoThumbSide = 480
	photoQuality   = 82
	thumbQuality   = 78
)

type processedPhoto struct {
	full, thumb   []byte
	width, height int
}

// processPhoto는 원본을 디코딩해서 바로 세우고 두 크기로 줄인다.
func processPhoto(data []byte) (processedPhoto, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return processedPhoto{}, errors.New("사진 파일을 읽지 못했습니다. JPEG, PNG, WebP 사진만 올릴 수 있습니다")
	}
	switch format {
	case "jpeg", "png", "webp":
	default:
		return processedPhoto{}, errors.New("JPEG, PNG, WebP 사진만 올릴 수 있습니다")
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width*cfg.Height > photoMaxPixels {
		return processedPhoto{}, fmt.Errorf("사진이 너무 큽니다. %d만 화소까지 올릴 수 있습니다", photoMaxPixels/10_000)
	}
	src, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return processedPhoto{}, errors.New("사진 파일을 읽지 못했습니다")
	}
	orientation := 1
	if format == "jpeg" {
		orientation = jpegOrientation(data)
	}

	full := orient(resizeToFit(src, photoFullSide), orientation)
	thumb := resizeToFit(full, photoThumbSide)
	var fullBuf, thumbBuf bytes.Buffer
	if err := jpeg.Encode(&fullBuf, full, &jpeg.Options{Quality: photoQuality}); err != nil {
		return processedPhoto{}, err
	}
	if err := jpeg.Encode(&thumbBuf, thumb, &jpeg.Options{Quality: thumbQuality}); err != nil {
		return processedPhoto{}, err
	}
	b := full.Bounds()
	return processedPhoto{full: fullBuf.Bytes(), thumb: thumbBuf.Bytes(), width: b.Dx(), height: b.Dy()}, nil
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
	draw.CatmullRom.Scale(dst, dst.Bounds(), src, b, draw.Src, nil)
	return dst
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
	for n := 0; n < count; n++ {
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
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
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
