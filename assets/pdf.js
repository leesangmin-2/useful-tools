/* 도구 2 — PDF 합치기 · 이미지→PDF (100% 브라우저, pdf-lib) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var PDFS = [];
  var IMGS = [];
  var seq = 0;
  var lastResult = null;

  var els = {
    pdfDrop: $('pdf-drop'), pdfInput: $('pdf-input'), pdfList: $('pdf-list'),
    pdfEmpty: $('pdf-empty'), pdfClear: $('pdf-clear'), pdfRun: $('pdf-run'),
    imgDrop: $('img-drop'), imgInput: $('img-input'), imgList: $('img-list'),
    imgEmpty: $('img-empty'), imgClear: $('img-clear'), imgRun: $('img-run'),
    pageSize: $('page-size'), marginMm: $('margin-mm'),
    resultPanel: $('result-panel'), resultDesc: $('result-desc'), resultSize: $('result-size'),
    resultPages: $('result-pages'), resultDownload: $('result-download'), resultOpen: $('result-open'),
    mixedPanel: $('mixed-panel'), mixRun: $('mix-run'),
    statusPanel: $('status-panel'), statusText: $('status-text')
  };

  if (!window.PDFLib) {
    document.addEventListener('DOMContentLoaded', function () { showStatus('PDF 엔진을 불러오지 못했어요. 페이지를 새로고침해 주세요.', true); });
  }

  function showStatus(html, isError) {
    if (!html) { els.statusPanel.hidden = true; return; }
    els.statusPanel.hidden = false;
    els.statusText.innerHTML = html;
    els.statusText.style.color = isError ? 'var(--bad)' : 'var(--ink-2)';
  }

  function setBusy(btn, busyText) {
    if (!btn._label) btn._label = btn.textContent;
    btn.disabled = busyText ? true : btn.disabled;
    btn.innerHTML = busyText ? '<span class="spinner"></span> ' + busyText : btn._label;
  }

  /* ── 공통: 파일 추가/드롭 ───────────────────────── */
  function wireDrop(zone, input, onFiles) {
    zone.addEventListener('click', function () { input.click(); });
    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function () {
      if (input.files) onFiles(Array.prototype.slice.call(input.files));
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (t) {
      zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add('dragover'); });
    });
    ['dragleave', 'drop'].forEach(function (t) {
      zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove('dragover'); });
    });
    zone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) onFiles(Array.prototype.slice.call(e.dataTransfer.files));
    });
  }

  /* ── PDF 목록 ───────────────────────────────────── */
  wireDrop(els.pdfDrop, els.pdfInput, addPdfs);

  async function addPdfs(files) {
    var added = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      if (!isPdf) { Toolbox.toast('PDF 파일만 넣을 수 있어요: ' + f.name); continue; }
      var item = { id: ++seq, name: f.name, size: f.size, bytes: null, pages: null, error: null };
      try {
        item.bytes = await f.arrayBuffer();
        try {
          var doc = await PDFLib.PDFDocument.load(item.bytes.slice(0), { ignoreEncryption: true });
          item.pages = doc.getPageCount();
          var p0 = doc.getPage(0);
          var sz = p0.getSize();
          item.first = Math.round(sz.width) + '×' + Math.round(sz.height);
        } catch (err) {
          item.error = '암호화되었거나 열 수 없는 PDF';
        }
      } catch (e) {
        item.error = '파일을 읽지 못했습니다';
      }
      PDFS.push(item);
      added++;
    }
    renderPdfs();
    if (added) Toolbox.toast(added + '개 PDF를 추가했어요');
  }

  function renderPdfs() {
    els.pdfList.textContent = '';
    els.pdfEmpty.hidden = PDFS.length > 0;
    els.pdfRun.disabled = PDFS.length === 0;
    els.pdfClear.disabled = PDFS.length === 0;

    PDFS.forEach(function (it, i) {
      var li = document.createElement('li');
      li.className = 'file-item';

      var th = document.createElement('div');
      th.className = 'fi-thumb';
      th.textContent = '📄';
      li.appendChild(th);

      var main = document.createElement('div');
      main.className = 'fi-main';
      var nm = document.createElement('div');
      nm.className = 'fi-name';
      nm.textContent = (i + 1) + '. ' + it.name;
      nm.title = it.name;
      var meta = document.createElement('div');
      meta.className = 'fi-meta';
      var bits = [];
      if (it.pages) bits.push(it.pages + '페이지');
      bits.push(Toolbox.formatBytes(it.size));
      if (it.error) bits.push('⚠ ' + it.error);
      meta.textContent = bits.join(' · ');
      if (it.error) meta.style.color = 'var(--bad)';
      main.appendChild(nm); main.appendChild(meta);
      li.appendChild(main);

      var acts = document.createElement('div');
      acts.className = 'fi-actions';
      acts.appendChild(iconBtn('↑', '위로', i === 0, function () { move(PDFS, i, -1); renderPdfs(); }));
      acts.appendChild(iconBtn('↓', '아래로', i === PDFS.length - 1, function () { move(PDFS, i, 1); renderPdfs(); }));
      var del = iconBtn('✕', '삭제', false, function () { PDFS.splice(i, 1); renderPdfs(); });
      del.classList.add('danger');
      acts.appendChild(del);
      li.appendChild(acts);

      els.pdfList.appendChild(li);
    });
    updateMixed();
  }

  function iconBtn(label, title, disabled, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'icon-btn';
    b.textContent = label;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function move(arr, index, delta) {
    var next = index + delta;
    if (next < 0 || next >= arr.length) return;
    var tmp = arr[index];
    arr[index] = arr[next];
    arr[next] = tmp;
  }

  els.pdfClear.addEventListener('click', function () {
    PDFS = [];
    renderPdfs();
  });

  /* ── 이미지 목록 ────────────────────────────────── */
  wireDrop(els.imgDrop, els.imgInput, addImages);

  async function addImages(files) {
    var added = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (f.type && f.type.indexOf('image/') !== 0) { Toolbox.toast('이미지 파일만 넣을 수 있어요: ' + f.name); continue; }
      var item = { id: ++seq, name: f.name, size: f.size, file: f, bytes: null, type: f.type, w: 0, h: 0, url: null };
      try {
        item.bytes = await f.arrayBuffer();
        item.url = URL.createObjectURL(f);
        var dim = await imageSize(item.url);
        item.w = dim.w; item.h = dim.h;
      } catch (e) {
        Toolbox.toast('사진을 읽지 못했어요: ' + f.name);
        continue;
      }
      IMGS.push(item);
      added++;
    }
    renderImgs();
    if (added) Toolbox.toast(added + '장의 사진을 추가했어요');
  }

  function imageSize(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve({ w: img.naturalWidth, h: img.naturalHeight }); };
      img.onerror = reject;
      img.src = url;
    });
  }

  function renderImgs() {
    els.imgList.textContent = '';
    els.imgEmpty.hidden = IMGS.length > 0;
    els.imgRun.disabled = IMGS.length === 0;
    els.imgClear.disabled = IMGS.length === 0;

    IMGS.forEach(function (it, i) {
      var li = document.createElement('li');
      li.className = 'file-item';

      var th = document.createElement('div');
      th.className = 'fi-thumb';
      var im = document.createElement('img');
      im.src = it.url; im.alt = '';
      th.appendChild(im);
      li.appendChild(th);

      var main = document.createElement('div');
      main.className = 'fi-main';
      var nm = document.createElement('div');
      nm.className = 'fi-name';
      nm.textContent = (i + 1) + '. ' + it.name;
      nm.title = it.name;
      var meta = document.createElement('div');
      meta.className = 'fi-meta';
      meta.textContent = it.w + '×' + it.h + ' · ' + Toolbox.formatBytes(it.size);
      main.appendChild(nm); main.appendChild(meta);
      li.appendChild(main);

      var acts = document.createElement('div');
      acts.className = 'fi-actions';
      acts.appendChild(iconBtn('↑', '위로', i === 0, function () { move(IMGS, i, -1); renderImgs(); }));
      acts.appendChild(iconBtn('↓', '아래로', i === IMGS.length - 1, function () { move(IMGS, i, 1); renderImgs(); }));
      var del = iconBtn('✕', '삭제', false, function () {
        if (it.url) URL.revokeObjectURL(it.url);
        IMGS.splice(i, 1); renderImgs();
      });
      del.classList.add('danger');
      acts.appendChild(del);
      li.appendChild(acts);

      els.imgList.appendChild(li);
    });
    updateMixed();
  }

  els.imgClear.addEventListener('click', function () {
    IMGS.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); });
    IMGS = [];
    renderImgs();
  });

  function updateMixed() {
    els.mixedPanel.hidden = !(PDFS.length > 0 && IMGS.length > 0);
  }

  /* ── PDF 만들기 ─────────────────────────────────── */
  async function appendPdfs(doc, report) {
    for (var i = 0; i < PDFS.length; i++) {
      var it = PDFS[i];
      if (it.error || !it.bytes) { report.failed.push(it.name + ' (' + (it.error || '읽기 실패') + ')'); continue; }
      try {
        var src = await PDFLib.PDFDocument.load(it.bytes.slice(0), { ignoreEncryption: true });
        var pages = await doc.copyPages(src, src.getPageIndices());
        pages.forEach(function (p) { doc.addPage(p); });
        report.pages += pages.length;
        report.used += 1;
      } catch (err) {
        report.failed.push(it.name);
      }
    }
  }

  async function jpegBytesFor(item) {
    if (item.type === 'image/jpeg') return item.bytes;
    // PNG는 그대로, 그 외(WebP/HEIC 등)는 캔버스로 JPEG 변환
    if (item.type === 'image/png') return null;
    return await new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var max = 4000;
        var ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * ratio);
        c.height = Math.round(img.naturalHeight * ratio);
        var cx = c.getContext('2d');
        cx.fillStyle = '#fff';
        cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (blob) {
          if (!blob) { reject(new Error('encode')); return; }
          blob.arrayBuffer().then(resolve, reject);
        }, 'image/jpeg', 0.9);
      };
      img.onerror = reject;
      img.src = item.url;
    });
  }

  async function appendImages(doc, report) {
    var opts = {
      size: els.pageSize.value,
      margin: (parseInt(els.marginMm.value, 10) || 0) * 72 / 25.4
    };
    for (var i = 0; i < IMGS.length; i++) {
      var it = IMGS[i];
      try {
        var img;
        if (it.type === 'image/png') {
          img = await doc.embedPng(it.bytes);
        } else {
          var jpg = await jpegBytesFor(it);
          img = await doc.embedJpg(jpg || it.bytes);
        }

        var pw, ph, margin = opts.margin;
        if (opts.size === 'fit') {
          pw = img.width * 0.75 + margin * 2;
          ph = img.height * 0.75 + margin * 2;
        } else {
          var base = opts.size === 'letter' ? [612, 792] : [595.28, 841.89];
          var landscape = img.width > img.height;
          pw = landscape ? base[1] : base[0];
          ph = landscape ? base[0] : base[1];
        }

        var page = doc.addPage([pw, ph]);
        var boxW = Math.max(1, pw - margin * 2), boxH = Math.max(1, ph - margin * 2);
        var scale = Math.min(boxW / img.width, boxH / img.height);
        var dw = img.width * scale, dh = img.height * scale;
        page.drawImage(img, {
          x: (pw - dw) / 2,
          y: (ph - dh) / 2,
          width: dw,
          height: dh
        });
        report.pages += 1;
        report.used += 1;
      } catch (err) {
        report.failed.push(it.name);
      }
    }
  }

  async function build(kind, btn) {
    if (!window.PDFLib) { showStatus('PDF 엔진을 불러오지 못했어요. 페이지를 새로고침해 주세요.', true); return; }
    if (kind === 'pdf' && !PDFS.length) return;
    if (kind === 'img' && !IMGS.length) return;
    if (kind === 'mix' && !(PDFS.length && IMGS.length)) return;

    var label = kind === 'pdf' ? '합치는 중…' : (kind === 'img' ? 'PDF 만드는 중…' : '묶는 중…');
    setBusy(btn, label);
    showStatus('<span class="spinner"></span> 브라우저 안에서 처리하고 있어요. 파일이 많으면 조금 걸립니다.');
    els.resultPanel.hidden = true;

    await new Promise(function (r) { setTimeout(r, 30); }); // 화면 갱신 양보

    try {
      var doc = await PDFLib.PDFDocument.create();
      var report = { pages: 0, used: 0, failed: [] };

      if (kind === 'pdf' || kind === 'mix') await appendPdfs(doc, report);
      if (kind === 'img' || kind === 'mix') await appendImages(doc, report);

      if (doc.getPageCount() === 0) throw new Error('페이지가 만들어지지 않았습니다');

      var bytes = await doc.save();
      var blob = new Blob([bytes], { type: 'application/pdf' });
      var stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      var names = { pdf: 'merged', img: 'images', mix: 'combined' };
      var filename = names[kind] + '-' + stamp + '.pdf';

      if (lastResult && lastResult.url) URL.revokeObjectURL(lastResult.url);
      var url = URL.createObjectURL(blob);
      lastResult = { blob: blob, url: url, name: filename, pages: doc.getPageCount() };

      els.resultPanel.hidden = false;
      els.resultDesc.textContent = kind === 'pdf'
        ? 'PDF ' + report.used + '개를 합쳤습니다.'
        : (kind === 'img' ? '사진 ' + report.used + '장을 PDF 한 파일로 묶었습니다.' : 'PDF ' + PDFS.length + '개와 사진 ' + IMGS.length + '장을 한 파일로 묶었습니다.');
      els.resultSize.textContent = Toolbox.formatBytes(blob.size);
      els.resultPages.textContent = doc.getPageCount() + '페이지 · ' + filename;
      els.resultDownload.href = url;
      els.resultDownload.download = filename;
      els.resultOpen.href = url;

      var msg = '완료: ' + doc.getPageCount() + '페이지, ' + Toolbox.formatBytes(blob.size);
      if (report.failed.length) {
        msg += ' — 제외된 파일: ' + report.failed.join(', ');
        showStatus(msg, true);
      } else {
        showStatus(msg, false);
      }
      Toolbox.toast('PDF가 완성됐어요');
      els.resultPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      var reason = err && err.message && /encrypt/i.test(err.message)
        ? '암호화된 PDF가 포함되어 있습니다. 암호를 푼 파일로 시도해 주세요.'
        : 'PDF를 만들지 못했어요. 파일 수를 줄이거나 다른 파일로 시도해 주세요.';
      showStatus(reason, true);
      Toolbox.toast('PDF를 만들지 못했어요');
    } finally {
      setBusy(btn, null);
      btn.disabled = btn === els.pdfRun ? PDFS.length === 0 : btn === els.imgRun ? IMGS.length === 0 : false;
    }
  }

  els.pdfRun.addEventListener('click', function () { build('pdf', els.pdfRun); });
  els.imgRun.addEventListener('click', function () { build('img', els.imgRun); });
  els.mixRun.addEventListener('click', function () { build('mix', els.mixRun); });

  renderPdfs();
  renderImgs();
})();
