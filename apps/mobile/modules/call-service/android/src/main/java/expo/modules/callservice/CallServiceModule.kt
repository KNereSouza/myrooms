package expo.modules.callservice

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Liga e desliga o serviço em primeiro plano da chamada e avisa o JavaScript do `[sair]`. */
class CallServiceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("CallService")
    Events("onLeave")

    OnCreate {
      CallForegroundService.onLeave = { sendEvent("onLeave") }
    }

    OnDestroy {
      CallForegroundService.onLeave = null
    }

    AsyncFunction("start") { microphone: Boolean, camera: Boolean ->
      val intent = Intent(context, CallForegroundService::class.java)
        .putExtra(CallForegroundService.EXTRA_MICROPHONE, microphone)
        .putExtra(CallForegroundService.EXTRA_CAMERA, camera)
      ContextCompat.startForegroundService(context, intent)
    }

    AsyncFunction("stop") {
      context.stopService(Intent(context, CallForegroundService::class.java))
    }
  }
}
