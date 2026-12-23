package kr.co.cdd.threadofdestiny

import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContract
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/** 권한 창과 사진 고르기 창의 답을 suspend로 기다린다. 액티비티가 시작되기 전에 만들어야 한다 */
class ResultLauncher<I, O>(activity: ComponentActivity, contract: ActivityResultContract<I, O>) {
    private var waiting: CancellableContinuation<O>? = null
    private val launcher = activity.registerForActivityResult(contract) { result ->
        val continuation = waiting
        waiting = null
        continuation?.resume(result)
    }

    suspend fun launch(input: I): O = suspendCancellableCoroutine { continuation ->
        waiting?.cancel()
        waiting = continuation
        launcher.launch(input)
    }
}
