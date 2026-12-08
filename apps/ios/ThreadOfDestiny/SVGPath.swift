import CoreGraphics
import Foundation

/// 웹이 보낸 탭 아이콘의 SVG path d 문자열을 CGPath로 바꾼다. 모르는 명령이나 깨진 숫자가 있으면 nil을 돌려준다
enum SVGPath {
    static func parse(_ d: String) -> CGPath? {
        var reader = Reader(Array(d.unicodeScalars))
        let path = CGMutablePath()
        var current = CGPoint.zero
        var subpathStart = CGPoint.zero
        // S와 T가 앞 곡선의 조절점을 뒤집어 쓴다.
        var lastCubicControl: CGPoint?
        var lastQuadControl: CGPoint?
        var command: Character?

        while true {
            reader.skipSeparators()
            if reader.isAtEnd { break }
            if let next = reader.command() {
                command = next
            } else if command == nil {
                return nil
            }
            guard let cmd = command else { return nil }
            let isRelative = cmd.isLowercase
            let origin = isRelative ? current : .zero
            func point() -> CGPoint? {
                guard let x = reader.number(), let y = reader.number() else { return nil }
                return CGPoint(x: origin.x + x, y: origin.y + y)
            }
            var cubicControl: CGPoint?
            var quadControl: CGPoint?

            switch cmd.uppercased() {
            case "M":
                guard let p = point() else { return nil }
                path.move(to: p)
                current = p
                subpathStart = p
                // M 뒤에 이어지는 좌표는 L로 읽는다.
                command = isRelative ? "l" : "L"
            case "L":
                guard let p = point() else { return nil }
                path.addLine(to: p)
                current = p
            case "H":
                guard let x = reader.number() else { return nil }
                current = CGPoint(x: (isRelative ? current.x : 0) + x, y: current.y)
                path.addLine(to: current)
            case "V":
                guard let y = reader.number() else { return nil }
                current = CGPoint(x: current.x, y: (isRelative ? current.y : 0) + y)
                path.addLine(to: current)
            case "C":
                guard let c1 = point(), let c2 = point(), let p = point() else { return nil }
                path.addCurve(to: p, control1: c1, control2: c2)
                cubicControl = c2
                current = p
            case "S":
                guard let c2 = point(), let p = point() else { return nil }
                path.addCurve(to: p, control1: reflect(lastCubicControl, around: current), control2: c2)
                cubicControl = c2
                current = p
            case "Q":
                guard let c = point(), let p = point() else { return nil }
                path.addQuadCurve(to: p, control: c)
                quadControl = c
                current = p
            case "T":
                guard let p = point() else { return nil }
                let c = reflect(lastQuadControl, around: current)
                path.addQuadCurve(to: p, control: c)
                quadControl = c
                current = p
            case "A":
                guard let rx = reader.number(), let ry = reader.number(), let rotation = reader.number(),
                      let largeArc = reader.flag(), let sweep = reader.flag(), let p = point() else { return nil }
                addArc(to: path, from: current, to: p, rx: rx, ry: ry, degrees: rotation, largeArc: largeArc, sweep: sweep)
                current = p
            case "Z":
                path.closeSubpath()
                current = subpathStart
            default:
                return nil
            }
            lastCubicControl = cubicControl
            lastQuadControl = quadControl
        }
        return path
    }

    private static func reflect(_ control: CGPoint?, around point: CGPoint) -> CGPoint {
        guard let control else { return point }
        return CGPoint(x: 2 * point.x - control.x, y: 2 * point.y - control.y)
    }

