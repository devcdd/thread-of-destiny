package kr.co.cdd.threadofdestiny

import android.annotation.SuppressLint
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

/**
 * 앱을 보고 있을 때 온 푸시만 받는다. 앱이 뒤에 있으면 Firebase가 알림을 직접 띄우고 이 서비스를 부르지 않는다.
 * onNewToken은 등록 토큰을 쓰는 앱의 것이라 만들지 않는다
 */
@SuppressLint("MissingFirebaseInstanceTokenRefresh")
class PushService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        PushNotifications.showInForeground(this, message)
        val payload = JSONObject(message.data as Map<*, *>)
        mainExecutor.execute { MainActivity.current?.emit("push", payload) }
    }

    // 서버에는 웹이 올린다. 앱을 열 때마다 pushRegister를 불러서 바뀐 ID도 그때 올라간다.
    override fun onRegistered(installationId: String) = PushNotifications.onRegistered(installationId)
}
