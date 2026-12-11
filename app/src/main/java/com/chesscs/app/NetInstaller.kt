package com.chesscs.app

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Stockfish reads its NNUE network from a normal file, so the network that ships inside the APK
 * (assets/nets, put there by scripts/fetch-nets.sh) is copied once into the app's private storage.
 */
object NetInstaller {
    /** Returns UCI option name -> absolute file path, for example "EvalFile" -> ".../nn-1c0000000000.nnue". */
    fun install(ctx: Context, onProgress: (String) -> Unit = {}): Map<String, String> {
        val am = ctx.assets
        val manifest = try {
            am.open("nets/manifest.json").bufferedReader().use { it.readText() }
        } catch (e: Exception) {
            return emptyMap()
        }
        val json = JSONObject(manifest)
        val dir = File(ctx.filesDir, "nets").apply { mkdirs() }
        val result = LinkedHashMap<String, String>()
        val wanted = HashSet<String>()

        for (option in json.keys()) {
            val name = json.getString(option)
            wanted.add(name)
            val dst = File(dir, name)
            val assetSize = try {
                am.openFd("nets/$name").use { it.length }
            } catch (e: Exception) {
                -1L
            }
            val upToDate = dst.exists() && dst.length() > 0 && (assetSize < 0 || dst.length() == assetSize)
            if (!upToDate) {
                onProgress("Unpacking engine network")
                val tmp = File(dir, "$name.part")
                try {
                    am.open("nets/$name").use { input ->
                        tmp.outputStream().use { out -> input.copyTo(out, 1 shl 16) }
                    }
                } catch (e: Exception) {
                    tmp.delete()
                    continue
                }
                if (dst.exists()) dst.delete()
                if (!tmp.renameTo(dst)) {
                    tmp.delete()
                    continue
                }
            }
            result[option] = dst.absolutePath
        }

        // Remove networks left over from an older version of the app.
        dir.listFiles()?.forEach { f -> if (f.name !in wanted) f.delete() }
        return result
    }
}
