import Foundation
import WidgetKit

/// 웹이 위젯에 넘기는 것을 받는다. 메시지 형식은 apps/web/src/features/widget/widget.ts와 맞춘다.
@MainActor
enum WidgetBridge {
    static let messages = ["widgetState", "widgetSession", "widgetAssets"]

    static func handle(_ type: String, _ message: [String: Any]) throws -> Any? {
        switch type {
        case "widgetState":
            return ["hasToken": WidgetShared.token != nil, "assetsKey": WidgetShared.assetsKey ?? ""]
        case "widgetSession":
            let token = message["token"] as? String
            // 사람이 바뀌었으면 앞사람의 그림과 요약을 지운다.
            if token != WidgetShared.token { WidgetShared.clear() }
            if let token, !token.isEmpty { WidgetShared.token = token }
        case "widgetAssets":
            try saveAssets(message)
        default:
            break
        }
        WidgetCenter.shared.reloadAllTimelines()
        return nil
    }

    /// images는 이름과 PNG data URL의 짝이다. 보낸 것으로 통째로 바꿔서, 캐릭터를 지운 사람의 그림이 남지 않는다
    private static func saveAssets(_ message: [String: Any]) throws {
        guard let key = message["key"] as? String, let images = message["images"] as? [String: String],
              let directory = WidgetShared.assetsDirectory else {
            throw BridgeError("key와 images가 필요합니다")
        }
        let files = FileManager.default
        try? files.removeItem(at: directory)
        try files.createDirectory(at: directory, withIntermediateDirectories: true)
        for (name, dataURL) in images {
            // 이름이 경로로 쓰여서 폴더 밖을 가리키는 글자를 막는다.
            guard name.range(of: "^[a-z0-9-]{1,40}$", options: .regularExpression) != nil,
                  let comma = dataURL.firstIndex(of: ","),
                  let data = Data(base64Encoded: String(dataURL[dataURL.index(after: comma)...])),
                  let url = WidgetShared.assetURL(name) else { continue }
            try data.write(to: url, options: .atomic)
        }
        WidgetShared.assetsKey = key
    }
}
