// Host test for the engine bridge. Usage: sfb_test [optionName=path ...]
// Starts the engine, runs a real search, stops one, quits, and checks every step.
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>

#include "../../app/src/main/cpp/bridge.h"

static bool wait_for(const char* prefix, int max_ms, std::string* last_info = nullptr, std::string* hit = nullptr) {
    auto t0 = std::chrono::steady_clock::now();
    char buf[4096];
    while (std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count() < max_ms) {
        int n = sfb_poll(buf, sizeof buf, 200);
        if (n < 0) return false;
        if (n == 0) continue;
        if (last_info && strncmp(buf, "info depth", 10) == 0 && strstr(buf, " pv ")) *last_info = buf;
        if (strncmp(buf, prefix, strlen(prefix)) == 0) { if (hit) *hit = buf; return true; }
    }
    return false;
}
#define CHECK(c, msg) do { if (!(c)) { printf("FAIL: %s\n", msg); return 1; } else printf("ok   %s\n", msg); } while (0)

int main(int argc, char** argv) {
    if (argc > 1 && !strcmp(argv[1], "--uci-only")) {   // compile check for a Stockfish version whose net is not at hand
        CHECK(sfb_start() == 1, "engine thread starts");
        sfb_send("uci");
        char b[4096];
        for (int i = 0; i < 200; ++i) {
            int n = sfb_poll(b, sizeof b, 100);
            if (n < 0) break;
            if (n > 0 && (strstr(b, "EvalFile") || !strncmp(b, "id name", 7))) printf("     %s\n", b);
            if (n > 0 && !strcmp(b, "uciok")) { printf("ok   uciok received\n"); sfb_stop(); return 0; }
        }
        printf("FAIL: no uciok\n");
        return 1;
    }
    CHECK(sfb_start() == 1, "engine thread starts");
    sfb_send("uci");
    CHECK(wait_for("uciok", 20000), "uciok received");
    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        size_t eq = a.find('=');
        if (eq == std::string::npos) continue;
        std::string cmd = "setoption name " + a.substr(0, eq) + " value " + a.substr(eq + 1);
        sfb_send(cmd.c_str());
    }
    sfb_send("setoption name Hash value 16");
    sfb_send("isready");
    CHECK(wait_for("readyok", 60000), "readyok received (net loaded)");
    sfb_send("position startpos moves e2e4 e7e5");
    sfb_send("go depth 12");
    std::string info, best;
    CHECK(wait_for("bestmove", 120000, &info, &best), "search finishes with bestmove");
    printf("     %s\n     %s\n", info.c_str(), best.c_str());
    CHECK(info.find("score") != std::string::npos, "info line has a score");
    sfb_send("position fen r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 0 3");
    sfb_send("go depth 10");
    CHECK(wait_for("bestmove", 120000, &info, &best), "second search on a FEN works");
    printf("     %s\n", best.c_str());
    sfb_send("position startpos");
    sfb_send("go infinite");
    std::this_thread::sleep_for(std::chrono::milliseconds(400));
    sfb_send("stop");
    CHECK(wait_for("bestmove", 20000), "stop ends an infinite search");
    sfb_stop();
    char buf[64];
    int n = 1;
    for (int i = 0; i < 50 && n >= 0; ++i) n = sfb_poll(buf, sizeof buf, 50);
    CHECK(n == -1, "stream reports closed after quit");
    CHECK(sfb_start() == 1, "engine can be started again");
    sfb_send("uci");
    CHECK(wait_for("uciok", 20000), "second run answers uci");
    sfb_stop();
    printf("ALL GOOD\n");
    return 0;
}
