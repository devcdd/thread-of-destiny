package kr.co.cdd.threadofdestiny

import android.content.Context
import android.view.MotionEvent
import android.webkit.WebView

/** 네이티브 지도 위에 겹치는 WebView. 웹 버튼이 없는 지도 칸의 터치는 takeTouch가 받아 지도로 넘긴다 */
class ShellWebView(context: Context) : WebView(context) {
    var takeTouch: ((MotionEvent) -> Boolean)? = null

    override fun dispatchTouchEvent(event: MotionEvent) = takeTouch?.invoke(event) == true || super.dispatchTouchEvent(event)
}
