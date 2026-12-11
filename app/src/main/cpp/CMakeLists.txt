cmake_minimum_required(VERSION 3.18)
project(chesscs_engine CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

# Stockfish sources: engine_b/sf17 (Stockfish 17.1, default, tested) or engine_a/master. Pick with -PsfEngine=master in Gradle, or -DSF_SRC=...
if(NOT SF_SRC)
  set(SF_SRC ${CMAKE_CURRENT_SOURCE_DIR}/../../../../engine_b/sf17/src)
endif()
get_filename_component(SF_SRC "${SF_SRC}" ABSOLUTE)

file(GLOB SF_SOURCES
  ${SF_SRC}/*.cpp
  ${SF_SRC}/nnue/*.cpp
  ${SF_SRC}/nnue/features/*.cpp
  ${SF_SRC}/syzygy/*.cpp)

# Stockfish's main() becomes stockfish_main() so the bridge can run it on a thread.
set_source_files_properties(${SF_SRC}/main.cpp PROPERTIES COMPILE_DEFINITIONS "main=stockfish_main")

set(SF_FLAGS -O3 -DNDEBUG -DNNUE_EMBEDDING_OFF -fno-math-errno -ffunction-sections -fdata-sections)

# CPU features per ABI. These are the safe baselines, so the engine runs on cheap phones too.
if(ANDROID_ABI STREQUAL "arm64-v8a")
  list(APPEND SF_FLAGS -DUSE_NEON=8 -DUSE_POPCNT)
elseif(ANDROID_ABI STREQUAL "armeabi-v7a")
  list(APPEND SF_FLAGS -DUSE_NEON=7 -DUSE_POPCNT -mfpu=neon)
elseif(CMAKE_SYSTEM_PROCESSOR MATCHES "x86_64|AMD64|amd64")
  list(APPEND SF_FLAGS -DUSE_SSE41 -DUSE_SSSE3 -DUSE_SSE2 -DUSE_POPCNT -msse4.1 -mpopcnt)
elseif(CMAKE_SYSTEM_PROCESSOR MATCHES "aarch64|arm64")
  list(APPEND SF_FLAGS -DUSE_NEON=8 -DUSE_POPCNT)
endif()

add_library(sfengine STATIC ${SF_SOURCES} bridge.cpp)
target_compile_options(sfengine PRIVATE ${SF_FLAGS})
target_include_directories(sfengine PRIVATE ${SF_SRC})
find_package(Threads REQUIRED)
target_link_libraries(sfengine PUBLIC Threads::Threads)

if(ANDROID)
  add_library(chesscs_engine SHARED jni_bridge.cpp)
  target_link_libraries(chesscs_engine sfengine log)
  # 16 KB pages are required for new Play uploads, and drop unused code.
  target_link_options(chesscs_engine PRIVATE -Wl,-z,max-page-size=16384 -Wl,--gc-sections)
endif()

# Host test: cmake -S . -B build -DCHESSCS_HOST_TEST=ON && cmake --build build
if(CHESSCS_HOST_TEST)
  add_executable(sfb_test ${CMAKE_CURRENT_SOURCE_DIR}/../../../../tests/native/host_test.cpp)
  target_link_libraries(sfb_test sfengine)
endif()
