# PLUMB — Scale-Accurate Floor Planner

A lightweight, fully client-side 2D floor-plan & furniture placement tool.
Upload a floor-plan image, calibrate it to real-world measurements, then drag,
drop, and rotate scale-accurate furniture into the space.

No backend, no build step, no database — everything runs in the browser.

## Run it

Because browsers block `file://` image reads for canvas, serve the folder over
HTTP rather than double-clicking the file:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

(Any static server works — `npx serve`, VS Code Live Server, etc.)

## How to use

1. **Floor plan** — drag an image onto the upload zone (or click to browse).
   The plan locks to the bottom layer and can't be selected or moved.
2. **Calibrate scale** — click *Draw calibration line*, then click-drag a line
   across a wall of known length. Enter that real length (inches / feet / cm /
   meters). The app computes the global ratio in **pixels per inch**.
3. **Furniture** — click any catalog item to drop it on the plan at true scale.
   Catalog covers movable furniture: seating, tables, and a queen bed.
   (Built-in fixtures and appliances — cabinets, sinks, toilet, shower, tub,
   refrigerator, etc. — are meant to already be drawn on the uploaded floor
   plan.)
   - Drag to move; use the top handle to rotate a full 360° to align with walls.
   - Overlapping pieces turn their outline **red** (oriented bounding-box check).
   - Remove a piece with the **× button** on the selected item, or press
     **Delete** / **Backspace**. *Clear all furniture* empties the canvas.

## Viewport

- **Zoom**: mouse wheel, or the `+` / `−` buttons.
- **Pan**: drag empty canvas, or hold **Alt** and drag.
- **Fit / Reset**: `FIT` frames the floor plan; the percentage button resets to 100%.
- **Labels**: each placed piece shows a small name tag (auto-shortened to fit).
  The `Aa` button adds a `W × D` dimension line beneath the name.
- **Download PNG**: the top-bar button exports a high-quality (2×) PNG of the
  whole arrangement as `floorplan_furnished.png`, independent of the current
  zoom/pan.

If you re-calibrate after placing furniture, every existing piece rescales
automatically so real-world sizes stay correct.

## Architecture

| File                | Responsibility                                            |
| ------------------- | --------------------------------------------------------- |
| `index.html`        | Layout markup (sidebar, canvas stage, status bar, modal)  |
| `styles.css`        | Drafting-studio theme — ink charcoal, blueprint grid, brass accent |
| `furniture-data.js` | Embedded furniture database (real-world dimensions in inches) |
| `app.js`            | Canvas engine, calibration, injection, collision, viewport |

**Stack:** Vanilla HTML/CSS/JS (ES6+) + [Fabric.js](http://fabricjs.com/) v5.3
loaded from CDN. The only runtime dependency is the canvas library.
