import Foundation

/// 위젯 토큰으로 서버를 부른다. 위젯마다 따로 불러서, 방금 받은 요약이 있으면 그것을 쓴다.
enum WidgetAPI {
    /// 위젯 여러 개가 한꺼번에 새로 고칠 때 서버를 한 번만 부르려고 이 시간 안에 받은 요약은 다시 받지 않는다
    private static let freshSeconds: TimeInterval = 20
    private static let timeout: TimeInterval = 8

    private static let baseURL: URL? = {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "TODBaseURL") as? String else { return nil }
        return URL(string: raw)
    }()

    private static func request(_ path: String, method: String = "GET") -> URLRequest? {
        guard let token = WidgetShared.token, let url = baseURL?.appendingPathComponent(path) else { return nil }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.httpMethod = method
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        return request
    }

    /// fresh면 방금 받은 요약이 있어도 서버에서 다시 받는다
    static func content(fresh: Bool = false) async -> WidgetContent {
        guard WidgetShared.token != nil else { return .signedOut }
        if !fresh, let cached = cachedSummary(maxAge: freshSeconds) { return wrap(cached) }
        guard let request = request("api/widget") else { return .unavailable }
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            // 토큰이 지워졌거나 탈퇴를 신청한 계정이다. 앞서 받아 둔 것도 보여 주지 않는다.
            if status == 401 || status == 403 {
                if let url = WidgetShared.summaryURL { try? FileManager.default.removeItem(at: url) }
                // 서버가 모르는 토큰은 버려 둬야 앱을 열 때 웹이 새로 받아 준다.
                if status == 401 { WidgetShared.token = nil }
                return .signedOut
            }
            guard status == 200 else { return fallback() }
            let summary = try WidgetSummary.decoder.decode(WidgetSummary.self, from: data)
            if let url = WidgetShared.summaryURL { try? data.write(to: url, options: .atomic) }
            return wrap(summary)
        } catch {
            return fallback()
        }
    }

    private static func wrap(_ summary: WidgetSummary) -> WidgetContent {
        summary.linked ? .ready(summary) : .unlinked
    }

    private static func fallback() -> WidgetContent {
        cachedSummary(maxAge: .infinity).map(wrap) ?? .unavailable
    }

    private static func cachedSummary(maxAge: TimeInterval) -> WidgetSummary? {
        guard let url = WidgetShared.summaryURL,
              let modified = try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
              Date().timeIntervalSince(modified) < maxAge,
              let data = try? Data(contentsOf: url) else { return nil }
        return try? WidgetSummary.decoder.decode(WidgetSummary.self, from: data)
    }

    /// 콕 찌르기 한 번. 서버가 연달아 온 것을 모아서 상대에게 한 번만 알린다. 서버가 받지 못했으면 false다
    static func poke() async -> Bool {
        guard let request = request("api/widget/poke", method: "POST"),
              let (_, response) = try? await URLSession.shared.data(for: request),
              let status = (response as? HTTPURLResponse)?.statusCode else { return false }
        return (200..<300).contains(status)
    }
}
