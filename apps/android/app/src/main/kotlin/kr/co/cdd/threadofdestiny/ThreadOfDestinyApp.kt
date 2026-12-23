package kr.co.cdd.threadofdestiny

import android.app.Application
import com.kakao.sdk.common.KakaoSdk

class ThreadOfDestinyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        KakaoSdk.init(this, BuildConfig.KAKAO_NATIVE_APP_KEY)
        PushNotifications.createChannel(this)
    }
}
