(() => {
  "use strict";
  const events = window.HISTORY_EVENTS;
  const $ = id => document.getElementById(id);
  const base = document.body.dataset.base || "";
  const escape = text => String(text || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plain = text => text.replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g, "$1");
  const ruby = text => escape(text).replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g, "<ruby>$1<rp>（</rp><rt>$2</rt><rp>）</rp></ruby>");
  let currentEvent, sentences = [], currentIndex = 0, sourceIndex = 0;
  const annotations = window.createHistoryAnnotations({ previous: () => move(-1), next: () => move(1) });

  function resizeStage() {
    const rect = $("video-stage").getBoundingClientRect();
    $("video-canvas").style.setProperty("--video-scale", String(Math.min(rect.width / 1920, rect.height / 1080)));
  }

  function showSource() {
    const printed = currentEvent.pages[sourceIndex];
    const src = `${base}assets/book-pages/${String(printed).padStart(3, "0")}.webp`;
    if ($("book-page-image").getAttribute("src") !== src) {
      $("book-image-notice").hidden = true;
      $("book-page-image").src = src;
    }
    $("book-page-image").alt = `《萌えて覚える社会の常識 日本史年表》原书第 ${printed} 页`;
    $("book-page-label").textContent = `p.${printed}`;
    $("book-toolbar-page").textContent = `p.${printed}`;
    $("recording-source-page").value = String(sourceIndex);
    $("book-previous").disabled = sourceIndex === 0;
    $("book-next").disabled = sourceIndex === currentEvent.pages.length - 1;
    annotations.setPage(`split-v2/${currentEvent.id}/p${printed}/line${currentIndex}`, plain(sentences[currentIndex].ja), currentIndex, sentences.length);
  }

  function renderLine() {
    const rows = [...$("video-sentences").querySelectorAll(".reading-line")];
    rows.forEach((row, index) => {
      row.classList.toggle("is-current", index === currentIndex);
      row.setAttribute("aria-current", String(index === currentIndex));
    });
    const viewport = $("video-sentences"), row = rows[currentIndex];
    // Scroll only the sentence pane; the scanned page and video frame stay still.
    viewport.scrollTop = Math.max(0, row.offsetTop + row.offsetHeight / 2 - viewport.clientHeight / 2);
    $("slide-previous").disabled = currentIndex === 0;
    $("slide-next").disabled = currentIndex === sentences.length - 1;
    $("slide-select").value = String(currentIndex);
    $("slide-status").textContent = `${currentIndex + 1} / ${sentences.length}`;
    $("video-page").textContent = `${String(currentIndex + 1).padStart(2, "0")} / ${String(sentences.length).padStart(2, "0")}`;
    showSource();
    document.title = `${currentEvent.titleZh} · 第 ${currentIndex + 1} 句 · 日本史年表`;
  }

  function loadFromHash() {
    const [id, line] = location.hash.slice(1).split("/");
    const event = events.find(item => item.id === id) || events.find(item => item.id === document.body.dataset.eventId) || events[0];
    if (currentEvent !== event) {
      currentEvent = event;
      sentences = event.paragraphs.flatMap((paragraph, index) => paragraph.sentences.map((sentence, n) => ({ ...sentence, paragraph: index + 1, heading: n === 0 ? paragraph.heading : "", headingZh: n === 0 ? paragraph.headingZh : "" })));
      sourceIndex = event.pages.length - 1;
      $("recording-event").value = event.id;
      $("recording-source-page").innerHTML = event.pages.map((page, index) => `<option value="${index}">p.${page}</option>`).join("");
      $("video-chapter").textContent = event.group;
      $("video-meta").textContent = `${event.kind === "column" ? "文学专栏" : event.year} · 原书 p.${event.pages.join("–")}`;
      $("video-event-title").innerHTML = ruby(event.title);
      $("video-event-subtitle").innerHTML = ruby(event.subtitle);
      $("video-event-zh").textContent = [event.titleZh, event.subtitleZh].filter(Boolean).join(" · ");
      $("video-body-heading").innerHTML = event.bodyHeading ? `<span lang="ja">${ruby(event.bodyHeading)}</span><span class="translation">${escape(event.bodyHeadingZh)}</span>` : "";
      $("video-sentences").innerHTML = sentences.map((sentence, index) => `<div class="reading-line" role="listitem" data-line="${index}" tabindex="0" aria-label="第 ${index + 1} 句">${sentence.heading ? `<h3 lang="ja">${ruby(sentence.heading)}</h3><p class="translation line-heading-zh">${escape(sentence.headingZh)}</p>` : ""}<span class="line-number">${String(index + 1).padStart(2, "0")}</span><p class="line-ja" lang="ja">${ruby(sentence.ja)}</p><p class="line-zh translation">${escape(sentence.zh)}</p></div>`).join("");
      $("slide-select").innerHTML = sentences.map((sentence, index) => `<option value="${index}">${String(index + 1).padStart(2, "0")} · ${escape(plain(sentence.ja).slice(0, 24))}…</option>`).join("");
      $("video-source").textContent = "《萌えて覚える社会の常識 日本史年表》 · 日本史愛好倶楽部 / PHP研究所 · 2009";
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
    const requested = Number(line || 1);
    currentIndex = Number.isInteger(requested) ? Math.max(0, Math.min(sentences.length - 1, requested - 1)) : 0;
    renderLine();
  }

  function moveTo(index) {
    const next = Math.max(0, Math.min(sentences.length - 1, index));
    if (next !== currentIndex) location.hash = `${currentEvent.id}/${next + 1}`;
  }
  function move(step) { moveTo(currentIndex + step); }
  function moveSource(step) {
    sourceIndex = Math.max(0, Math.min(currentEvent.pages.length - 1, sourceIndex + step));
    showSource();
  }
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
  $("recording-source-page").addEventListener("change", () => { sourceIndex = Number($("recording-source-page").value); showSource(); });
  $("book-previous").addEventListener("click", () => moveSource(-1));
  $("book-next").addEventListener("click", () => moveSource(1));
  $("book-page-image").addEventListener("error", () => { $("book-image-notice").hidden = false; });
  $("book-page-image").addEventListener("load", () => { $("book-image-notice").hidden = true; });
  $("slide-previous").addEventListener("click", () => move(-1));
  $("slide-next").addEventListener("click", () => move(1));
  $("slide-select").addEventListener("change", () => moveTo(Number($("slide-select").value)));
  $("video-sentences").addEventListener("click", event => {
    const row = event.target.closest("[data-line]");
    if (row) { moveTo(Number(row.dataset.line)); $("video-stage").focus({ preventScroll: true }); }
  });
  $("audio-speed").addEventListener("change", () => { $("reader-audio").playbackRate = Number($("audio-speed").value); });
  [["recording-kana", "hide-kana"], ["recording-zh", "hide-zh"]].forEach(([id, className]) => {
    $(id).addEventListener("click", () => {
      $(id).setAttribute("aria-pressed", String(!$("video-canvas").classList.toggle(className)));
      renderLine();
    });
  });
  $("recording-fullscreen").addEventListener("click", fullscreen);
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("input, select, textarea, [contenteditable], audio")) return;
    if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) { event.preventDefault(); move(1); }
    else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); move(-1); }
    else if (event.key === "Home") { event.preventDefault(); moveTo(0); }
    else if (event.key === "End") { event.preventDefault(); moveTo(sentences.length - 1); }
    else if (["Enter", " "].includes(event.key) && event.target.closest?.("[data-line]")) { event.preventDefault(); moveTo(Number(event.target.closest("[data-line]").dataset.line)); }
    else if (event.key === "[") moveSource(-1);
    else if (event.key === "]") moveSource(1);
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
  document.fonts?.ready.then(renderLine);
})();
