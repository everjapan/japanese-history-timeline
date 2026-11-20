(() => {
  "use strict";
  const events = window.HISTORY_EVENTS;
  const $ = (id) => document.getElementById(id);
  const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plain = (text) => text.replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g, "$1");
  const ruby = (text) => escape(text).replace(/\[([^\[\]|]+)\|([^\[\]|]+)\]/g, "<ruby>$1<rp>（</rp><rt>$2</rt><rp>）</rp></ruby>");
  let currentEvent;
  let slides = [];
  let currentIndex = 0;
  const annotations = window.createHistoryAnnotations({
    previous: () => moveSlide(currentIndex - 1),
    next: () => moveSlide(currentIndex + 1),
  });

  function makeSlides(event) {
    const pages = [{ kind: "opening", label: "片头 · 标题" }];
    let sentenceNumber = 0;
    event.paragraphs.forEach((paragraph, paragraphIndex) => {
      paragraph.sentences.forEach(sentence => {
        sentenceNumber++;
        pages.push({ kind: "reading", ja: sentence.ja, zh: sentence.zh, paragraph: paragraphIndex + 1, label: `正文 ${sentenceNumber} · ${plain(sentence.ja).slice(0,16)}…` });
      });
    });
    pages.push({ kind: "ending", label: "片尾 · 本期回顾" });
    return pages;
  }

  function fitReading() {
    const box = $("video-reading"), ja = $("video-japanese"), zh = $("video-chinese");
    let size = 56;
    ja.style.fontSize = `${size}px`; zh.style.fontSize = '32px';
    while (box.scrollHeight > $("video-content").clientHeight && size > 36) {
      size -= 2; ja.style.fontSize = `${size}px`; zh.style.fontSize = `${Math.max(26, size * .57)}px`;
    }
  }

  function resizeStage() {
    const stage = $("video-stage").getBoundingClientRect();
    const scale = Math.min(stage.width / 1920, stage.height / 1080);
    $("video-canvas").style.setProperty("--video-scale", String(scale));
  }

  function renderSlide() {
    const slide = slides[currentIndex];
    $("video-opening").hidden = slide.kind !== "opening";
    $("video-reading").hidden = slide.kind !== "reading";
    $("video-ending").hidden = slide.kind !== "ending";
    if (slide.kind === "reading") {
      $("video-section-label").textContent = `本文を読む · 原书第 ${currentEvent.pages[currentEvent.pages.length - 1]} 页 / 第 ${slide.paragraph} 段`;
      $("video-japanese").innerHTML = ruby(slide.ja);
      $("video-chinese").textContent = slide.zh;
      fitReading();
    }
    $("slide-previous").disabled = currentIndex === 0;
    $("slide-next").disabled = currentIndex === slides.length - 1;
    $("slide-select").value = String(currentIndex);
    $("slide-status").textContent = `${currentIndex + 1} / ${slides.length}`;
    $("video-page").textContent = `${String(currentIndex + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
    $("video-progress").style.width = `${((currentIndex + 1) / slides.length) * 100}%`;
    const identity = slide.kind === "reading" ? plain(slide.ja) : [currentEvent.titlePlain, currentEvent.subtitle, currentEvent.description].map(text => plain(text || "")).join("\n");
    annotations.setPage(`${currentEvent.id}/${slide.kind}/${currentIndex}`, identity, currentIndex, slides.length);
    document.title = `${currentEvent.titleZh} · ${currentIndex + 1}/${slides.length} · 视频排版`;
  }

  function loadFromHash() {
    const [id, page] = location.hash.slice(1).split("/");
    const event = events.find((item) => item.id === id) || events[0];
    if (currentEvent !== event) {
      currentEvent = event;
      slides = makeSlides(event);
      $("recording-event").value = event.id;
      $("video-year").textContent = String(event.year);
      $("video-year").style.fontSize = String(event.year).length > 4 ? '46px' : '88px';
      $("video-year-prefix").textContent = event.kind === 'column' ? '' : 'AD';
      $("video-chapter").textContent = event.group;
      $("video-era").textContent = event.kind === 'column' ? 'LITERATURE' : '日本史を読む';
      $("video-event-title").style.fontSize = plain(event.title).length > 13 ? '28px' : '36px';
      $("video-opening-title").style.fontSize = plain(event.title).length > 15 ? '48px' : plain(event.title).length > 8 ? '64px' : '80px';
      $("video-event-title").innerHTML = ruby(event.title);
      $("video-event-zh").textContent = event.titleZh;
      $("video-portrait").src = `assets/${event.image}`;
      $("video-portrait").alt = `${event.titleZh}的原书角色插画`;
      $("video-opening-title").innerHTML = ruby(event.title);
      $("video-opening-subtitle").innerHTML = ruby(event.subtitle);
      $("video-opening-zh").textContent = event.subtitleZh;
      $("video-ending-summary").textContent = event.description;
      $("video-source").textContent = `《萌えて覚える社会の常識 日本史年表》 · p.${event.pages.join("–")} · 年代与表述依原书`;
      $("slide-select").innerHTML = slides.map((slide, index) => `<option value="${index}">${String(index + 1).padStart(2, "0")} · ${escape(slide.label)}</option>`).join("");
    }
    const requested = Number(page || 1);
    currentIndex = Number.isInteger(requested) ? Math.max(0, Math.min(slides.length - 1, requested - 1)) : 0;
    renderSlide();
  }

  function moveSlide(index) {
    const next = Math.max(0, Math.min(slides.length - 1, index));
    if (next === currentIndex) return;
    location.hash = `${currentEvent.id}/${next + 1}`;
  }

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if ($("video-stage").requestFullscreen) await $("video-stage").requestFullscreen();
      else throw new Error("Fullscreen unavailable");
      $("recording-notice").textContent = "";
    } catch {
      $("recording-notice").textContent = "此浏览器暂时无法进入全屏。可在独立浏览器打开本页，或录制上方的 16:9 画面区域。";
    }
  }

  $("recording-event").innerHTML = events.map((event) => `<option value="${event.id}">${event.year} · ${event.titleZh}</option>`).join("");
  $("recording-event").addEventListener("change", () => { location.hash = $("recording-event").value; });
  $("slide-previous").addEventListener("click", () => moveSlide(currentIndex - 1));
  $("slide-next").addEventListener("click", () => moveSlide(currentIndex + 1));
  $("slide-select").addEventListener("change", () => moveSlide(Number($("slide-select").value)));
  [["recording-kana", "hide-kana"], ["recording-zh", "hide-zh"]].forEach(([id, className]) => {
    $(id).addEventListener("click", () => {
      const hidden = $("video-canvas").classList.toggle(className);
      $(id).setAttribute("aria-pressed", String(!hidden));
    });
  });
  $("recording-fullscreen").addEventListener("click", fullscreen);
  document.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.("input, select, textarea, [contenteditable]")) return;
    if (["ArrowRight", "PageDown"].includes(event.key)) { event.preventDefault(); moveSlide(currentIndex + 1); }
    else if (["ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); moveSlide(currentIndex - 1); }
    else if (event.key === "Home") { event.preventDefault(); moveSlide(0); }
    else if (event.key === "End") { event.preventDefault(); moveSlide(slides.length - 1); }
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
  if ("ResizeObserver" in window) new ResizeObserver(resizeStage).observe($("video-stage"));
  loadFromHash();
  resizeStage();
})();
