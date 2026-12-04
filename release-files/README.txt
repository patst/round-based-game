Round-based game - release build
================================

Start the game
--------------
Requirement: Node.js 20 or newer (https://nodejs.org).

  Linux / macOS:  ./start.sh
  Windows:        double-click start.bat
  Any system:     node serve.mjs game --port 8080 --open

Then open http://localhost:8080/ (the start scripts open it for you).

Without Node.js, any static web server works, e.g. with Python 3:

  cd game && python3 -m http.server 8080

Opening game/index.html directly from the file system does NOT work:
browsers block JavaScript modules on file:// URLs.

Play on your phone
------------------
Start the server on your computer, then open http://<your-computer-ip>:8080/
on a phone in the same Wi-Fi network.

Controls
--------
  Tap/click a soldier ........ select
  Tap/click a tile ........... preview path and MP cost
  Tap/click the same tile .... move
  Drag ....................... pan the camera
  Pinch / mouse wheel ........ zoom
  Rotate buttons / Q, E ...... rotate the view by 90 degrees
  Look ....................... choose the look direction (free right after a move)
  Duck / Stand ............... change stance (1 MP)
  End turn / Enter ........... end your turn; the enemy moves

URL options: ?seed=123 starts a fixed map, ?fresh ignores the autosave.
