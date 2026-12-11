// JNI glue between com.chesscs.app.StockfishEngine and bridge.cpp.
#include <jni.h>

#include <string>
#include <vector>

#include "bridge.h"

extern "C" {

JNIEXPORT jboolean JNICALL Java_com_chesscs_app_StockfishEngine_nativeStart(JNIEnv*, jobject) {
    return sfb_start() == 1 ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL Java_com_chesscs_app_StockfishEngine_nativeSend(JNIEnv* env, jobject, jstring line) {
    if (!line) return;
    const char* c = env->GetStringUTFChars(line, nullptr);
    if (!c) return;
    sfb_send(c);
    env->ReleaseStringUTFChars(line, c);
}

// Returns the next output line, "" when nothing arrived in time, or null once the engine has quit.
JNIEXPORT jstring JNICALL Java_com_chesscs_app_StockfishEngine_nativePoll(JNIEnv* env, jobject, jint timeoutMs) {
    char buf[4096];
    int n = sfb_poll(buf, sizeof(buf), timeoutMs);
    if (n < 0) return nullptr;
    return env->NewStringUTF(n == 0 ? "" : buf);
}

JNIEXPORT void JNICALL Java_com_chesscs_app_StockfishEngine_nativeStop(JNIEnv*, jobject) {
    sfb_stop();
}

}  // extern "C"
