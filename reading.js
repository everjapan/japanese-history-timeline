(() => {
  const $=id=>document.getElementById(id);
  [['toggle-kana','hide-kana'],['toggle-zh','hide-zh']].forEach(([id,cls])=>$(id).addEventListener('click',()=>{$(id).setAttribute('aria-pressed',String(!document.body.classList.toggle(cls)));}));
  $('audio-speed').addEventListener('change',()=>{$('reader-audio').playbackRate=Number($('audio-speed').value);});
})();
