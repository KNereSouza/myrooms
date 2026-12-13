package expo.modules.callservice

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * Serviço em primeiro plano da chamada (microfone e câmera): mantém o app vivo com a tela apagada
 * ou em segundo plano e mostra a notificação `em chamada` com `[sair]`.
 */
class CallForegroundService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_LEAVE) {
      onLeave?.invoke()
      return START_NOT_STICKY
    }
    val microphone = intent?.getBooleanExtra(EXTRA_MICROPHONE, false) ?: false
    val camera = intent?.getBooleanExtra(EXTRA_CAMERA, false) ?: false
    val type = foregroundType(microphone, camera)
    if (type == 0) {
      // Sem permissão para nenhum dos dois tipos: o Android 14 recusaria o serviço.
      stopSelf()
      return START_NOT_STICKY
    }
    createChannel()
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, type)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    return START_NOT_STICKY
  }

  /** Só os tipos que estão em uso **e** têm permissão concedida (senão o Android 14 derruba o app). */
  private fun foregroundType(microphone: Boolean, camera: Boolean): Int {
    var type = 0
    if (microphone && granted(Manifest.permission.RECORD_AUDIO)) {
      type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    }
    if (camera && granted(Manifest.permission.CAMERA)) {
      type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
    }
    return type
  }

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (manager.getNotificationChannel(CHANNEL_ID) == null) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "chamada", NotificationManager.IMPORTANCE_LOW)
      )
    }
  }

  private fun buildNotification(): Notification {
    val leave = PendingIntent.getService(
      this,
      0,
      Intent(this, CallForegroundService::class.java).setAction(ACTION_LEAVE),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 1, it, PendingIntent.FLAG_IMMUTABLE)
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("em chamada")
      .setContentText("toque para voltar ao myrooms")
      .setOngoing(true)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setContentIntent(open)
      .addAction(0, "sair", leave)
      .build()
  }

  companion object {
    const val ACTION_LEAVE = "expo.modules.callservice.LEAVE"
    const val EXTRA_MICROPHONE = "microphone"
    const val EXTRA_CAMERA = "camera"
    private const val CHANNEL_ID = "myrooms_call"
    private const val NOTIFICATION_ID = 4201

    /** Quem escuta o `[sair]` da notificação (o módulo, que repassa ao JavaScript). */
    @Volatile
    var onLeave: (() -> Unit)? = null
  }
}
