/* =========================================================================
   PLUMB — Scale-Accurate Floor Planner
   Pure client-side. Fabric.js canvas engine. No backend, no persistence layer.

   Module map:
     · State            – global app state (scale ratio, modes)
     · Canvas setup     – Fabric init + responsive resizing
     · Viewport         – wheel zoom + drag-to-pan
     · Floor plan       – upload, lock to bottom layer
     · Calibration      – two-point ruler -> pixels/inch ratio
     · Furniture        – catalog render + scaled bounding-box injection
     · Collision        – oriented bounding-box intersection -> warning stroke
     · Status / UI glue
   ========================================================================= */

(function () {
  "use strict";

  /* ----------------------------- State ----------------------------- */
  const State = {
    ratio: null, // pixels per inch (null = uncalibrated)
    calibrating: false,
    panning: false,
    hasPlan: false,
    showLabels: false, // true = add the "W × D" line under the name tag (Aa)
    DEFAULT_RATIO: 2.0, // fallback so furniture is usable pre-calibration
  };

  // Visual constants (per spec)
  const FILL = "rgba(92, 84, 78, 0.5)"; // #5c544e80
  const STROKE = "#d9d2c7";
  const STROKE_WARN = "#e06c75";
  const LABEL_COLOR = "#f4efe6";
  const LABEL_FONT = 11; // small name tag drawn inside placed pieces
  const STROKE_W = 2;

  /* --------------------------- DOM handles --------------------------- */
  const $ = (id) => document.getElementById(id);
  const dom = {
    wrap: $("canvasWrap"),
    canvasEl: $("planCanvas"),
    emptyState: $("emptyState"),
    dropZone: $("dropZone"),
    fileInput: $("fileInput"),
    clearPlanBtn: $("clearPlanBtn"),
    calibrateBtn: $("calibrateBtn"),
    catalog: $("catalog"),
    clearFurnitureBtn: $("clearFurnitureBtn"),
    scaleValuePanel: $("scaleValuePanel"),
    statusScale: $("statusScale"),
    statusMode: $("statusMode"),
    statusHint: $("statusHint"),
    statusCoords: $("statusCoords"),
    zoomInBtn: $("zoomInBtn"),
    zoomOutBtn: $("zoomOutBtn"),
    zoomResetBtn: $("zoomResetBtn"),
    zoomPct: $("zoomPct"),
    fitBtn: $("fitBtn"),
    labelsBtn: $("labelsBtn"),
    downloadBtn: $("downloadBtn"),
    // modal
    modalBackdrop: $("modalBackdrop"),
    modalPx: $("modalPx"),
    modalValue: $("modalValue"),
    modalUnit: $("modalUnit"),
    modalCancel: $("modalCancel"),
    modalConfirm: $("modalConfirm"),
  };

  /* --------------------------- Canvas setup --------------------------- */
  // Crisp transformation controls in the brass palette.
  fabric.Object.prototype.set({
    transparentCorners: false,
    cornerColor: "#e0a458",
    cornerStrokeColor: "#14161b",
    borderColor: "#e0a458",
    cornerSize: 11,
    cornerStyle: "circle",
    borderScaleFactor: 1.5,
    padding: 2,
  });

  const canvas = new fabric.Canvas("planCanvas", {
    backgroundColor: "transparent",
    selection: true,
    preserveObjectStacking: true,
    fireRightClick: false,
    stopContextMenu: true,
  });

  function resizeCanvas() {
    const r = dom.wrap.getBoundingClientRect();
    canvas.setWidth(r.width);
    canvas.setHeight(r.height);
    canvas.requestRenderAll();
  }
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  /* ------------------------ Viewport: zoom + pan ------------------------ */
  const MIN_ZOOM = 0.05;
  const MAX_ZOOM = 20;

  canvas.on("mouse:wheel", function (opt) {
    const delta = opt.e.deltaY;
    let zoom = canvas.getZoom();
    zoom *= Math.pow(0.999, delta);
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    canvas.zoomToPoint({ x: opt.e.offsetX, y: opt.e.offsetY }, zoom);
    updateZoomLabel();
    opt.e.preventDefault();
    opt.e.stopPropagation();
  });

  // Pan when calibration is off and either Alt is held or empty space dragged.
  // Panning is deferred until the pointer actually moves past a small threshold
  // so a plain click on empty space cleanly deselects without jumping the view.
  const PAN_THRESHOLD = 4; // px
  let pan = null;

  canvas.on("mouse:down", function (opt) {
    if (State.calibrating) return;
    const e = opt.e;
    // Only arm panning on empty space or Alt-drag — never when grabbing an
    // object, so selecting and moving furniture always wins.
    if (e.altKey || !opt.target) {
      pan = { startX: e.clientX, startY: e.clientY, lastX: e.clientX, lastY: e.clientY };
    }
  });

  canvas.on("mouse:move", function (opt) {
    if (pan) {
      const e = opt.e;
      const moved = Math.hypot(e.clientX - pan.startX, e.clientY - pan.startY);
      if (State.panning || moved > PAN_THRESHOLD) {
        if (!State.panning) {
          // Crossed the threshold: commit to panning.
          State.panning = true;
          canvas.selection = false;
          canvas.discardActiveObject();
          canvas.setCursor("grabbing");
        }
        // Use Fabric's pan API (not a raw viewportTransform mutation) so every
        // object's cached coords refresh — otherwise hit-testing/selection
        // breaks after a pan.
        canvas.relativePan(
          new fabric.Point(e.clientX - pan.lastX, e.clientY - pan.lastY)
        );
      }
      pan.lastX = e.clientX;
      pan.lastY = e.clientY;
    }
    updateCoordReadout(opt.e);
  });

  canvas.on("mouse:up", function () {
    if (pan) {
      pan = null;
      if (State.panning) {
        State.panning = false;
        canvas.selection = true;
        canvas.setCursor("default");
      }
    }
  });

  function updateZoomLabel() {
    dom.zoomPct.textContent = Math.round(canvas.getZoom() * 100) + "%";
  }

  function updateCoordReadout(e) {
    if (!State.ratio && !State.hasPlan) return;
    const p = canvas.getPointer(e);
    if (State.ratio) {
      const xi = p.x / State.ratio;
      const yi = p.y / State.ratio;
      dom.statusCoords.textContent = `${fmtFtIn(xi)}, ${fmtFtIn(yi)}`;
    } else {
      dom.statusCoords.textContent = `${Math.round(p.x)}, ${Math.round(p.y)} px`;
    }
  }

  /* --------------------------- Floor plan --------------------------- */
  function loadFloorPlan(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      fabric.Image.fromURL(ev.target.result, (img) => {
        removeFloorPlan(); // replace any existing

        // Fit the image into the current viewport at zoom 1.
        const cw = canvas.getWidth();
        const ch = canvas.getHeight();
        const scale = Math.min(cw / img.width, ch / img.height) * 0.9;
        img.set({
          scaleX: scale,
          scaleY: scale,
          left: (cw - img.width * scale) / 2,
          top: (ch - img.height * scale) / 2,
          selectable: false, // locked to bottom layer
          evented: false,
          hoverCursor: "default",
          isFloorPlan: true,
        });
        canvas.add(img);
        canvas.sendToBack(img);
        State.hasPlan = true;
        dom.emptyState.classList.add("hidden");
        dom.clearPlanBtn.hidden = false;
        canvas.requestRenderAll();
        setHint("Floor plan loaded. Calibrate the scale next (step 02).");
      });
    };
    reader.readAsDataURL(file);
  }

  function removeFloorPlan() {
    const plan = canvas.getObjects().find((o) => o.isFloorPlan);
    if (plan) canvas.remove(plan);
    State.hasPlan = canvas.getObjects().some((o) => o.isFloorPlan);
    if (!State.hasPlan) {
      dom.emptyState.classList.remove("hidden");
      dom.clearPlanBtn.hidden = true;
    }
  }

  // Drop zone + file input wiring. The hidden <input> is a child of the drop
  // zone, so its own click bubbles back here — ignore that to avoid recursively
  // re-opening the file dialog (which browsers then block as untrusted).
  dom.dropZone.addEventListener("click", (e) => {
    if (e.target === dom.fileInput) return;
    dom.fileInput.click();
  });
  dom.dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      dom.fileInput.click();
    }
  });
  dom.fileInput.addEventListener("change", (e) => loadFloorPlan(e.target.files[0]));

  ["dragenter", "dragover"].forEach((evt) =>
    dom.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropZone.classList.add("dragover");
    })
  );
  ["dragleave", "drop"].forEach((evt) =>
    dom.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropZone.classList.remove("dragover");
    })
  );
  dom.dropZone.addEventListener("drop", (e) =>
    loadFloorPlan(e.dataTransfer.files[0])
  );
  // Also accept drops anywhere on the stage.
  dom.wrap.addEventListener("dragover", (e) => e.preventDefault());
  dom.wrap.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.dataTransfer.files[0]) loadFloorPlan(e.dataTransfer.files[0]);
  });

  dom.clearPlanBtn.addEventListener("click", () => {
    removeFloorPlan();
    canvas.requestRenderAll();
  });

  /* --------------------------- Calibration --------------------------- */
  let calLine = null;
  let calStart = null;
  let pendingPx = 0;

  dom.calibrateBtn.addEventListener("click", () => setCalibrating(!State.calibrating));

  function setCalibrating(on) {
    State.calibrating = on;
    dom.calibrateBtn.classList.toggle("is-active", on);
    canvas.selection = !on;
    canvas.discardActiveObject();
    canvas.forEachObject((o) => {
      if (!o.isFloorPlan) o.selectable = !on;
    });
    canvas.defaultCursor = on ? "crosshair" : "default";
    canvas.requestRenderAll();
    if (on) {
      setMode("Calibrate");
      setHint("Click and drag a line across a wall of known length, then release.");
      dom.calibrateBtn.lastChild.textContent = " Cancel calibration";
    } else {
      setMode("Select");
      setHint(State.ratio ? "Scale set. Add furniture from the catalog." : "Calibration cancelled.");
      dom.calibrateBtn.lastChild.textContent = " Draw calibration line";
      cleanupCalLine();
    }
  }

  function cleanupCalLine() {
    if (calLine) {
      canvas.remove(calLine);
      calLine = null;
    }
    calStart = null;
  }

  canvas.on("mouse:down", function (opt) {
    if (!State.calibrating) return;
    const p = canvas.getPointer(opt.e);
    calStart = p;
    calLine = new fabric.Line([p.x, p.y, p.x, p.y], {
      stroke: "#f2bd76",
      strokeWidth: 2 / canvas.getZoom(),
      strokeDashArray: [6 / canvas.getZoom(), 4 / canvas.getZoom()],
      selectable: false,
      evented: false,
      strokeLineCap: "round",
    });
    canvas.add(calLine);
  });

  canvas.on("mouse:move", function (opt) {
    if (!State.calibrating || !calStart || !calLine) return;
    const p = canvas.getPointer(opt.e);
    calLine.set({ x2: p.x, y2: p.y });
    canvas.requestRenderAll();
  });

  canvas.on("mouse:up", function (opt) {
    if (!State.calibrating || !calStart || !calLine) return;
    const p = canvas.getPointer(opt.e);
    const dx = p.x - calStart.x;
    const dy = p.y - calStart.y;
    pendingPx = Math.hypot(dx, dy);
    if (pendingPx < 4) {
      cleanupCalLine();
      return;
    }
    openModal(pendingPx);
  });

  /* ------------------------------ Modal ------------------------------ */
  function openModal(px) {
    dom.modalPx.textContent = px.toFixed(1);
    dom.modalValue.value = "";
    dom.modalBackdrop.hidden = false;
    setTimeout(() => dom.modalValue.focus(), 30);
  }
  function closeModal() {
    dom.modalBackdrop.hidden = true;
  }

  dom.modalCancel.addEventListener("click", () => {
    closeModal();
    cleanupCalLine();
    // Fully exit calibration so pieces become selectable again.
    setCalibrating(false);
    canvas.requestRenderAll();
  });

  dom.modalConfirm.addEventListener("click", confirmCalibration);
  dom.modalValue.addEventListener("keydown", (e) => {
    if (e.key === "Enter") confirmCalibration();
  });

  function confirmCalibration() {
    const val = parseFloat(dom.modalValue.value);
    if (!val || val <= 0) {
      dom.modalValue.focus();
      return;
    }
    const unitToInches = parseFloat(dom.modalUnit.value);
    const realInches = val * unitToInches;
    const newRatio = pendingPx / realInches; // pixels per inch

    const prevRatio = State.ratio;
    State.ratio = newRatio;
    closeModal();
    cleanupCalLine();
    rescaleAllFurniture(prevRatio, newRatio);
    setCalibrating(false);
    updateScaleReadouts();
    setHint("Scale calibrated. Furniture now renders at true size.");
  }

  function updateScaleReadouts() {
    if (State.ratio) {
      const txt = State.ratio.toFixed(3) + " px/in";
      dom.scaleValuePanel.textContent = txt;
      dom.statusScale.textContent = txt;
    } else {
      dom.scaleValuePanel.textContent = "— px / in";
      dom.statusScale.textContent = "uncalibrated";
    }
  }

  /* ----------------------------- Furniture ----------------------------- */
  function activeRatio() {
    return State.ratio || State.DEFAULT_RATIO;
  }

  // Build a furniture object as a Group (rect + label) so rotation keeps the
  // text glued to the box. We store real dimensions + the ratio at creation
  // time so the piece can be re-scaled on recalibration.
  function createFurniture(item) {
    const ratio = activeRatio();
    const w = item.width_in * ratio;
    const h = item.depth_in * ratio;

    const rect = new fabric.Rect({
      width: w,
      height: h,
      fill: FILL,
      stroke: STROKE,
      strokeWidth: STROKE_W,
      strokeUniform: true,
      originX: "center",
      originY: "center",
      rx: 1,
      ry: 1,
    });

    const label = new fabric.Text("", {
      fontSize: LABEL_FONT,
      fontFamily: "IBM Plex Mono, monospace",
      fill: LABEL_COLOR,
      textAlign: "center",
      originX: "center",
      originY: "center",
      editable: false,
    });

    const group = new fabric.Group([rect, label], {
      left: viewportCenter().x,
      top: viewportCenter().y,
      originX: "center",
      originY: "center",
      subTargetCheck: false,
      // Scale-accurate: disable resize handles, allow move + rotate only.
      lockScalingX: true,
      lockScalingY: true,
      lockSkewingX: true,
      lockSkewingY: true,
      hasControls: true,
      // expose only rotation control
      isFurniture: true,
      realW: item.width_in,
      realH: item.depth_in,
      creationRatio: ratio,
      itemName: item.name,
      shortName: getShort(item),
      dimText: `${trimNum(item.width_in)}" × ${trimNum(item.depth_in)}"`,
    });

    composeLabel(group);

    // Give this piece its own control set so we can attach a delete button
    // without affecting other object types.
    group.controls = {
      ...fabric.Object.prototype.controls,
      deleteControl: deleteControl,
    };

    // Hide scaling/middle controls — keep the rotation handle (mtr) and the
    // delete button (×).
    group.setControlsVisibility({
      tl: false, tr: false, bl: false, br: false,
      ml: false, mr: false, mt: false, mb: false,
      mtr: true,
      deleteControl: true,
    });

    canvas.add(group);
    canvas.setActiveObject(group);
    dom.emptyState.classList.add("hidden");
    canvas.requestRenderAll();
    runCollisionPass();
    return group;
  }

  // ---- On-canvas delete (×) control --------------------------------------
  function removeFurniturePiece(eventData, transform) {
    const target = transform.target;
    // Capture the canvas first — remove() clears target.canvas.
    const c = target && target.canvas;
    if (c) {
      c.remove(target);
      c.discardActiveObject();
      c.requestRenderAll();
      runCollisionPass();
    }
    return true;
  }

  function renderDeleteIcon(ctx, left, top, _styleOverride, fabricObject) {
    const r = 11;
    ctx.save();
    ctx.translate(left, top);
    ctx.rotate(fabric.util.degreesToRadians(fabricObject.angle));
    // Circle
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2, false);
    ctx.fillStyle = "#e06c75";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#14161b";
    ctx.stroke();
    // × glyph
    const a = 4.5;
    ctx.strokeStyle = "#14161b";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-a, -a);
    ctx.lineTo(a, a);
    ctx.moveTo(a, -a);
    ctx.lineTo(-a, a);
    ctx.stroke();
    ctx.restore();
  }

  const deleteControl = new fabric.Control({
    x: 0.5,
    y: -0.5,
    offsetX: 14,
    offsetY: -14,
    cursorStyle: "pointer",
    mouseUpHandler: removeFurniturePiece,
    render: renderDeleteIcon,
  });

  // Prefer the curated short label; fall back to trimming parentheticals.
  function getShort(item) {
    if (item.short) return item.short;
    return item.name.replace(/\s*\(.*?\)\s*/g, " ").trim();
  }

  // Shorten a name with an ellipsis so it fits the box width at the label font.
  function fitName(name, boxWidthPx) {
    const charW = LABEL_FONT * 0.62; // monospace approximation
    const maxChars = Math.max(3, Math.floor((boxWidthPx - 6) / charW));
    if (name.length <= maxChars) return name;
    return name.slice(0, maxChars - 1).trimEnd() + "…";
  }

  // Set the in-box label: a small name by default, name + dimensions when the
  // Aa toggle is on. Always visible so placed pieces stay identifiable.
  function composeLabel(group) {
    const rect = group._objects[0];
    const label = group._objects[1];
    const boxWidth = rect.width * (group.scaleX || 1); // effective on-plan width
    const name = fitName(group.shortName, boxWidth);
    label.set("text", State.showLabels ? `${name}\n${group.dimText}` : name);
    group.dirty = true; // groups cache their render; force a redraw
  }

  // Re-scale every placed piece when the ratio changes so real sizes hold.
  function rescaleAllFurniture(prevRatio, newRatio) {
    if (!prevRatio) {
      // First calibration: pieces were built at DEFAULT_RATIO.
      prevRatio = State.DEFAULT_RATIO;
    }
    canvas.forEachObject((o) => {
      if (!o.isFurniture) return;
      const factor = newRatio / o.creationRatio;
      o.scaleX = factor;
      o.scaleY = factor;
      o.setCoords();
      composeLabel(o); // re-fit the name to the new box size
    });
    canvas.requestRenderAll();
    runCollisionPass();
  }

  function viewportCenter() {
    const vpt = canvas.viewportTransform;
    const zoom = canvas.getZoom();
    return {
      x: (canvas.getWidth() / 2 - vpt[4]) / zoom,
      y: (canvas.getHeight() / 2 - vpt[5]) / zoom,
    };
  }

  /* --------------------------- Collision pass --------------------------- */
  // Oriented bounding-box intersection via Fabric's intersectsWithObject.
  function runCollisionPass() {
    const pieces = canvas.getObjects().filter((o) => o.isFurniture);
    const hit = new Set();
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        if (pieces[i].intersectsWithObject(pieces[j], true, true)) {
          hit.add(pieces[i]);
          hit.add(pieces[j]);
        }
      }
    }
    pieces.forEach((p) => {
      const rect = p._objects && p._objects[0];
      if (!rect) return;
      const want = hit.has(p) ? STROKE_WARN : STROKE;
      if (rect.stroke !== want) rect.set("stroke", want);
    });
    canvas.requestRenderAll();
  }

  canvas.on("object:moving", () => {
    if (State.calibrating) return;
    runCollisionPass();
  });
  canvas.on("object:rotating", runCollisionPass);
  canvas.on("object:modified", runCollisionPass);

  /* ----------------------- Selection-driven hints ----------------------- */
  canvas.on("selection:created", onSelect);
  canvas.on("selection:updated", onSelect);
  canvas.on("selection:cleared", () => {
    if (!State.calibrating) setHint(defaultHint());
  });
  function onSelect(e) {
    const o = (e.selected && e.selected[0]) || canvas.getActiveObject();
    if (o && o.isFurniture) {
      setHint(
        `${o.itemName} selected · drag to move, top handle to rotate, × button or Delete key to remove.`
      );
    }
  }

  // Delete / Backspace removes selected furniture.
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "select" || tag === "textarea") return;
    const active = canvas.getActiveObjects();
    if (active.length) {
      active.forEach((o) => o.isFurniture && canvas.remove(o));
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      runCollisionPass();
      e.preventDefault();
    }
  });

  /* ----------------------------- Catalog UI ----------------------------- */
  function renderCatalog() {
    const frag = document.createDocumentFragment();
    FURNITURE_DATA.categories.forEach((cat) => {
      const title = document.createElement("div");
      title.className = "cat-group-title";
      title.textContent = cat.name;
      frag.appendChild(title);

      cat.items.forEach((item) => {
        const btn = document.createElement("button");
        btn.className = "cat-item";
        btn.type = "button";

        const name = document.createElement("span");
        name.className = "cat-item-name";
        name.textContent = item.name;

        const dims = document.createElement("span");
        dims.className = "cat-item-dims";
        dims.textContent =
          `${trimNum(item.width_in)}" W × ${trimNum(item.depth_in)}" D` +
          (item.height_in != null ? ` × ${trimNum(item.height_in)}" H` : "");

        btn.appendChild(name);
        btn.appendChild(dims);

        if (item.notes) {
          const note = document.createElement("span");
          note.className = "cat-item-note";
          note.textContent = item.notes;
          btn.appendChild(note);
        }

        btn.addEventListener("click", () => {
          if (!State.hasPlan) {
            setHint("Tip: upload a floor plan first so pieces have context.");
          } else if (!State.ratio) {
            setHint("Heads up: scale is uncalibrated — using a default ratio.");
          }
          createFurniture(item);
        });

        frag.appendChild(btn);
      });
    });
    dom.catalog.appendChild(frag);
  }

  dom.clearFurnitureBtn.addEventListener("click", () => {
    canvas.getObjects()
      .filter((o) => o.isFurniture)
      .forEach((o) => canvas.remove(o));
    canvas.discardActiveObject();
    canvas.requestRenderAll();
  });

  /* --------------------------- Viewport tools --------------------------- */
  function zoomBy(factor) {
    let zoom = canvas.getZoom() * factor;
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const center = { x: canvas.getWidth() / 2, y: canvas.getHeight() / 2 };
    canvas.zoomToPoint(center, zoom);
    updateZoomLabel();
  }
  dom.zoomInBtn.addEventListener("click", () => zoomBy(1.2));
  dom.zoomOutBtn.addEventListener("click", () => zoomBy(1 / 1.2));
  dom.zoomResetBtn.addEventListener("click", () => {
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    updateZoomLabel();
  });
  dom.fitBtn.addEventListener("click", fitToPlan);
  dom.labelsBtn.addEventListener("click", () => setLabelsDetailed(!State.showLabels));
  dom.downloadBtn.addEventListener("click", downloadFloorPlan);

  // Export a high-quality PNG of the whole arrangement (floor plan + furniture),
  // independent of the current zoom/pan. Saves as floorplan_furnished.png.
  function downloadFloorPlan() {
    const objs = canvas.getObjects();
    if (!objs.length) {
      setHint("Nothing to export yet — add a floor plan or furniture first.");
      return;
    }

    const savedVpt = canvas.viewportTransform.slice();
    const savedBg = canvas.backgroundColor;
    canvas.discardActiveObject();
    // Identity transform so scene coords map 1:1 to the export crop.
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

    // Tight bounding box around all content, in scene coordinates.
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    objs.forEach((o) => {
      const r = o.getBoundingRect(true, true); // absolute, freshly calculated
      minX = Math.min(minX, r.left);
      minY = Math.min(minY, r.top);
      maxX = Math.max(maxX, r.left + r.width);
      maxY = Math.max(maxY, r.top + r.height);
    });
    const pad = 28;
    const left = minX - pad;
    const top = minY - pad;
    const width = maxX - minX + pad * 2;
    const height = maxY - minY + pad * 2;

    // Solid backdrop so areas outside the plan image aren't transparent.
    canvas.backgroundColor = "#16181d";

    const dataURL = canvas.toDataURL({
      format: "png",
      left,
      top,
      width,
      height,
      multiplier: 2, // 2x for a crisp, high-quality export
    });

    // Restore the interactive view exactly as it was.
    canvas.backgroundColor = savedBg;
    canvas.setViewportTransform(savedVpt);
    canvas.requestRenderAll();

    const a = document.createElement("a");
    a.href = dataURL;
    a.download = "floorplan_furnished.png";
    document.body.appendChild(a);
    a.click();
    a.remove();

    setHint("Saved floorplan_furnished.png");
  }

  // Toggle dimensions on the in-box labels. The small name tag always shows;
  // this adds/removes the "W × D" line beneath it on every placed piece.
  function setLabelsDetailed(on) {
    State.showLabels = on;
    dom.labelsBtn.classList.toggle("is-active", on);
    dom.labelsBtn.title = on
      ? "Hide dimensions on placed items"
      : "Show dimensions on placed items";
    canvas.forEachObject((o) => {
      if (o.isFurniture) composeLabel(o);
    });
    canvas.requestRenderAll();
  }

  function fitToPlan() {
    const plan = canvas.getObjects().find((o) => o.isFloorPlan);
    if (!plan) {
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      updateZoomLabel();
      return;
    }
    const pw = plan.width * plan.scaleX;
    const ph = plan.height * plan.scaleY;
    const zoom = Math.min(canvas.getWidth() / pw, canvas.getHeight() / ph) * 0.92;
    const cx = plan.left + pw / 2;
    const cy = plan.top + ph / 2;
    // Build the full transform and apply it once so object coords stay valid.
    canvas.setViewportTransform([
      zoom,
      0,
      0,
      zoom,
      canvas.getWidth() / 2 - cx * zoom,
      canvas.getHeight() / 2 - cy * zoom,
    ]);
    updateZoomLabel();
  }

  /* ------------------------------ Helpers ------------------------------ */
  function setMode(m) {
    dom.statusMode.textContent = m;
  }
  function setHint(t) {
    dom.statusHint.textContent = t;
  }
  function defaultHint() {
    if (!State.hasPlan) return "Upload a floor plan to begin.";
    if (!State.ratio) return "Calibrate the scale (step 02) for true sizing.";
    return "Add furniture from the catalog, then drag to arrange.";
  }

  function trimNum(n) {
    return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(2)));
  }

  // Render inches as feet'inches" for human-readable cursor readout.
  function fmtFtIn(inches) {
    const sign = inches < 0 ? "-" : "";
    inches = Math.abs(inches);
    const ft = Math.floor(inches / 12);
    const inch = Math.round(inches - ft * 12);
    return `${sign}${ft}'${inch}"`;
  }

  /* ------------------------------- Boot ------------------------------- */
  renderCatalog();
  updateScaleReadouts();
  updateZoomLabel();
  setHint(defaultHint());

  // Expose for console debugging without leaking into globals elsewhere.
  window.__PLUMB__ = { canvas, State };
})();
