package com.chesscs.app

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.view.WindowCompat
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread

/**
 * The only door between the web interface and the phone. Exposed to JavaScript as `AndroidEngine`.
 * The engine speaks plain UCI: JavaScript sends commands with send(), and output arrives in
 * batches through window.__sfLines([...]).
 */
class EngineBridge(private val activity: Activity, private val web: WebView) {

    // Created on first use, so a missing native library is reported to the page instead of crashing the app.
    private val engine by lazy { StockfishEngine() }
    private val pending = ArrayList<String>()
    private var flushScheduled = false
    @Volatile private var running = false
    private val lock = Any()

    // ---- engine ----

    /** Unpacks the network, starts the engine and reports back through window.__sfReady(json). */
    @JavascriptInterface
    fun start() {
        thread(name = "sf-start", isDaemon = true) {
            val result = JSONObject()
            try {
                val nets = NetInstaller.install(activity)
                result.put("nets", JSONObject(nets))
                val ok = synchronized(lock) { startEngine() }
                result.put("ok", ok && nets.isNotEmpty())
                if (nets.isEmpty()) result.put("error", "The engine network is missing from this build.")
                else if (!ok) result.put("error", "The engine could not start.")
            } catch (t: Throwable) {
                result.put("ok", false)
                result.put("error", t.javaClass.simpleName + ": " + (t.message ?: ""))
            }
            result.put("cores", Runtime.getRuntime().availableProcessors())
            result.put("abi", Build.SUPPORTED_ABIS.firstOrNull() ?: "")
            web.post { web.evaluateJavascript("window.__sfReady(" + JSONObject.quote(result.toString()) + ")", null) }
        }
    }

    private fun startEngine(): Boolean {
        if (running) return true
        if (!engine.nativeStart()) return false
        running = true
        thread(name = "sf-reader", isDaemon = true) {
            while (running) {
                val line = try { engine.nativePoll(250) } catch (t: Throwable) { null }
                if (line == null) break
                if (line.isNotEmpty()) enqueue(line)
            }
            running = false
        }
        return true
    }

    @JavascriptInterface
    fun send(command: String) {
        if (running) engine.nativeSend(command)
    }

    @JavascriptInterface
    fun isRunning(): Boolean = running

    fun shutdown() {
        val wasRunning = running
        running = false
        if (wasRunning) thread(isDaemon = true) { try { engine.nativeStop() } catch (_: Throwable) { } }
    }

    // Output lines are handed to the page in small batches so a busy search cannot flood the UI thread.
    private fun enqueue(line: String) {
        synchronized(pending) {
            pending.add(line)
            if (!flushScheduled) {
                flushScheduled = true
                web.postDelayed({ flush() }, if (line.startsWith("bestmove")) 0L else 30L)
            }
        }
    }

    private fun flush() {
        val batch: List<String>
        synchronized(pending) {
            batch = ArrayList(pending)
            pending.clear()
            flushScheduled = false
        }
        if (batch.isEmpty()) return
        web.evaluateJavascript("window.__sfLines(" + JSONArray(batch).toString() + ")", null)
    }

    // ---- phone features ----

    @JavascriptInterface
    fun haptic(kind: String) {
        activity.runOnUiThread {
            val v = web
            when (kind) {
                "tap" -> v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                "select" -> v.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                "success" -> if (Build.VERSION.SDK_INT >= 30) v.performHapticFeedback(HapticFeedbackConstants.CONFIRM) else v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                "warn" -> if (Build.VERSION.SDK_INT >= 30) v.performHapticFeedback(HapticFeedbackConstants.REJECT) else v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                else -> v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            }
        }
    }

    @JavascriptInterface
    fun share(title: String, text: String) {
        activity.runOnUiThread {
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, title)
                putExtra(Intent.EXTRA_TEXT, text)
            }
            activity.startActivity(Intent.createChooser(send, title))
        }
    }

    @JavascriptInterface
    fun copy(text: String) {
        activity.runOnUiThread {
            val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Chess CS", text))
        }
    }

    /** Called by the page when its theme changes: window colour behind the page and light/dark status bar icons. */
    @JavascriptInterface
    fun setBars(colorHex: String, darkTheme: Boolean) {
        activity.runOnUiThread {
            val c = try { Color.parseColor(colorHex) } catch (e: Exception) { Color.BLACK }
            activity.window.decorView.setBackgroundColor(c)
            web.setBackgroundColor(c)
            (web.parent as? android.view.View)?.setBackgroundColor(c)
            val ctl = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
            ctl?.isAppearanceLightStatusBars = !darkTheme
            ctl?.isAppearanceLightNavigationBars = !darkTheme
        }
    }

    @JavascriptInterface
    fun version(): String = BuildInfo.describe()

}

object BuildInfo {
    fun describe(): String = "Chess CS 2.0 on Android " + Build.VERSION.RELEASE
}
