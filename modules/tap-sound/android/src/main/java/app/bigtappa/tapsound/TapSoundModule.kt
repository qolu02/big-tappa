package app.bigtappa.tapsound

import android.media.AudioAttributes
import android.media.SoundPool
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Plays the app's press sounds.
 *
 * They are a few hundredths of a second long. A media player takes longer than that to start and
 * stop, so it cut them short or dropped them. SoundPool keeps each sound decoded in memory and
 * starts it at once, which is what it is for.
 */
class TapSoundModule : Module() {
  // The files are in res/raw, written by scripts/build-sounds.py.
  private val files = mapOf(
    "pop" to R.raw.pop,
    "thock" to R.raw.thock,
    "knock" to R.raw.knock,
    "tick" to R.raw.tick,
    "key" to R.raw.key
  )
  private var pool: SoundPool? = null
  private val sounds = mutableMapOf<String, Int>()

  private fun ready(): SoundPool? {
    pool?.let { return it }
    val context = appContext.reactContext ?: return null
    val made = SoundPool.Builder()
      .setMaxStreams(4)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      )
      .build()
    for ((name, file) in files) {
      sounds[name] = made.load(context, file, 1)
    }
    pool = made
    return made
  }

  override fun definition() = ModuleDefinition {
    Name("TapSound")

    // Decodes the sounds ahead of the first press.
    Function("prepare") {
      ready()
      Unit
    }

    // `level` is the share of full level, 0 to 1, set by the volume in Settings > Sound.
    Function("play") { name: String, level: Float ->
      val id = sounds[name] ?: ready()?.let { sounds[name] }
      val loud = level.coerceIn(0f, 1f)
      if (id != null) pool?.play(id, loud, loud, 1, 0, 1f)
      Unit
    }

    OnDestroy {
      pool?.release()
      pool = null
      sounds.clear()
    }
  }
}
