# Sourced by the other scripts. Maps an engine name to its folder.
# The sources are split over two folders so each can be uploaded to GitHub in one go (limit 100 files per upload):
#   engine_a/master   engine_b/sf17
engine_dir() {
  case "$1" in
    master) echo "engine_a/master" ;;
    sf17)   echo "engine_b/sf17" ;;
    *)      echo "engine_a/$1" ;;
  esac
}
