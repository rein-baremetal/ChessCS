// In-process bridge to the Stockfish UCI loop.
// The engine thread reads commands from a blocking queue instead of stdin and writes its
// output lines to a second queue. Nothing here touches the network or the file system.
#pragma once
#ifdef __cplusplus
extern "C" {
#endif

// Starts the engine thread. Returns 1 when running (also when it was already running).
int sfb_start(void);
// Queues one UCI command (no trailing newline needed).
void sfb_send(const char* line);
// Waits up to timeout_ms for one output line. Returns its length, 0 on timeout, -1 once the
// engine has quit and the queue is empty. The line is written to buf as a NUL-terminated string.
int sfb_poll(char* buf, int cap, int timeout_ms);
// Asks the engine to quit and waits for the thread to end.
void sfb_stop(void);

#ifdef __cplusplus
}
#endif
