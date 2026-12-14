/* 도구함 — 공통 헬퍼 (모든 처리 로컬) */
(function () {
  'use strict';

  window.Toolbox = {
    formatBytes(bytes, digits) {
      if (!bytes && bytes !== 0) return '-';
      if (bytes < 1024) return bytes + ' B';
      var kb = bytes / 1024;
      if (kb < 1024) return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + ' KB';
      var mb = kb / 1024;
      return (mb < 10 ? mb.toFixed(2) : mb.toFixed(1)) + ' MB';
    },

    won(n) {
      if (!isFinite(n)) return '-';
      return Math.round(n).toLocaleString('ko-KR');
    },

    toast(message) {
      var el = document.getElementById('toast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'toast';
        el.className = 'toast';
        el.setAttribute('role', 'status');
        document.body.appendChild(el);
      }
      el.textContent = message;
      el.classList.add('show');
      clearTimeout(el._t);
      el._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
    },

    copyLink(btn) {
      var url = location.href;
      function done() { Toolbox.toast('링크를 복사했어요'); if (btn) { var t = btn.textContent; btn.textContent = '복사됨 ✓'; setTimeout(function () { btn.textContent = t; }, 1600); } }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, fallback);
      } else { fallback(); }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = url; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { Toolbox.toast('주소를 복사하지 못했어요'); }
        document.body.removeChild(ta);
      }
    },

    downloadBlob(blob, filename) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
    },

    /* 유효 숫자 입력값 읽기 */
    num(el, fallback) {
      if (!el) return fallback || 0;
      var v = parseFloat(String(el.value).replace(/,/g, ''));
      return isFinite(v) ? v : (fallback || 0);
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var y = document.getElementById('year');
    if (y) y.textContent = new Date().getFullYear();
    document.querySelectorAll('[data-copy-link]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        Toolbox.copyLink(b);
      });
    });
  });
})();
