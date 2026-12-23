package kr.co.cdd.threadofdestiny

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/** iOS 햅틱 이름을 비슷한 세기의 진동으로 바꾼다. 터치 진동으로 울려서 시스템 설정에서 끈 사람에게는 울리지 않는다 */
class Haptics(context: Context) {
    private val vibrator: Vibrator =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(VibratorManager::class.java).defaultVibrator
        } else {
            context.getSystemService(Vibrator::class.java)
        }

    fun play(kind: String) {
        val effect = when (kind) {
            "selection", "light", "soft" -> VibrationEffect.EFFECT_TICK
            "medium", "rigid" -> VibrationEffect.EFFECT_CLICK
            "heavy" -> VibrationEffect.EFFECT_HEAVY_CLICK
            "success", "warning", "error" -> VibrationEffect.EFFECT_DOUBLE_CLICK
            else -> return
        }
        vibrate(VibrationEffect.createPredefined(effect))
    }

    private fun vibrate(effect: VibrationEffect) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).build())
        }
    }
}
