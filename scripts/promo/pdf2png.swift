// DeviceHub의 기기 틀(PDF)을 포스터에 쓸 PNG로 그린다.
//   pdf2png <배율> <출력 폴더> <pdf>...         한 줄에 하나씩 "이름 폭 높이"(pt)를 출력한다
//   pdf2png <배율> <출력 폴더> --unfold <pdf>   오른쪽 절반을 좌우로 이어 붙인 "<이름>-unfolded.png"를 만든다
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
let scale = CGFloat(Double(args[1])!)
let outDir = URL(fileURLWithPath: args[2])

func render(_ path: String, unfold: Bool) {
    guard let page = CGPDFDocument(URL(fileURLWithPath: path) as CFURL)?.page(at: 1) else {
        FileHandle.standardError.write("\(path)를 읽지 못했습니다\n".data(using: .utf8)!)
        exit(1)
    }
    let box = page.getBoxRect(.cropBox)
    let width = Int((box.width * scale).rounded()), height = Int((box.height * scale).rounded())
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    context.scaleBy(x: scale, y: scale)
    context.translateBy(x: -box.minX, y: -box.minY)
    if unfold {
        // 접힌 Duo 틀은 왼쪽이 경첩이라, 둥근 오른쪽 절반을 뒤집어 왼쪽에도 붙여야 펼친 모습이 된다.
        let half = box.width / 2
        context.saveGState()
        context.clip(to: CGRect(x: half, y: 0, width: half, height: box.height))
        context.drawPDFPage(page)
        context.restoreGState()
        context.clip(to: CGRect(x: 0, y: 0, width: half, height: box.height))
        context.translateBy(x: box.width, y: 0)
        context.scaleBy(x: -1, y: 1)
    }
    context.drawPDFPage(page)

    let name = URL(fileURLWithPath: path).deletingPathExtension().lastPathComponent + (unfold ? "-unfolded" : "")
    let dest = CGImageDestinationCreateWithURL(outDir.appendingPathComponent("\(name).png") as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, context.makeImage()!, nil)
    CGImageDestinationFinalize(dest)
    print("\(name)\t\(box.width)\t\(box.height)")
}

var index = 3
while index < args.count {
    if args[index] == "--unfold" {
        render(args[index + 1], unfold: true)
        index += 2
    } else {
        render(args[index], unfold: false)
        index += 1
    }
}
