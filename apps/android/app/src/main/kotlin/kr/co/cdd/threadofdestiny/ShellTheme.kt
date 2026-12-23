package kr.co.cdd.threadofdestiny

import android.app.UiModeManager
import android.content.Context
import android.content.res.Configuration
import android.os.Build
import androidx.core.content.edit
import androidx.core.graphics.toColorInt
import org.json.JSONObject

/**
 * 웹 설정의 테마(system, light, dark)를 시스템 막대와 웹이 그려지기 전의 바탕에도 맞춘다.
 * 다음 실행 때 웹이 뜨기 전부터 같은 색이 되게 저장해 둔다
 */
object ShellTheme {
    private const val THEME_KEY = "theme"
    private const val PAPER_LIGHT_KEY = "paper.light"
    private const val PAPER_DARK_KEY = "paper.dark"

    private fun store(context: Context) = context.getSharedPreferences("shell", Context.MODE_PRIVATE)

    fun isDark(context: Context) = when (store(context).getString(THEME_KEY, null)) {
        "light" -> false
        "dark" -> true
        else -> context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    }

    /** 웹이 보낸 종이색. 받은 적이 없으면 앱에 넣어 둔 색을 쓴다 */
    fun paper(context: Context): Int {
        val isDark = isDark(context)
        val saved = store(context).getString(if (isDark) PAPER_DARK_KEY else PAPER_LIGHT_KEY, null)
        return saved?.let(::parse) ?: if (isDark) 0xFF1B1A18.toInt() else 0xFFF7F7F5.toInt()
    }

    fun ink(context: Context) = if (isDark(context)) 0xFFECEBE7.toInt() else 0xFF2D2B28.toInt()

    fun save(context: Context, theme: String, colors: JSONObject?) {
        val paper = colors?.optJSONObject("paper")
        store(context).edit {
            putString(THEME_KEY, theme)
            paper?.optString("light")?.takeIf { parse(it) != null }?.let { putString(PAPER_LIGHT_KEY, it) }
            paper?.optString("dark")?.takeIf { parse(it) != null }?.let { putString(PAPER_DARK_KEY, it) }
        }
        // 시작 화면(splash)은 앱 코드가 돌기 전에 시스템이 그려서, 고른 테마를 시스템에도 맡겨 둔다.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(UiModeManager::class.java).setApplicationNightMode(
                when (theme) {
                    "light" -> UiModeManager.MODE_NIGHT_NO
                    "dark" -> UiModeManager.MODE_NIGHT_YES
                    else -> UiModeManager.MODE_NIGHT_AUTO
                },
            )
        }
    }

    private fun parse(hex: String): Int? = if (Regex("#[0-9a-fA-F]{6}").matches(hex)) hex.toColorInt() else null
}
