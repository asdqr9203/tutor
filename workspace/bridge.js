/* focus-reader 桥脚本：在教材 iframe 内运行，回传锚点/选中/视口，接收高亮指令 */
(function () {
  if (window.__focusReaderBridge) return;
  window.__focusReaderBridge = true;
  var SELECTOR = 'h1, h2, h3, p, li, table, blockquote, pre, .quote, .formula, .seminar, .hook, .archive p, .versus .col';
  var blocks = [];
  function injectAnchors() {
    var existing = document.querySelectorAll('[data-anchor]');
    if (existing.length) { blocks = Array.prototype.slice.call(existing); return; }
    blocks = Array.prototype.slice.call(document.querySelectorAll(SELECTOR)).filter(function (el) {
      if (el.tagName === 'LI') return false;
      if (el.closest('.toc')) return false;
      return (el.textContent || '').trim().length > 0;
    });
    blocks.forEach(function (el, i) { el.setAttribute('data-anchor', 'b' + (i + 1)); });
  }
  function post(data) { try { window.parent.postMessage(data, '*'); } catch (e) {} }
  function onSelect(e) {
    var sel = window.getSelection();
    var text = sel ? sel.toString().trim() : '';
    if (text.length > 1 && text.length < 500) {
      var node = sel.anchorNode;
      var el = node && node.parentElement ? node.parentElement.closest('[data-anchor]') : null;
      post({ type: 'focus-reader:selection', quote: text, anchorId: el ? el.getAttribute('data-anchor') : null, x: e.clientX, y: e.clientY });
    } else {
      post({ type: 'focus-reader:selection-clear' });
    }
  }
  function onViewport() {
    if (!blocks.length) return;
    var top = 0, best = Infinity;
    blocks.forEach(function (el, i) { var d = Math.abs(el.getBoundingClientRect().top); if (d < best) { best = d; top = i; } });
    var K = 2;
    var ids = blocks.slice(Math.max(0, top - K), top + K + 1).map(function (el) { return el.getAttribute('data-anchor'); });
    post({ type: 'focus-reader:viewport', anchorId: blocks[top].getAttribute('data-anchor'), windowIds: ids });
  }
  function onMessage(e) {
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'focus-reader:highlight' && d.anchorId) {
      var el = document.querySelector('[data-anchor="' + d.anchorId + '"]');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('hl-mark');
        setTimeout(function () { el.classList.remove('hl-mark'); }, 1500);
      }
    } else if (d.type === 'focus-reader:highlight-selection') {
      var sel = window.getSelection();
      if (sel && sel.rangeCount && !sel.isCollapsed) {
        try {
          var range = sel.getRangeAt(0);
          var span = document.createElement('span');
          span.className = 'hl-mark';
          span.textContent = sel.toString();
          range.surroundContents(span);
          sel.removeAllRanges();
        } catch (err) {}
      }
    }
  }
  function init() {
    injectAnchors();
    var style = document.createElement('style');
    style.textContent = '.hl-mark{background:rgba(65,118,230,.25)!important;outline:1px solid rgba(65,118,230,.6)}';
    document.head.appendChild(style);
    document.addEventListener('mouseup', onSelect);
    document.addEventListener('keyup', onSelect);
    window.addEventListener('scroll', onViewport, { passive: true });
    window.addEventListener('message', onMessage);
    setTimeout(onViewport, 300);
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init); }
  else { init(); }
})();
