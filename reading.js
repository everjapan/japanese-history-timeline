(() => {
  const $=id=>document.getElementById(id);
  // Old sentence permalinks still open the corresponding reading mode.
  function redirectLegacy() {
    if (!/^#p\d{3}-[a-f0-9]{6}(?:\/[^/]+)?$/.test(location.hash)) return false;
    location.replace("../recording.html"+location.hash);
    return true;
  }
  if (redirectLegacy()) return;
  window.addEventListener('hashchange',redirectLegacy);
  [['toggle-kana','hide-kana'],['toggle-zh','hide-zh']].forEach(([id,cls])=>$(id).addEventListener('click',()=>{$(id).setAttribute('aria-pressed',String(!document.body.classList.toggle(cls)));}));
  window.addEventListener('pagehide',()=>$('reader-audio').pause());
  $('audio-speed').addEventListener('change',()=>{$('reader-audio').playbackRate=Number($('audio-speed').value);});
})();
