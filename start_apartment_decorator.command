#!/bin/bash
#
# PLUMB — Scale-Accurate Floor Planner launcher
# Double-click in Finder to start a local server and open the app in your
# default browser. A local server is required because browsers block canvas
# image reads over file:// URLs.
#
# Close this Terminal window (or press Ctrl+C) to stop the server.

# Move to the folder this script lives in, regardless of where it's launched.
cd "$(dirname "$0")" || exit 1

# Find a Python 3 interpreter.
if command -v python3 >/dev/null 2>&1; then
  PY=python3
elif command -v python >/dev/null 2>&1; then
  PY=python
else
  echo "Python 3 is required but was not found on your system."
  echo "Install it from https://www.python.org/downloads/ and try again."
  read -r -p "Press Return to close..."
  exit 1
fi

# Pick a free port starting at 8000.
PORT=8000
while lsof -i ":$PORT" >/dev/null 2>&1; do
  PORT=$((PORT + 1))
done

# Cache-bust so every launch loads a fresh instance, not a stale cached page.
URL="http://localhost:${PORT}/index.html?fresh=$(date +%s)"

echo "────────────────────────────────────────────"
echo "  PLUMB · Scale-Accurate Floor Planner"
echo "────────────────────────────────────────────"
echo "  Serving:  $(pwd)"
echo "  URL:      $URL"
echo ""
echo "  Keep this window open while you work."
echo "  Close it (or press Ctrl+C) to stop the server."
echo "────────────────────────────────────────────"

# Stop the server cleanly when this window/script is closed.
cleanup() {
  echo ""
  echo "Stopping server..."
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null
  exit 0
}
trap cleanup INT TERM

# Start the static server in the background (quiet logging).
# A custom handler sends no-store headers so every reload picks up the latest
# HTML/CSS/JS instead of a stale cached copy.
PORT="$PORT" "$PY" -c '
import os, http.server, socketserver
port = int(os.environ["PORT"])
class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()
    def log_message(self, *args):
        pass
socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("", port), Handler) as httpd:
    httpd.serve_forever()
' >/dev/null 2>&1 &
SERVER_PID=$!

# Give the server a moment, then open the default browser.
sleep 1
open "$URL"

# Keep the script alive so the server stays up; wait on the server process.
wait "$SERVER_PID"
