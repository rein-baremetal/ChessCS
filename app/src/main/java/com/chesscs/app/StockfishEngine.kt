package com.chesscs.app

/** Thin wrapper over the native Stockfish bridge (see app/src/main/cpp). */
class StockfishEngine {
    companion object {
        init {
            System.loadLibrary("chesscs_engine")
        }
    }

    external fun nativeStart(): Boolean
    external fun nativeSend(line: String)

    /** Next output line, "" if nothing arrived within [timeoutMs], or null once the engine has quit. */
    external fun nativePoll(timeoutMs: Int): String?
    external fun nativeStop()
}
