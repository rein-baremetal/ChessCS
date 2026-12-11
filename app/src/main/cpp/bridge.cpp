// Runs the unmodified Stockfish main() on its own thread with std::cin and std::cout
// redirected into two thread-safe line queues. See bridge.h.
#include "bridge.h"

#include <atomic>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <iostream>
#include <mutex>
#include <streambuf>
#include <string>
#include <thread>

// main() of Stockfish, renamed at compile time with -Dmain=stockfish_main (see CMakeLists.txt).
int stockfish_main(int argc, char* argv[]);

namespace {

// Blocking input: std::getline(std::cin, ...) waits here until a command is queued.
class InBuf : public std::streambuf {
   public:
    void push(const std::string& s) {
        std::lock_guard<std::mutex> lk(m_);
        q_.push_back(s + "\n");
        cv_.notify_one();
    }
    void close() {
        std::lock_guard<std::mutex> lk(m_);
        closed_ = true;
        cv_.notify_all();
    }
    void reopen() {
        std::lock_guard<std::mutex> lk(m_);
        closed_ = false;
        q_.clear();
        cur_.clear();
        setg(nullptr, nullptr, nullptr);
    }

   protected:
    int_type underflow() override {
        std::unique_lock<std::mutex> lk(m_);
        cv_.wait(lk, [&] { return !q_.empty() || closed_; });
        if (q_.empty()) return traits_type::eof();
        cur_ = std::move(q_.front());
        q_.pop_front();
        setg(&cur_[0], &cur_[0], &cur_[0] + cur_.size());
        return traits_type::to_int_type(*gptr());
    }

   private:
    std::mutex m_;
    std::condition_variable cv_;
    std::deque<std::string> q_;
    std::string cur_;
    bool closed_ = false;
};

// Output: collects characters until a newline, then queues the finished line.
class OutBuf : public std::streambuf {
   public:
    bool pop(std::string& out, int timeout_ms, bool& finished) {
        std::unique_lock<std::mutex> lk(m_);
        cv_.wait_for(lk, std::chrono::milliseconds(timeout_ms), [&] { return !q_.empty() || done_; });
        finished = false;
        if (!q_.empty()) {
            out = std::move(q_.front());
            q_.pop_front();
            return true;
        }
        finished = done_;
        return false;
    }
    void finish() {
        std::lock_guard<std::mutex> lk(m_);
        if (!cur_.empty()) { q_.push_back(cur_); cur_.clear(); }
        done_ = true;
        cv_.notify_all();
    }
    void reset() {
        std::lock_guard<std::mutex> lk(m_);
        q_.clear();
        cur_.clear();
        done_ = false;
    }

   protected:
    int_type overflow(int_type c) override {
        if (c == traits_type::eof()) return traits_type::not_eof(c);
        put(static_cast<char>(c));
        return c;
    }
    std::streamsize xsputn(const char* s, std::streamsize n) override {
        for (std::streamsize i = 0; i < n; ++i) put(s[i]);
        return n;
    }

   private:
    void put(char ch) {
        std::lock_guard<std::mutex> lk(m_);
        if (ch == '\n') {
            if (!cur_.empty() && cur_.back() == '\r') cur_.pop_back();
            if (q_.size() >= 20000) q_.pop_front();   // never grow without bound
            q_.push_back(cur_);
            cur_.clear();
            cv_.notify_one();
        } else
            cur_.push_back(ch);
    }
    std::mutex m_;
    std::condition_variable cv_;
    std::deque<std::string> q_;
    std::string cur_;
    bool done_ = false;
};

InBuf g_in;
OutBuf g_out;
std::thread g_thread;
std::mutex g_life;
std::atomic<bool> g_running{false};
std::streambuf* g_old_in = nullptr;
std::streambuf* g_old_out = nullptr;

void engine_main() {
    char arg0[] = "stockfish";
    char* argv[] = {arg0, nullptr};
    try {
        stockfish_main(1, argv);
    } catch (...) {
        // Fall through so the reader sees the end of the stream instead of a crash.
    }
    g_out.finish();
    g_running = false;
}

}  // namespace

extern "C" {

int sfb_start(void) {
    std::lock_guard<std::mutex> lk(g_life);
    if (g_running) return 1;
    if (g_thread.joinable()) g_thread.join();
    g_in.reopen();
    g_out.reset();
    if (!g_old_in) {
        g_old_in = std::cin.rdbuf(&g_in);
        g_old_out = std::cout.rdbuf(&g_out);
    }
    std::cin.clear();
    g_running = true;
    g_thread = std::thread(engine_main);
    return 1;
}

void sfb_send(const char* line) {
    if (line) g_in.push(std::string(line));
}

int sfb_poll(char* buf, int cap, int timeout_ms) {
    if (!buf || cap <= 0) return 0;
    std::string s;
    bool finished = false;
    if (!g_out.pop(s, timeout_ms, finished)) {
        buf[0] = 0;
        return finished ? -1 : 0;
    }
    int n = 0;
    for (size_t i = 0; i < s.size() && n < cap - 1; ++i) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        buf[n++] = (c < 0x20 && c != '\t') || c > 0x7e ? '?' : static_cast<char>(c);   // keep it plain ASCII for JNI
    }
    buf[n] = 0;
    return n;
}

void sfb_stop(void) {
    std::lock_guard<std::mutex> lk(g_life);
    if (!g_thread.joinable()) return;
    g_in.push("stop");
    g_in.push("quit");
    g_in.close();
    g_thread.join();
}

}  // extern "C"
