(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const PREFIX = "everjapan:history:ink:v1:";
  const COLORS = ["#bd463c", "#336ca3", "#397452", "#293d34"];

  // Keep old notes separate if the source sentence is changed in a future edition.
  function fingerprint(text) {
    let hash = 2166136261;
    for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
    return (hash >>> 0).toString(36);
  }

  function validStrokes(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(stroke => stroke && COLORS.includes(stroke.color)
      && Number.isFinite(stroke.width) && stroke.width >= 1 && stroke.width <= 30
      && Array.isArray(stroke.points) && stroke.points.length > 0
      && stroke.points.every(p => Array.isArray(p) && p.length === 2
        && p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 1920 && p[1] >= 0 && p[1] <= 1080));
  }

  function pathData(points) {
    const [first] = points;
    let d = `M${first[0]} ${first[1]}`;
    if (points.length === 1) return d + "l.01 0";
    for (const p of points.slice(1)) d += `L${p[0]} ${p[1]}`;
    return d;
  }

  function distanceToSegment(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = dx || dy ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }

  // Erase along the whole pointer movement, including fast drags between events.
  function hitsStroke(a, b, stroke) {
    const radius = 18 + stroke.width / 2;
    const points = stroke.points;
    for (let i = 0; i < points.length; i++) {
      if (distanceToSegment(points[i], a, b) <= radius) return true;
      if (i && (distanceToSegment(a, points[i - 1], points[i]) <= radius
        || distanceToSegment(b, points[i - 1], points[i]) <= radius
        || segmentsCross(a, b, points[i - 1], points[i]))) return true;
    }
    return false;
  }

  function segmentsCross(a, b, c, d) {
    const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  }

  window.createHistoryAnnotations = ({ previous, next }) => {
    const $ = id => document.getElementById(id);
    const stage = $("video-stage"), layer = $("annotation-layer"), ink = $("annotation-ink");
    const dock = $("annotation-dock"), tools = $("annotation-tools");
    const pages = new Map();
    let page, key, enabled = false, tool = "pen", color = COLORS[0], width = 5;
    let active = null;

    function update() {
      stage.classList.toggle("is-annotating", enabled);
      layer.classList.toggle("is-erasing", enabled && tool === "eraser");
      ["recording-annotations", "annotation-toggle"].forEach(id => $(id).setAttribute("aria-pressed", String(enabled)));
      $("annotation-toggle").setAttribute("aria-expanded", String(enabled));
      tools.hidden = !enabled;
      $("annotation-pen").setAttribute("aria-pressed", String(tool === "pen"));
      $("annotation-eraser").setAttribute("aria-pressed", String(tool === "eraser"));
      $("annotation-undo").disabled = !page?.undo.length;
      $("annotation-redo").disabled = !page?.redo.length;
      $("annotation-clear").disabled = !page?.strokes.length;
      $("annotation-status").textContent = page?.saveProblem
        ? "此浏览器未能保存批注，请在关闭前截图留存"
        : "批注自动保存在此浏览器";
    }

    function save() {
      if (!page || !key) return;
      try {
        if (page.strokes.length) window.localStorage.setItem(key, JSON.stringify(page.strokes));
        else window.localStorage.removeItem(key);
        page.saveProblem = false;
      } catch {
        // In-memory notes and undo still work when storage is unavailable or full.
        page.saveProblem = true;
      }
      update();
    }

    function pathFor(stroke) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", pathData(stroke.points));
      path.setAttribute("stroke", stroke.color);
      path.setAttribute("stroke-width", stroke.width);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      return path;
    }

    function paint() {
      ink.replaceChildren(...page.strokes.map(pathFor));
    }

    function remember(before) {
      page.undo.push(before);
      if (page.undo.length > 50) page.undo.shift();
      page.redo = [];
      save();
    }

    function finish() {
      if (!active) return;
      const done = active;
      active = null;
      if (layer.hasPointerCapture?.(done.id)) layer.releasePointerCapture(done.id);
      if (page.strokes !== done.before) remember(done.before);
    }

    function setEnabled(value) {
      finish();
      enabled = value;
      dock.hidden = false;
      update();
    }

    function chooseTool(value) {
      finish();
      tool = value;
      setEnabled(true);
    }

    function point(event) {
      // The SVG is inside the transformed 1920×1080 canvas, excluding letterboxing.
      const rect = layer.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return [Math.max(0, Math.min(1920, Math.round((event.clientX - rect.left) * 192000 / rect.width) / 100)),
        Math.max(0, Math.min(1080, Math.round((event.clientY - rect.top) * 108000 / rect.height) / 100))];
    }

    function erase(from, to) {
      const remaining = page.strokes.filter(stroke => !hitsStroke(from, to, stroke));
      if (remaining.length !== page.strokes.length) {
        page.strokes = remaining;
        paint();
      }
    }

    function move(event) {
      if (!active || event.pointerId !== active.id) return;
      event.preventDefault();
      const samples = event.getCoalescedEvents?.() || [];
      for (const sample of samples.length ? samples : [event]) {
        const p = point(sample);
        if (!p) continue;
        if (active.erasing) erase(active.last, p);
        else {
          const points = active.stroke.points, last = points[points.length - 1];
          if (Math.hypot(last[0] - p[0], last[1] - p[1]) >= .7) points.push(p);
        }
        active.last = p;
      }
      if (!active.erasing) active.path.setAttribute("d", pathData(active.stroke.points));
    }

    layer.addEventListener("pointerdown", event => {
      // Ignore palms/fingers. A Sidecar Pencil can arrive as a mouse pointer.
      if (!enabled || !page || active || event.pointerType === "touch"
        || event.isPrimary === false || ![0, 5].includes(event.button)) return;
      const p = point(event);
      if (!p) return;
      event.preventDefault();
      stage.focus({ preventScroll: true });
      active = { id: event.pointerId, before: page.strokes, last: p, erasing: tool === "eraser" || event.button === 5 };
      if (active.erasing) erase(p, p);
      else {
        active.stroke = { color, width, points: [p] };
        active.path = pathFor(active.stroke);
        page.strokes = [...page.strokes, active.stroke];
        ink.appendChild(active.path);
      }
      layer.setPointerCapture?.(event.pointerId);
    });
    layer.addEventListener("pointermove", move);
    layer.addEventListener("pointerup", event => {
      if (event.pointerId !== active?.id) return;
      move(event);
      finish();
    });
    ["pointercancel", "lostpointercapture"].forEach(type => layer.addEventListener(type, event => {
      if (event.pointerId === active?.id) finish();
    }));
    layer.addEventListener("contextmenu", event => { if (enabled) event.preventDefault(); });
    window.addEventListener("blur", finish);
    window.addEventListener("pagehide", finish);
    document.addEventListener("visibilitychange", () => { if (document.hidden) finish(); });
    document.addEventListener("fullscreenchange", finish);

    function history(redo = false) {
      finish();
      if (!page) return;
      const from = redo ? page.redo : page.undo, to = redo ? page.undo : page.redo;
      if (!from.length) return;
      to.push(page.strokes);
      page.strokes = from.pop();
      paint();
      save();
    }

    ["recording-annotations", "annotation-toggle"].forEach(id => $(id).addEventListener("click", () => setEnabled(!enabled)));
    $("annotation-pen").addEventListener("click", () => chooseTool("pen"));
    $("annotation-eraser").addEventListener("click", () => chooseTool("eraser"));
    $("annotation-undo").addEventListener("click", () => history());
    $("annotation-redo").addEventListener("click", () => history(true));
    $("annotation-clear").addEventListener("click", () => {
      finish();
      if (!page?.strokes.length) return;
      const before = page.strokes;
      page.strokes = [];
      paint();
      remember(before);
    });
    $("annotation-hide").addEventListener("click", () => { dock.hidden = true; stage.focus({ preventScroll: true }); });
    $("annotation-previous").addEventListener("click", previous);
    $("annotation-next").addEventListener("click", next);
    $("annotation-size").addEventListener("change", () => {
      finish();
      width = Number($("annotation-size").value);
    });
    document.querySelectorAll("[data-ink]").forEach(button => button.addEventListener("click", () => {
      color = button.dataset.ink;
      document.querySelectorAll("[data-ink]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
      chooseTool("pen");
    }));
    document.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.altKey || event.target.closest?.("dialog, input, select, textarea, [contenteditable]")) return;
      const keyName = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        if ((enabled || document.fullscreenElement === stage) && keyName === "z") {
          event.preventDefault();
          history(event.shiftKey);
        }
        return;
      }
      if (keyName === "p") setEnabled(!enabled);
      else if (keyName === "h") dock.hidden = !dock.hidden;
      else if (enabled && keyName === "b") chooseTool("pen");
      else if (enabled && keyName === "e") chooseTool("eraser");
      else return;
      event.preventDefault();
    });

    update();
    return {
      setPage(id, identity, index, total) {
        const nextKey = PREFIX + id + ":" + fingerprint(identity);
        if (nextKey !== key) {
          finish();
          key = nextKey;
          if (!pages.has(key)) {
            let strokes = [], saveProblem = false;
            try {
              strokes = validStrokes(JSON.parse(window.localStorage.getItem(key) || "[]"));
              saveProblem = false;
            } catch { saveProblem = true; }
            pages.set(key, { strokes, undo: [], redo: [], saveProblem });
          }
          page = pages.get(key);
          paint();
        }
        $("annotation-previous").disabled = index === 0;
        $("annotation-next").disabled = index === total - 1;
        $("annotation-page").textContent = `${index + 1} / ${total}`;
        update();
      },
    };
  };
})();
