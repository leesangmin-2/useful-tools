/* 도구 3 — 셀러 마진 · 판매가 역산 계산기 (100% 브라우저, 저장 없음) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var won = Toolbox.won;

  var MARKETS = {
    coupang: { name: '쿠팡', rate: 10.8 },
    smartstore: { name: '스마트스토어', rate: 2 }
  };
  var currentMarket = 'coupang';

  var els = {
    feeRate: $('fee-rate'), cost: $('cost'), price: $('price'), ship: $('ship'),
    ad: $('ad'), qty: $('qty'), vatIncluded: $('vat-included'), feeVat: $('fee-vat'),
    target: $('target'), targetLabel: $('target-label'),
    profit: $('profit'), margin: $('margin'), pay: $('pay'), supply: $('supply'),
    vat: $('vat'), fee: $('fee'), shipad: $('shipad'), costOut: $('cost-out'),
    bepRoas: $('bep-roas'), curRoas: $('cur-roas'), monthly: $('monthly'), verdict: $('verdict'),
    targetPrice: $('target-price'), targetDetail: $('target-detail'),
    breakEvenPrice: $('break-even-price'), priceGap: $('price-gap'),
    compareBody: $('compare-body'), feeHelp: $('fee-help'),
    marketBtns: Array.prototype.slice.call(document.querySelectorAll('[data-market]')),
    reset: $('btn-reset')
  };

  function readInputs() {
    return {
      price: Toolbox.num(els.price, 0),
      cost: Toolbox.num(els.cost, 0),
      ship: Toolbox.num(els.ship, 0),
      ad: Toolbox.num(els.ad, 0),
      qty: Toolbox.num(els.qty, 0),
      feeRate: Toolbox.num(els.feeRate, 0),
      target: Toolbox.num(els.target, 0),
      vatIncluded: els.vatIncluded.checked,
      feeVat: els.feeVat.checked
    };
  }

  /* 판매가(price)를 기준으로 손익 계산 */
  function compute(o, feeRate) {
    var inputToPay = o.vatIncluded ? 1 : 1.1; // 입력 판매가 → 고객 결제액 (부가세 별도면 1.1배)
    var pay = o.price * inputToPay;            // 고객 결제액 (항상 부가세 포함)
    var supply = pay / 1.1;                    // 공급가액 (부가세 제외)
    var vat = pay - supply;
    var rateEff = (feeRate / 100) * (o.feeVat ? 1.1 : 1);
    var fee = pay * rateEff;
    var profit = supply - fee - o.ship - o.ad - o.cost;
    var contribution = supply - fee - o.ship - o.cost;   // 광고 전 이익
    return {
      k: inputToPay, pay: pay, supply: supply, vat: vat, rateEff: rateEff, fee: fee,
      profit: profit, contribution: contribution,
      margin: supply > 0 ? (profit / supply) * 100 : 0,
      bepRoas: contribution > 0 ? (pay / contribution) * 100 : null,
      roas: o.ad > 0 ? (pay / o.ad) * 100 : null
    };
  }

  /* 목표 마진을 남기는 판매가 역산 (공급가액 기준 마진) */
  function priceForMargin(o, feeRate, targetPct) {
    var rateEff = (feeRate / 100) * (o.feeVat ? 1.1 : 1);
    // 공급가액 G: G − (1.1G × 수수료율) − 배송 − 광고 − 매입 = 목표마진 × G
    var denom = 1 - 1.1 * rateEff - targetPct / 100;
    if (denom <= 0.0001) return null;
    var supply = (o.cost + o.ship + o.ad) / denom;
    var price = supply * (o.vatIncluded ? 1.1 : 1);
    var rounded = Math.max(0, Math.ceil(price / 100) * 100);
    return { supply: supply, price: price, rounded: rounded };
  }

  function breakEvenPrice(o, feeRate) {
    return priceForMargin(o, feeRate, 0);
  }

  function pct(v, digits) {
    if (v === null || !isFinite(v)) return '-';
    return v.toFixed(digits === undefined ? 1 : digits) + '%';
  }

  function render() {
    var o = readInputs();
    var r = compute(o, o.feeRate);
    els.targetLabel.textContent = o.target + '%';

    /* 순이익 */
    var negative = r.profit < 0;
    els.profit.textContent = (negative ? '−' : '') + won(Math.abs(r.profit)) + '원';
    els.profit.className = 'big' + (negative ? ' down' : ' up');

    els.margin.textContent = pct(r.margin);
    els.margin.style.color = r.margin < 0 ? 'var(--bad)' : (r.margin < 10 ? 'var(--warn)' : 'var(--ok)');
    els.pay.textContent = won(r.pay) + '원';
    els.supply.textContent = won(r.supply) + '원';
    els.vat.textContent = won(r.vat) + '원';
    els.fee.textContent = won(r.fee) + '원 (' + (Math.round(r.rateEff * 1000) / 10) + '%)';
    els.shipad.textContent = won(o.ship + o.ad) + '원';
    els.costOut.textContent = won(o.cost) + '원';

    /* ROAS */
    if (r.bepRoas === null) {
      els.bepRoas.textContent = '광고 전 이익 0 이하';
      els.bepRoas.style.color = 'var(--bad)';
    } else {
      els.bepRoas.textContent = Math.round(r.bepRoas) + '% (' + (r.bepRoas / 100).toFixed(2) + '배)';
      els.bepRoas.style.color = 'var(--ink)';
    }
    els.curRoas.textContent = r.roas === null ? '광고비 0원' : Math.round(r.roas) + '% (' + (r.roas / 100).toFixed(2) + '배)';

    /* 월 순이익 */
    els.monthly.textContent = won(r.profit * o.qty) + '원 (월 ' + won(o.qty) + '개)';
    els.monthly.style.color = r.profit < 0 ? 'var(--bad)' : 'var(--ok)';

    /* 판정 */
    var verdict;
    if (o.price <= 0) {
      verdict = '<div class="note bad" style="margin:0;">판매가를 입력해 주세요.</div>';
    } else if (r.profit < 0) {
      var be = breakEvenPrice(o, o.feeRate);
      verdict = '<div class="note bad" style="margin:0;"><span aria-hidden="true">🚨</span><div>이 가격은 <strong>팔수록 손해</strong>입니다. 본전 판매가는 <strong>' +
        (be ? won(be.rounded) + '원' : '계산 불가') + '</strong>입니다.</div></div>';
    } else if (r.margin < 10) {
      verdict = '<div class="note" style="margin:0;"><span aria-hidden="true">⚠️</span><div>마진율 <strong>' + pct(r.margin) +
        '</strong> — 반품·쿠폰 한 번에 손해로 돌아설 수 있는 구간입니다.</div></div>';
    } else if (r.margin < 20) {
      verdict = '<div class="note calm" style="margin:0;"><span aria-hidden="true">🙂</span><div>마진율 <strong>' + pct(r.margin) +
        '</strong> — 안정권으로 가려면 광고비를 줄이거나 판매가를 조금 올려 보세요.</div></div>';
    } else {
      verdict = '<div class="note ok" style="margin:0;"><span aria-hidden="true">✅</span><div>마진율 <strong>' + pct(r.margin) +
        '</strong> — 광고·반품을 견딜 수 있는 건강한 마진입니다.</div></div>';
    }
    els.verdict.innerHTML = verdict;

    /* 적정 판매가 */
    var tp = priceForMargin(o, o.feeRate, o.target);
    if (!tp) {
      els.targetPrice.textContent = '달성 불가';
      els.targetPrice.style.color = 'var(--bad)';
      els.targetDetail.textContent = '수수료율과 목표 마진율의 합이 100%를 넘어 어떤 가격에서도 목표를 채울 수 없습니다.';
      els.priceGap.textContent = '-';
    } else {
      var at = compute(Object.assign({}, o, { price: tp.rounded }), o.feeRate);
      els.targetPrice.textContent = won(tp.rounded) + '원';
      els.targetPrice.style.color = 'var(--brand-dark)';
      els.targetDetail.textContent = '이 가격이면 마진 ' + pct(at.margin) + ' · 순이익 ' + won(at.profit) + '원';

      var gap = tp.rounded - o.price;
      if (o.price <= 0) {
        els.priceGap.textContent = '-';
      } else if (gap > 0) {
        els.priceGap.textContent = '+' + won(gap) + '원 올려야 함';
        els.priceGap.style.color = 'var(--warn)';
      } else if (gap < 0) {
        els.priceGap.textContent = won(Math.abs(gap)) + '원 내려도 됨';
        els.priceGap.style.color = 'var(--ok)';
      } else {
        els.priceGap.textContent = '현재 가격과 같음';
        els.priceGap.style.color = 'var(--ok)';
      }
    }

    var be2 = breakEvenPrice(o, o.feeRate);
    els.breakEvenPrice.textContent = be2 ? won(be2.rounded) + '원' : '계산 불가';
    els.breakEvenPrice.style.color = r.profit < 0 ? 'var(--bad)' : 'var(--ink)';

    renderCompare(o);
  }

  function renderCompare(o) {
    var rows = [
      { label: '쿠팡', rate: MARKETS.coupang.rate },
      { label: '스마트스토어', rate: MARKETS.smartstore.rate },
      { label: '직접 입력', rate: o.feeRate }
    ];
    els.compareBody.textContent = '';
    rows.forEach(function (row) {
      var r = compute(o, row.rate);
      var tp = priceForMargin(o, row.rate, o.target);
      var tr = document.createElement('tr');
      if (row.label === '직접 입력') tr.className = 'total';

      var name = document.createElement('td');
      name.textContent = row.label;
      tr.appendChild(name);

      var rateCell = document.createElement('td');
      rateCell.className = 'num';
      rateCell.textContent = (Math.round(r.rateEff * 1000) / 10) + '%';
      tr.appendChild(rateCell);

      var profitCell = document.createElement('td');
      profitCell.className = 'num ' + (r.profit < 0 ? 'neg' : 'pos');
      profitCell.textContent = (r.profit < 0 ? '−' : '') + won(Math.abs(r.profit));
      tr.appendChild(profitCell);

      var marginCell = document.createElement('td');
      marginCell.className = 'num ' + (r.margin < 0 ? 'neg' : '');
      marginCell.textContent = pct(r.margin);
      tr.appendChild(marginCell);

      var bep = document.createElement('td');
      bep.className = 'num';
      bep.textContent = r.bepRoas === null ? '손해' : Math.round(r.bepRoas) + '%';
      if (r.bepRoas === null) bep.className += ' neg';
      tr.appendChild(bep);

      var priceCell = document.createElement('td');
      priceCell.className = 'num';
      priceCell.textContent = tp ? won(tp.rounded) + '원' : '불가';
      tr.appendChild(priceCell);

      els.compareBody.appendChild(tr);
    });
  }

  /* ── 이벤트 ─────────────────────────────────────── */
  ['fee-rate', 'cost', 'price', 'ship', 'ad', 'qty', 'target'].forEach(function (id) {
    var el = $(id);
    el.addEventListener('input', function () {
      if (id === 'fee-rate') setMarket('custom', false);
      render();
    });
    el.addEventListener('blur', function () {
      var v = Toolbox.num(el, 0);
      if (v < 0) el.value = 0;
      render();
    });
  });
  els.vatIncluded.addEventListener('change', render);
  els.feeVat.addEventListener('change', render);

  try {
    var stored = localStorage.getItem('toolbox-market');
    if (stored && MARKETS[stored]) setMarket(stored, true);
  } catch (e) { /* 저장 차단 환경 무시 */ }

  function setMarket(key, applyRate) {
    currentMarket = key;
    els.marketBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-market') === key ? 'true' : 'false');
    });
    if (key === 'coupang' || key === 'smartstore') {
      if (applyRate !== false) els.feeRate.value = MARKETS[key].rate;
      els.feeHelp.textContent = key === 'coupang'
        ? '쿠팡 카테고리별 4~10.9% — 실제 요율로 고쳐 쓰세요.'
        : '스마트스토어 네이버쇼핑 유입 기준 2% — 최근 인상된 요율은 직접 입력하세요.';
    } else {
      els.feeHelp.textContent = '정산서에 찍힌 실제 수수료율을 넣으세요.';
    }
    try { localStorage.setItem('toolbox-market', key); } catch (e) {}
    render();
  }

  els.marketBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { setMarket(btn.getAttribute('data-market'), true); });
  });

  els.reset.addEventListener('click', function () {
    els.cost.value = 8000;
    els.price.value = 19900;
    els.ship.value = 2500;
    els.ad.value = 1500;
    els.qty.value = 100;
    els.target.value = 20;
    els.vatIncluded.checked = true;
    els.feeVat.checked = true;
    setMarket('coupang', true);
    Toolbox.toast('기본값으로 되돌렸어요');
  });

  render();
})();
