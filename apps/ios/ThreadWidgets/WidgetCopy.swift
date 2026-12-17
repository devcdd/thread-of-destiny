import Foundation

/// 위젯의 문구와 누르면 열 주소는 코드에 있고, 서버(server/internal/widget/widget.go의 widgetTexts, widgetLinks)가 같은 key로 보낸 것이 있으면 그것을 쓴다.
/// 문구나 주소만 바꿀 때 앱을 다시 내지 않으려는 것이다. 요약을 못 받았을 때의 안내(WidgetNotice)는 서버 값이 없어서 코드의 것만 쓴다
enum WidgetCopy {
    /// 문구 안의 {이름}을 values의 값으로 바꾼다. {이름:이/가}는 값 뒤에 받침에 맞는 조사를 붙인다. values에 없는 이름은 그대로 둔다
    static func fill(_ template: String, _ values: [String: String]) -> String {
        var result = ""
        var rest = template[...]
        while let open = rest.firstIndex(of: "{"), let close = rest[open...].firstIndex(of: "}") {
            result += rest[..<open]
            let parts = rest[rest.index(after: open)..<close].split(separator: ":", maxSplits: 1)
            if let name = parts.first, let value = values[String(name)] {
                let particles = parts.count > 1 ? parts[1].split(separator: "/") : []
                result += particles.count == 2 ? josa(value, String(particles[0]), String(particles[1])) : value
            } else {
                result += rest[open...close]
            }
            rest = rest[rest.index(after: close)...]
        }
        return result + rest
    }
}

extension WidgetSummary {
    func text(_ key: String, _ fallback: String, _ values: [String: String] = [:]) -> String {
        WidgetCopy.fill(texts?[key] ?? fallback, values)
    }

    /// 서버가 보낸 주소가 앱이 여는 꼴(/로 시작하는 우리 주소)이 아니면 fallback을 쓴다
    func link(_ key: String, _ fallback: String) -> String {
        guard let path = links?[key], path.hasPrefix("/"), !path.hasPrefix("//"), !path.contains("\\") else { return fallback }
        return path
    }
}

extension WidgetContent {
    func text(_ key: String, _ fallback: String, _ values: [String: String] = [:]) -> String {
        summary?.text(key, fallback, values) ?? WidgetCopy.fill(fallback, values)
    }

    func link(_ key: String, _ fallback: String) -> String {
        summary?.link(key, fallback) ?? fallback
    }
}
