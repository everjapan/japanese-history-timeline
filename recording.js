(() => {
  "use strict";
  const events = window.HISTORY_EVENTS;
  const $ = id => document.getElementById(id);
  const base = document.body.dataset.base || "";
  const escape = text => String(text || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plain = text => text.replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g, "$1");
  const ruby = text => escape(text).replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g, "<ruby>$1<rp>（</rp><rt>$2</rt><rp>）</rp></ruby>");
  let currentEvent, steps = [], currentIndex = 0;
  const readingDialog = $("reading-dialog");
  const annotations = window.createHistoryAnnotations({ previous: () => move(-1), next: () => move(1) });

  function resizeStage() {
    const rect = $("video-stage").getBoundingClientRect();
    $("video-canvas").style.setProperty("--video-scale", String(Math.min(rect.width / 1920, rect.height / 1080)));
  }

  function showSpread(pages) {
    const frames = pages.map(printed => {
      const frame = document.createElement("div");
      frame.className = "book-page-frame";
      const image = document.createElement("img");
      image.alt = `原书第 ${printed} 页`;
      image.draggable = false;
      image.addEventListener("error", () => frame.classList.add("page-unavailable"));
      image.src = `${base}assets/book-pages/${String(printed).padStart(3, "0")}.webp`;
      frame.append(image);
      return frame;
    });
    $("book-spread").replaceChildren(...frames);
  }

  function updateProgress(animate = false) {
    const list = $("progress-lines");
    const active = list.children[currentIndex];
    const previous = list.querySelector("[aria-current]");
    previous?.removeAttribute("aria-current");
    previous?.classList.remove("is-current");
    active.setAttribute("aria-current", "step");
    active.classList.add("is-current");

    $("video-page").textContent = `${currentIndex + 1} / ${steps.length}`;
    const top = active.offsetTop + (active.offsetHeight - list.clientHeight) / 2;
    if (typeof list.scrollTo === "function") {
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      list.scrollTo({ top, behavior: animate && !reduceMotion ? "smooth" : "instant" });
    } else {
      list.scrollTop = top;
    }
  }

  function renderLine(animate) {
    $("slide-previous").disabled = currentIndex === 0;
    $("slide-next").disabled = currentIndex === steps.length - 1;
    $("slide-select").value = String(currentIndex);
    $("slide-status").textContent = `${currentIndex + 1} / ${steps.length}`;
    updateProgress(animate);
    const step = steps[currentIndex];
    // Body links and annotation IDs keep their original sentence numbers.
    const annotationId = step.label ? step.key : `line${Number(step.key) - 1}`;
    annotations.setPage(`spread-progress-v4/${currentEvent.id}/${annotationId}`, plain(step.ja), currentIndex, steps.length);
    document.title = `${currentEvent.titleZh} · ${step.label || `第 ${step.key} 句`} · 日本史年表`;
  }

  function renderReadingDialog(event) {
    const heading = text => text ? `<h3>${ruby(text)}</h3>` : "";
    const subtitle = $("reading-dialog-subtitle");
    $("reading-dialog-title").innerHTML = ruby(event.title);
    subtitle.innerHTML = ruby(event.subtitle);
    subtitle.hidden = !event.subtitle;
    $("reading-dialog-body").innerHTML = heading(event.secondPageHeading) + heading(event.bodyHeading) + event.paragraphs.map(paragraph =>
      heading(paragraph.heading) + `<p class="paragraph-ja">${ruby(paragraph.ja)}</p>`
    ).join("");
  }

  function loadFromHash() {
    const [id, line] = location.hash.slice(1).split("/");
    const event = events.find(item => item.id === id) || events.find(item => item.id === document.body.dataset.eventId) || events[0];
    const eventChanged = currentEvent !== event;
    if (eventChanged) {
      currentEvent = event;
      renderReadingDialog(event);
      steps = event.secondPageHeading ? [
        { key: "second-page-heading", label: "原书第二页标题", ja: event.secondPageHeading, zh: event.secondPageHeadingZh },
      ] : [
        { key: "title", label: "标题", ja: event.title, zh: event.titleZh },
        { key: "subtitle", label: "副标题", ja: event.subtitle, zh: event.subtitleZh },
      ].filter(step => step.ja);
      if (event.bodyHeading) {
        steps.push({ key: "body-heading", label: "小标题", ja: event.bodyHeading, zh: event.bodyHeadingZh });
      }
      let bodyNumber = 0;
      event.paragraphs.forEach((paragraph, index) => {
        if (paragraph.heading) {
          steps.push({ key: `heading-${index + 1}`, label: "小标题", ja: paragraph.heading, zh: paragraph.headingZh });
        }
        for (const sentence of paragraph.sentences) {
          steps.push({ ...sentence, key: String(++bodyNumber) });
        }
      });
      showSpread(event.pages);
      $("recording-event").value = event.id;
      $("video-chapter").textContent = event.group;
      $("video-meta").textContent = `${event.kind === "column" ? "文学专栏" : event.year} · 原书 p.${event.pages.join("–")}`;
      $("progress-lines").innerHTML = steps.map((step, index) =>
        `<li class="reading-line" data-line="${index}"><p class="line-ja" lang="ja">${ruby(step.ja)}</p><p class="line-zh translation" lang="zh-CN">${escape(step.zh)}</p></li>`
      ).join("");
      $("slide-select").innerHTML = steps.map((step, index) => {
        const text = plain(step.ja);
        const label = step.label || step.key.padStart(2, "0");
        return `<option value="${index}">${label} · ${escape(text.length > 24 ? text.slice(0, 24) + "…" : text)}</option>`;
      }).join("");
      $("reader-audio").pause();
      $("reader-audio").setAttribute("src", base + event.audio);
      $("reader-audio").playbackRate = Number($("audio-speed").value);
      $("download-article").href = `${base}translations/${event.stem}.md`;
      $("download-audio").href = base + event.audio;
      [["previous-article", -1], ["next-article", 1]].forEach(([id, step]) => {
        const neighbor = events[events.indexOf(event) + step];
        $(id).hidden = !neighbor;
        if (neighbor) $(id).href = `${base}readings/${neighbor.stem}.html`;
      });
      $("reading-source-note").hidden = !event.sourceNote;
      $("reading-source-note").open = false;
      $("reading-source-note").querySelector("p").innerHTML = escape(event.sourceNote) + (event.sourceReferences || []).map(ref => `<br><a href="${escape(ref.url)}">${escape(ref.title)}</a>`).join("");
    }
    const bodyNumber = /^-?\d+$/.test(line || "") ? Number(line) : null;
    const bodyLength = Number(steps.at(-1).key);
    const requested = bodyNumber === null ? line : String(Math.max(1, Math.min(bodyLength, bodyNumber)));
    const nextIndex = Math.max(0, steps.findIndex(step => step.key === requested));
    if (!eventChanged && nextIndex === currentIndex) return;
    const animate = !eventChanged && Math.abs(nextIndex - currentIndex) === 1;
    currentIndex = nextIndex;
    renderLine(animate);
  }

  function moveTo(index) {
    const next = Math.max(0, Math.min(steps.length - 1, index));
    if (next !== currentIndex) {
      location.hash = `${currentEvent.id}/${steps[next].key}`;
      loadFromHash();
    }
  }
  function move(step) { moveTo(currentIndex + step); }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $("video-stage").requestFullscreen();
      $("recording-notice").textContent = "";
    } catch {
      $("recording-notice").textContent = "此浏览器暂时无法进入全屏。可在独立浏览器打开本页，或录制上方的 16:9 画面区域。";
    }
  }

  $("recording-event").innerHTML = events.map(event => `<option value="${event.id}">${event.year} · ${escape(event.titleZh)}</option>`).join("");
  $("recording-event").addEventListener("change", () => { location.hash = $("recording-event").value; });
  $("slide-previous").addEventListener("click", () => move(-1));
  $("slide-next").addEventListener("click", () => move(1));
  $("slide-select").addEventListener("change", () => moveTo(Number($("slide-select").value)));
  $("audio-speed").addEventListener("change", () => { $("reader-audio").playbackRate = Number($("audio-speed").value); });
  $("open-reading-dialog").addEventListener("click", () => {
    readingDialog.showModal();
    $("reading-dialog-title").parentElement.scrollTop = 0;
  });
  readingDialog.addEventListener("close", () => $("reader-audio").pause());
  [["recording-kana", "hide-kana"], ["recording-zh", "hide-zh"]].forEach(([id, className]) => {
    $(id).addEventListener("click", () => {
      const hidden = $("video-canvas").classList.toggle(className);
      $(id).setAttribute("aria-pressed", String(!hidden));
      updateProgress();
    });
  });
  $("recording-fullscreen").addEventListener("click", fullscreen);
  document.addEventListener("keydown", event => {
    if (readingDialog.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("input, select, textarea, [contenteditable], audio")) return;
    if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) { event.preventDefault(); move(1); }
    else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); move(-1); }
    else if (event.key === "Home") { event.preventDefault(); moveTo(0); }
    else if (event.key === "End") { event.preventDefault(); moveTo(steps.length - 1); }
    else if (event.key.toLowerCase() === "c") $("recording-zh").click();
    else if (event.key.toLowerCase() === "j") $("recording-kana").click();
    else if (event.key.toLowerCase() === "f") fullscreen();
  });
  document.addEventListener("fullscreenchange", () => {
    $("recording-fullscreen").textContent = document.fullscreenElement ? "退出全屏 ↙" : "进入全屏 ↗";
    if (document.fullscreenElement) $("video-stage").focus({ preventScroll: true });
    resizeStage();
  });
  window.addEventListener("hashchange", loadFromHash);
  window.addEventListener("resize", resizeStage);
  window.addEventListener("pagehide", () => $("reader-audio").pause());
  if ("ResizeObserver" in window) new ResizeObserver(resizeStage).observe($("video-stage"));
  loadFromHash();
  resizeStage();
  document.fonts?.ready.then(() => updateProgress());
})();
