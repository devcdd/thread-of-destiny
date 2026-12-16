import CoreLocation

/// 지도 화면이 켜 둔 동안만 기기 위치와 바라보는 방향을 받아 웹에 알린다. 서버에는 보내지 않고 지도의 내 위치 점에만 쓴다.
/// 웹은 화면을 떠날 때 stop을 보낸다. 앱이 뒤로 가면 iOS가 사용 중 권한의 위치 받기를 알아서 멈췄다가 돌아오면 다시 잇는다.
@MainActor
final class DeviceLocation: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private let emit: (String, [String: Any]) -> Void
    /// 웹이 켜 달라고 한 동안 true다. 권한을 묻는 사이에 웹이 stop을 보냈으면 허락받아도 켜지 않는다
    private var isWanted = false

    init(emit: @escaping (String, [String: Any]) -> Void) {
        self.emit = emit
        super.init()
        manager.delegate = self
        // 지도에서 건물을 가리킬 만큼이면 충분하고, 그보다 정밀하게 받으면 배터리만 쓴다.
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.distanceFilter = 10
        // 지도가 부채꼴을 화면마다 부드럽게 돌려서, 촘촘히 받아야 손에 붙어 돌아간다.
        manager.headingFilter = 1
    }

    private func startUpdating() {
        manager.startUpdatingLocation()
        if CLLocationManager.headingAvailable() { manager.startUpdatingHeading() }
    }

    /// start는 권한 상태를 돌려준다. prompt가 false면 아직 묻지 않은 사람에게 권한 창을 띄우지 않는다.
    /// accuracy(m), distanceFilter(m), headingFilter(도)를 주면 그 정밀도와 간격으로 받는다. 0 이하는 가장 정밀하게, 거르지 않고 받는다는 뜻이다
    func handle(_ message: [String: Any]) -> Any? {
        switch message["action"] as? String {
        case "start":
            isWanted = true
            if let meters = message["accuracy"] as? Double, meters.isFinite { manager.desiredAccuracy = meters <= 0 ? kCLLocationAccuracyBest : meters }
            if let meters = message["distanceFilter"] as? Double, meters.isFinite { manager.distanceFilter = meters <= 0 ? kCLDistanceFilterNone : meters }
            if let degrees = message["headingFilter"] as? Double, degrees.isFinite { manager.headingFilter = degrees <= 0 ? kCLHeadingFilterNone : degrees }
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways:
                startUpdating()
                return "granted"
            case .notDetermined:
                guard message["prompt"] as? Bool == true else { return "undetermined" }
                manager.requestWhenInUseAuthorization()
                return "pending"
            default:
                return "denied"
            }
        case "stop":
            isWanted = false
            manager.stopUpdatingLocation()
            manager.stopUpdatingHeading()
            return nil
        default:
            return nil
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        MainActor.assumeIsolated {
            switch status {
            case .authorizedWhenInUse, .authorizedAlways:
                guard isWanted else { return }
                startUpdating()
                emit("location", ["event": "status", "status": "granted"])
            case .denied, .restricted:
                emit("location", ["event": "status", "status": "denied"])
            default:
                break
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }
        let payload: [String: Any] = [
            "event": "update",
            "lat": location.coordinate.latitude,
            "lng": location.coordinate.longitude,
            "accuracy": location.horizontalAccuracy,
        ]
        MainActor.assumeIsolated {
            guard isWanted else { return }
            emit("location", payload)
        }
    }

    /// 기기 윗변이 가리키는 방향(북쪽에서 시계 방향 도). 진북을 모르면 자북으로 보낸다
    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateHeading newHeading: CLHeading) {
        guard newHeading.headingAccuracy >= 0 else { return }
        let degrees = newHeading.trueHeading >= 0 ? newHeading.trueHeading : newHeading.magneticHeading
        MainActor.assumeIsolated {
            guard isWanted else { return }
            emit("location", ["event": "heading", "heading": degrees])
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // 잠깐 못 잡은 것(locationUnknown)은 iOS가 계속 다시 잡는다. 거절은 권한 변경으로 따로 알린다.
        guard (error as? CLError)?.code != .locationUnknown, (error as? CLError)?.code != .denied else { return }
        MainActor.assumeIsolated { emit("location", ["event": "error"]) }
    }
}