    /// SVG 끝점 방식의 호를 중심과 각도로 바꿔 그린다. SVG 명세 부록 B.2.4의 계산을 따른다
    private static func addArc(
        to path: CGMutablePath, from start: CGPoint, to end: CGPoint,
        rx: CGFloat, ry: CGFloat, degrees: CGFloat, largeArc: Bool, sweep: Bool
    ) {
        var rx = abs(rx)
        var ry = abs(ry)
        if rx == 0 || ry == 0 || start == end {
            path.addLine(to: end)
            return
        }
        let phi = degrees * .pi / 180
        let cosPhi = cos(phi)
        let sinPhi = sin(phi)
        let dx = (start.x - end.x) / 2
        let dy = (start.y - end.y) / 2
        let x1 = cosPhi * dx + sinPhi * dy
        let y1 = -sinPhi * dx + cosPhi * dy
        let lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry)
        if lambda > 1 {
            rx *= lambda.squareRoot()
            ry *= lambda.squareRoot()
        }
        let numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1
        let denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1
        var coefficient = max(0, numerator / denominator).squareRoot()
        if largeArc == sweep { coefficient = -coefficient }
        let cx1 = coefficient * rx * y1 / ry
        let cy1 = -coefficient * ry * x1 / rx
        let center = CGPoint(x: cosPhi * cx1 - sinPhi * cy1 + (start.x + end.x) / 2,
                             y: sinPhi * cx1 + cosPhi * cy1 + (start.y + end.y) / 2)
        func angle(_ ux: CGFloat, _ uy: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> CGFloat {
            atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        }
        let startAngle = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry)
        var delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry)
        if !sweep && delta > 0 { delta -= 2 * .pi }
        if sweep && delta < 0 { delta += 2 * .pi }
        let transform = CGAffineTransform(translationX: center.x, y: center.y).rotated(by: phi).scaledBy(x: rx, y: ry)
        path.addRelativeArc(center: .zero, radius: 1, startAngle: startAngle, delta: delta, transform: transform)
    }

    private struct Reader {
        let scalars: [Unicode.Scalar]
        var index = 0

        init(_ scalars: [Unicode.Scalar]) {
            self.scalars = scalars
        }

        var isAtEnd: Bool { index >= scalars.count }

        mutating func skipSeparators() {
            while !isAtEnd, scalars[index] == " " || scalars[index] == "," || scalars[index] == "\n" || scalars[index] == "\t" || scalars[index] == "\r" {
                index += 1
            }
        }

        mutating func command() -> Character? {
            guard !isAtEnd else { return nil }
            let scalar = scalars[index]
            guard "MmLlHhVvCcSsQqTtAaZz".unicodeScalars.contains(scalar) else { return nil }
            index += 1
            return Character(scalar)
        }

        /// 호의 플래그는 "011"처럼 붙여 쓸 수 있어서 한 글자씩 읽는다
        mutating func flag() -> Bool? {
            skipSeparators()
            guard !isAtEnd, scalars[index] == "0" || scalars[index] == "1" else { return nil }
            defer { index += 1 }
            return scalars[index] == "1"
        }

        /// "-2-2"나 ".5.5"처럼 구분자 없이 붙은 숫자도 나눠 읽는다
        mutating func number() -> CGFloat? {
            skipSeparators()
            let begin = index
            if !isAtEnd, scalars[index] == "-" || scalars[index] == "+" { index += 1 }
            var hasDigits = false
            var hasDot = false
            while !isAtEnd {
                let scalar = scalars[index]
                if ("0"..."9").contains(scalar) {
                    hasDigits = true
                } else if scalar == ".", !hasDot {
                    hasDot = true
                } else {
                    break
                }
                index += 1
            }
            if hasDigits, !isAtEnd, scalars[index] == "e" || scalars[index] == "E" {
                let mark = index
                index += 1
                if !isAtEnd, scalars[index] == "-" || scalars[index] == "+" { index += 1 }
                var hasExponent = false
                while !isAtEnd, ("0"..."9").contains(scalars[index]) {
                    hasExponent = true
                    index += 1
                }
                if !hasExponent { index = mark }
            }
            guard hasDigits, let value = Double(String(String.UnicodeScalarView(scalars[begin..<index]))) else {
                index = begin
                return nil
            }
            return CGFloat(value)
        }
    }
}
