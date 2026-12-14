/* 도구 1 — 사진 모자이크 + 용량 줄이기 (100% 브라우저) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var MAX_WORK = 5000; // 너무 큰 사진은 메모리 보호를 위해 축소

  var els = {
    dropzone: $('dropzone'), input: $('file-input'), editor: $('editor'),
    canvas: $('preview'), meta: $('photo-meta'), emptyHint: $('empty-hint'),
    modeBtns: Array.prototype.slice.call(document.querySelectorAll('[data-mode]')),
    strength: $('strength'), strengthVal: $('strength-val'), strengthHelp: $('strength-help'),
    regionList: $('region-list'), regionCount: $('region-count'),
    undo: $('btn-undo'), clear: $('btn-clear'), change: $('btn-change'),
    outSize: $('out-size'), format: $('format'), quality: $('quality'), qualityVal: $('quality-val'),
    result: $('result'), outSizeText: $('out-size-text'), origSizeText: $('orig-size-text'),
    newSizeText: $('new-size-text'), savingText: $('saving-text'), dimsText: $('dims-text'),
    resultNote: $('result-note'), download: $('btn-download')
  };

  var ctx = els.canvas.getContext('2d');
  var state = {
    name: 'photo',
    base: null,          // 원본을 그대로 담은 캔버스(작업 크기)
    regions: [],
    mode: 'pixelate',
    strength: 16,
    format: 'image/jpeg',
    quality: 0.82,
    outSize: '1920',
    origBytes: 0,
    blob: null,
    dragging: null,
    encodeTimer: null,
    loading: false
  };

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function kbText(bytes) { return Toolbox.formatBytes(bytes); }

  /* ── 파일 열기 ───────────────────────────────────── */
  function pickFile() { els.input.click(); }

  els.dropzone.addEventListener('click', pickFile);
  els.dropzone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFile(); }
  });
  els.change.addEventListener('click', pickFile);
  els.input.addEventListener('change', function () {
    if (els.input.files && els.input.files[0]) loadFile(els.input.files[0]);
    els.input.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      e.preventDefault();
      els.dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      e.preventDefault();
      if (type === 'dragleave' && e.target !== document.documentElement) return;
      els.dropzone.classList.remove('dragover');
    });
  });
  document.addEventListener('drop', function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
      loadFile(e.dataTransfer.files[0]);
    }
  });

  async function decodeImage(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
      catch (e) { /* 아래 방식으로 재시도 */ }
    }
    return await new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  async function loadFile(file) {
    if (!file || (file.type && file.type.indexOf('image/') !== 0)) {
      Toolbox.toast('이미지 파일(JPG·PNG·WebP)만 열 수 있어요');
      return;
    }
    if (state.loading) return;
    state.loading = true;
    try {
      var src = await decodeImage(file);
      var sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
      if (!sw || !sh) throw new Error('empty');

      var scale = Math.min(1, MAX_WORK / Math.max(sw, sh));
      var w = Math.max(1, Math.round(sw * scale));
      var h = Math.max(1, Math.round(sh * scale));

      if (state.base) { state.base.width = 0; state.base.height = 0; }
      var base = document.createElement('canvas');
      base.width = w; base.height = h;
      var bctx = base.getContext('2d');
      bctx.imageSmoothingQuality = 'high';
      bctx.drawImage(src, 0, 0, w, h);
      if (src.close) { try { src.close(); } catch (e) {} }

      state.base = base;
      state.regions = [];
      state.origBytes = file.size || 0;
      state.name = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';

      els.canvas.width = w;
      els.canvas.height = h;
      els.canvas.style.aspectRatio = w + ' / ' + h;

      els.dropzone.hidden = true;
      els.emptyHint.hidden = true;
      els.editor.hidden = false;

      els.meta.textContent = w.toLocaleString('ko-KR') + ' × ' + h.toLocaleString('ko-KR') +
        (state.origBytes ? ' · 원본 ' + kbText(state.origBytes) : '') +
        (scale < 1 ? ' · 편집용으로 축소 표시' : '');

      render();
      updateRegionUI();
      els.result.hidden = false;
      scheduleEncode();
      Toolbox.toast('사진을 열었어요. 가릴 곳을 드래그하세요');
    } catch (err) {
      Toolbox.toast('이 사진을 열 수 없어요. 다른 파일로 시도해 주세요');
    } finally {
      state.loading = false;
    }
  }

  /* ── 그리기 ──────────────────────────────────────── */
  function paintRegion(target, src, region) {
    var x = Math.round(region.x), y = Math.round(region.y);
    var w = Math.round(region.w), h = Math.round(region.h);
    if (w < 2 || h < 2) return;

    if (region.mode === 'pixelate') {
      var block = Math.max(3, region.strength);
      var tw = Math.max(1, Math.round(w / block));
      var th = Math.max(1, Math.round(h / block));
      var tmp = document.createElement('canvas');
      tmp.width = tw; tmp.height = th;
      var tctx = tmp.getContext('2d');
      tctx.imageSmoothingEnabled = true;
      tctx.drawImage(src, x, y, w, h, 0, 0, tw, th);

      target.save();
      target.beginPath();
      target.rect(x, y, w, h);
      target.clip();
      target.imageSmoothingEnabled = false;
      target.drawImage(tmp, 0, 0, tw, th, x, y, w, h);
      target.restore();
      target.imageSmoothingEnabled = true;
    } else {
      var pad = Math.ceil(region.strength * 2) + 2;
      var sx = Math.max(0, x - pad), sy = Math.max(0, y - pad);
      var ex = Math.min(src.width, x + w + pad), ey = Math.min(src.height, y + h + pad);
      var sw2 = ex - sx, sh2 = ey - sy;
      var t1 = document.createElement('canvas');
      t1.width = sw2; t1.height = sh2;
      t1.getContext('2d').drawImage(src, sx, sy, sw2, sh2, 0, 0, sw2, sh2);

      var t2 = document.createElement('canvas');
      t2.width = sw2; t2.height = sh2;
      var t2ctx = t2.getContext('2d');
      t2ctx.filter = 'blur(' + region.strength + 'px)';
      t2ctx.drawImage(t1, 0, 0);

      target.save();
      target.beginPath();
      target.rect(x, y, w, h);
      target.clip();
      target.drawImage(t2, sx, sy);
      target.restore();
    }
  }

  function render() {
    if (!state.base) return;
    ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
    ctx.drawImage(state.base, 0, 0);
    for (var i = 0; i < state.regions.length; i++) {
      paintRegion(ctx, state.base, state.regions[i]);
    }
    if (state.dragging) drawRubberBand(state.dragging);
  }

  function drawRubberBand(r) {
    var x = r.x, y = r.y, w = r.w, h = r.h;
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = Math.max(2, els.canvas.width / 500);
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = 'rgba(15,23,42,.85)';
    ctx.lineWidth = Math.max(1, els.canvas.width / 900);
    ctx.strokeRect(x + 2, y + 2, Math.max(1, w - 4), Math.max(1, h - 4));
    ctx.restore();
  }

  /* ── 영역 그리기 (마우스·터치) ───────────────────── */
  function pointToImage(e) {
    var r = els.canvas.getBoundingClientRect();
    var sx = els.canvas.width / r.width;
    var sy = els.canvas.height / r.height;
    return {
      x: clamp((e.clientX - r.left) * sx, 0, els.canvas.width),
      y: clamp((e.clientY - r.top) * sy, 0, els.canvas.height)
    };
  }

  var raf = 0;
  function scheduleRender() {
    if (raf) return;
    raf = requestAnimationFrame(function () { raf = 0; render(); });
  }

  els.canvas.addEventListener('pointerdown', function (e) {
    if (!state.base) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    var p = pointToImage(e);
    state.dragging = { x0: p.x, y0: p.y, x: p.x, y: p.y, w: 0, h: 0 };
    try { els.canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  els.canvas.addEventListener('pointermove', function (e) {
    if (!state.dragging) return;
    e.preventDefault();
    var p = pointToImage(e);
    var d = state.dragging;
    d.x = Math.min(d.x0, p.x);
    d.y = Math.min(d.y0, p.y);
    d.w = Math.abs(p.x - d.x0);
    d.h = Math.abs(p.y - d.y0);
    scheduleRender();
  });

  function endDrag(e) {
    if (!state.dragging) return;
    var d = state.dragging;
    state.dragging = null;

    var minSide = Math.max(6, Math.round(Math.min(els.canvas.width, els.canvas.height) * 0.012));
    if (d.w >= minSide && d.h >= minSide) {
      state.regions.push({
        x: d.x, y: d.y, w: d.w, h: d.h,
        mode: state.mode, strength: state.strength
      });
      updateRegionUI();
      scheduleEncode();
      if (navigator.vibrate) { try { navigator.vibrate(12); } catch (err) {} }
    } else {
      Toolbox.toast('조금 더 크게 드래그해 주세요');
    }
    render();
    if (e && e.pointerId != null) { try { els.canvas.releasePointerCapture(e.pointerId); } catch (err) {} }
  }

  els.canvas.addEventListener('pointerup', endDrag);
  els.canvas.addEventListener('pointercancel', endDrag);
  els.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ── 설정 UI ────────────────────────────────────── */
  els.modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.mode = btn.getAttribute('data-mode');
      els.modeBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      updateStrengthHelp();
      var last = state.regions[state.regions.length - 1];
      if (last) { last.mode = state.mode; render(); scheduleEncode(); updateRegionUI(); }
    });
  });

  function updateStrengthHelp() {
    els.strengthHelp.textContent = state.mode === 'pixelate'
      ? '픽셀 한 칸이 ' + state.strength + 'px — 숫자가 클수록 더 강하게 가려집니다.'
      : '흐림 반경 ' + state.strength + 'px — 숫자가 클수록 더 뿌옇게 가려집니다.';
  }

  els.strength.addEventListener('input', function () {
    state.strength = parseInt(els.strength.value, 10);
    els.strengthVal.textContent = state.strength;
    updateStrengthHelp();
    var last = state.regions[state.regions.length - 1];
    if (last) { last.strength = state.strength; render(); scheduleEncode(); updateRegionUI(); }
  });

  els.quality.addEventListener('input', function () {
    state.quality = parseInt(els.quality.value, 10) / 100;
    els.qualityVal.textContent = els.quality.value;
    scheduleEncode();
  });
  els.outSize.addEventListener('change', function () { state.outSize = els.outSize.value; scheduleEncode(); });
  els.format.addEventListener('change', function () {
    state.format = els.format.value;
    var png = state.format === 'image/png';
    els.quality.disabled = png;
    els.quality.style.opacity = png ? .4 : 1;
    scheduleEncode();
  });

  els.undo.addEventListener('click', function () {
    if (!state.regions.length) return;
    state.regions.pop();
    updateRegionUI(); render(); scheduleEncode();
  });
  els.clear.addEventListener('click', function () {
    if (!state.regions.length) return;
    state.regions = [];
    updateRegionUI(); render(); scheduleEncode();
  });

  function updateRegionUI() {
    els.regionCount.textContent = state.regions.length + '곳';
    els.undo.disabled = state.regions.length === 0;
    els.clear.disabled = state.regions.length === 0;
    els.regionList.textContent = '';
    state.regions.forEach(function (r, i) {
      var li = document.createElement('li');
      var label = '가림 ' + (i + 1) + ' · ' + (r.mode === 'pixelate' ? '픽셀' : '블러') + ' ' + r.strength;
      li.appendChild(document.createTextNode(label));
      var x = document.createElement('button');
      x.type = 'button';
      x.textContent = '✕';
      x.setAttribute('aria-label', label + ' 삭제');
      x.addEventListener('click', function () {
        state.regions.splice(i, 1);
        updateRegionUI(); render(); scheduleEncode();
      });
      li.appendChild(x);
      els.regionList.appendChild(li);
    });
    if (!state.regions.length) {
      var empty = document.createElement('li');
      empty.style.cssText = 'background:transparent;color:var(--muted);font-weight:600;padding-left:0;';
      empty.textContent = '아직 가린 곳이 없습니다';
      els.regionList.appendChild(empty);
    }
  }

  /* ── 저장/압축 ──────────────────────────────────── */
  function targetDims() {
    var w = els.canvas.width, h = els.canvas.height;
    if (state.outSize === 'original') return { w: w, h: h };
    var max = parseInt(state.outSize, 10);
    var ratio = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * ratio)), h: Math.max(1, Math.round(h * ratio)) };
  }

  function scheduleEncode() {
    clearTimeout(state.encodeTimer);
    state.encodeTimer = setTimeout(encode, 200);
  }

  var encodeToken = 0;
  function encode() {
    if (!state.base) return;
    var token = ++encodeToken;
    var d = targetDims();
    var out = document.createElement('canvas');
    out.width = d.w; out.height = d.h;
    var octx = out.getContext('2d');
    if (state.format === 'image/jpeg') {
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, d.w, d.h);
    }
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(els.canvas, 0, 0, d.w, d.h);

    var type = state.format;
    out.toBlob(function (blob) {
      if (token !== encodeToken) return;
      if (!blob) { els.resultNote.innerHTML = '<span class="note bad">저장 파일을 만들지 못했어요. 다른 형식을 선택해 보세요.</span>'; return; }
      state.blob = blob;
      var isPng = blob.type === 'image/png';
      var size = blob.size;
      els.result.hidden = false;
      els.outSizeText.textContent = kbText(size);
      els.origSizeText.textContent = state.origBytes ? kbText(state.origBytes) : '-';
      els.newSizeText.textContent = kbText(size);
      els.dimsText.textContent = d.w.toLocaleString('ko-KR') + ' × ' + d.h.toLocaleString('ko-KR');
      els.download.disabled = false;

      if (state.origBytes) {
        var diff = state.origBytes - size;
        var pct = Math.round((diff / state.origBytes) * 1000) / 10;
        if (diff > 0) {
          els.savingText.textContent = pct + '% 감소';
          els.savingText.className = 'ok';
          els.savingText.style.color = 'var(--ok)';
          els.resultNote.innerHTML = '<div class="note ok" style="margin:0;">원본보다 <strong>' + pct + '%</strong> 가벼워졌습니다.</div>';
        } else if (diff === 0) {
          els.savingText.textContent = '변화 없음';
          els.savingText.style.color = 'var(--muted)';
          els.resultNote.innerHTML = '';
        } else {
          els.savingText.textContent = Math.abs(pct) + '% 증가';
          els.savingText.style.color = 'var(--bad)';
          els.resultNote.innerHTML = '<div class="note" style="margin:0;">원본보다 커졌습니다. 품질을 낮추거나 크기를 줄여 보세요.</div>';
        }
      } else {
        els.savingText.textContent = '-';
      }
      if (!isPng && blob.type !== state.format) {
        els.resultNote.innerHTML += '<div class="note" style="margin:8px 0 0;">이 브라우저는 ' +
          (state.format === 'image/webp' ? 'WebP' : 'JPEG') + ' 저장을 지원하지 않아 PNG로 저장됩니다.</div>';
      }
    }, type, state.quality);
  }

  els.download.addEventListener('click', function () {
    if (!state.blob) return;
    var ext = state.blob.type === 'image/png' ? 'png' : (state.blob.type === 'image/webp' ? 'webp' : 'jpg');
    Toolbox.downloadBlob(state.blob, state.name + '-mosaic.' + ext);
    Toolbox.toast('다운로드를 시작했어요');
  });

  updateRegionUI();
})();
