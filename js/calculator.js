'use strict';

/* ══════════════════════════════════════════════════
   Collab180 × PRMI — Home Purchase Calculator
   ══════════════════════════════════════════════════ */

// Chart.js instances
const CHARTS = {};

// ── Boot ────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  wireInputs();
  wireTabs();
  initCharts();
  calculate();
});

// ── Input wiring ─────────────────────────────────────────────────────────────

function wireInputs() {
  // Slider ↔ number pairs
  [
    ['appreciationSlider',  'appreciation'],
    ['taxRateSlider',       'taxRate'],
    ['insuranceRateSlider', 'insuranceRate'],
    ['investReturnSlider',  'investReturn'],
    ['downPaymentSlider',   'downPayment'],
    ['tradRateSlider',      'tradRate'],
    ['pmiRateSlider',       'pmiRate'],
    ['closingCostsSlider',  'closingCosts'],
    ['zdRateSlider',        'zdRate'],
    ['zdPmiRateSlider',     'zdPmiRate'],
  ].forEach(([sliderId, numId]) => {
    const sl = document.getElementById(sliderId);
    const nm = document.getElementById(numId);
    if (!sl || !nm) return;
    sl.addEventListener('input', () => { nm.value = sl.value; calculate(); });
    nm.addEventListener('input', () => { sl.value = nm.value; calculate(); });
  });

  // Plain inputs
  ['homePrice', 'loanTerm', 'monthlySavings'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', calculate);
  });

  // Zero-Down PMI toggle
  const zdPmiToggle = document.getElementById('zdPmiEnabled');
  if (zdPmiToggle) {
    zdPmiToggle.addEventListener('change', function () {
      const grp = document.getElementById('zdPmiRateGroup');
      const lbl = document.getElementById('zdPmiLabel');
      if (grp) grp.style.display = this.checked ? 'flex' : 'none';
      if (lbl) lbl.textContent = this.checked ? 'Included' : 'Waived by Program';
      calculate();
    });
  }
}

function wireTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.chart-pane').forEach(p => p.classList.add('hidden'));
      btn.classList.add('active');
      const pane = document.getElementById('tab-' + btn.dataset.tab);
      if (pane) pane.classList.remove('hidden');
    });
  });
}

// ── Read all form values ─────────────────────────────────────────────────────

function vals() {
  const n  = id => parseFloat(document.getElementById(id)?.value)  || 0;
  const ni = id => parseInt(document.getElementById(id)?.value, 10) || 30;
  const nb = id => document.getElementById(id)?.value               || '';
  const cb = id => document.getElementById(id)?.checked ?? false;

  return {
    homePrice:     n('homePrice')     || 350000,
    loanTerm:      ni('loanTerm'),
    appreciation:  n('appreciation')  || 3.5,
    taxRate:       n('taxRate')       || 1.2,
    insuranceRate: n('insuranceRate') || 0.5,
    monthlySavings: n('monthlySavings') || 1000,
    investReturn:  n('investReturn')  || 7,
    downPayment:   n('downPayment')   || 20,
    tradRate:      n('tradRate')      || 7.0,
    pmiRate:       n('pmiRate')       || 0.75,
    closingCosts:  n('closingCosts')  || 3.0,
    zdRate:        n('zdRate')        || 7.25,
    zdPmiEnabled:  cb('zdPmiEnabled'),
    zdPmiRate:     n('zdPmiRate')     || 0.75,
  };
}

// ── Core mortgage math ───────────────────────────────────────────────────────

function monthlyPI(principal, annualRatePct, termMonths) {
  if (principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / termMonths;
  const factor = Math.pow(1 + r, termMonths);
  return principal * (r * factor) / (factor - 1);
}

function buildSchedule({ principal, annualRate, termMonths, homePrice, taxRate, insuranceRate, pmiRate, hasPmi, appreciation }) {
  const mPI  = monthlyPI(principal, annualRate, termMonths);
  const mTax = (homePrice * taxRate) / 100 / 12;
  const mIns = (homePrice * insuranceRate) / 100 / 12;
  const mr   = annualRate / 100 / 12;

  let balance      = principal;
  let cumCost      = 0;
  let cumInterest  = 0;
  let cumPmi       = 0;

  const yearly = [];

  for (let mo = 1; mo <= termMonths; mo++) {
    const interest  = balance * mr;
    const princPaid = Math.min(mPI - interest, balance);
    balance         = Math.max(0, balance - princPaid);

    const hv        = homePrice * Math.pow(1 + appreciation / 100, mo / 12);
    const equity    = hv - balance;
    const equityPct = hv > 0 ? (equity / hv) * 100 : 0;

    const pmiOn  = hasPmi && equityPct < 20;
    // PMI is charged as % of ORIGINAL loan per year
    const mPmi   = pmiOn ? (principal * pmiRate) / 100 / 12 : 0;

    const total  = mPI + mTax + mIns + mPmi;
    cumCost     += total;
    cumInterest += interest;
    cumPmi      += mPmi;

    if (mo % 12 === 0) {
      yearly.push({
        year: mo / 12,
        balance,
        homeValue: hv,
        equity,
        equityPct,
        mPI, mTax, mIns, mPmi, total,
        cumCost, cumInterest, cumPmi,
      });
    }
  }

  return { yearly, mPI, mTax, mIns };
}

// ── Main calculation ─────────────────────────────────────────────────────────

function calculate() {
  const v           = vals();
  const termMonths  = v.loanTerm * 12;

  // Traditional
  const tradDownAmt    = v.homePrice * v.downPayment / 100;
  const tradClosingAmt = v.homePrice * v.closingCosts / 100;
  const tradLoan       = v.homePrice - tradDownAmt;
  const tradUpfront    = tradDownAmt + tradClosingAmt;
  const tradHasPmi     = v.downPayment < 20;

  const tradS = buildSchedule({
    principal: tradLoan, annualRate: v.tradRate, termMonths,
    homePrice: v.homePrice, taxRate: v.taxRate, insuranceRate: v.insuranceRate,
    pmiRate: v.pmiRate, hasPmi: tradHasPmi, appreciation: v.appreciation,
  });

  // Zero-Down
  const zdS = buildSchedule({
    principal: v.homePrice, annualRate: v.zdRate, termMonths,
    homePrice: v.homePrice, taxRate: v.taxRate, insuranceRate: v.insuranceRate,
    pmiRate: v.zdPmiRate, hasPmi: v.zdPmiEnabled, appreciation: v.appreciation,
  });

  renderSummary(v, tradS, zdS, tradUpfront, tradLoan, tradDownAmt, tradClosingAmt, tradHasPmi);
  renderMetrics(v, tradS, zdS, tradUpfront);
  renderCharts(v, tradS, zdS, tradUpfront);
  renderTable(tradS, zdS, tradUpfront);
}

// ── Formatting ───────────────────────────────────────────────────────────────

const fmt   = n => '$' + Math.round(Math.abs(n)).toLocaleString();
const fmtS  = (n, forcePlus) => (forcePlus && n >= 0 ? '+' : (n < 0 ? '-' : '')) + '$' + Math.round(Math.abs(n)).toLocaleString();
const set   = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

// ── Render: Summary panels ───────────────────────────────────────────────────

function renderSummary(v, tradS, zdS, tradUpfront, tradLoan, tradDownAmt, tradClosingAmt, tradHasPmi) {
  const t0 = tradS.yearly[0];
  const z0 = zdS.yearly[0];

  // Traditional
  set('downPaymentAmt',   `= ${fmt(tradDownAmt)}`);
  set('closingCostsAmt',  `= ${fmt(tradClosingAmt)}`);
  set('tradUpfront',      fmt(tradUpfront));
  set('tradLoan',         fmt(tradLoan));
  set('tradMonthlyPI',    fmt(tradS.mPI));
  set('tradMonthlyTI',    fmt(tradS.mTax + tradS.mIns));
  set('tradMonthlyPMI',   tradHasPmi ? fmt(t0?.mPmi || 0) : '$0 — Not required');
  set('tradMonthly',      fmt(t0?.total || 0));

  // PMI note
  const pmiNote = document.getElementById('tradPmiNote');
  if (pmiNote) {
    if (tradHasPmi) {
      const initPmi = (tradLoan * v.pmiRate / 100 / 12);
      pmiNote.textContent = `≈ ${fmt(initPmi)}/mo until 20% equity reached`;
      pmiNote.className = 'calc-note warn';
    } else {
      pmiNote.textContent = '20% down — No PMI required';
      pmiNote.className = 'calc-note ok';
    }
  }

  // Zero-Down
  set('zdLoan',       fmt(v.homePrice));
  set('zdMonthlyPI',  fmt(zdS.mPI));
  set('zdMonthlyTI',  fmt(zdS.mTax + zdS.mIns));
  set('zdMonthlyPMI', v.zdPmiEnabled ? fmt(z0?.mPmi || 0) : '$0 — Waived by Program');
  set('zdMonthly',    fmt(z0?.total || 0));
}

// ── Render: Metrics cards ────────────────────────────────────────────────────

function renderMetrics(v, tradS, zdS, tradUpfront) {
  const t0 = tradS.yearly[0];
  const z0 = zdS.yearly[0];
  const termYrs = v.loanTerm;

  // Immediate savings
  set('immediateSavings', fmt(tradUpfront));

  // Time to save for down payment
  const yrs = v.monthlySavings > 0 ? (tradUpfront / v.monthlySavings / 12) : Infinity;
  set('timeSaved', isFinite(yrs) ? yrs.toFixed(1) + ' yrs' : '∞');

  // Monthly cost difference (Zero-Down minus Traditional)
  const diff     = (z0?.total || 0) - (t0?.total || 0);
  const diffEl   = document.getElementById('extraMonthly');
  if (diffEl) {
    diffEl.textContent = fmtS(diff, true) + '/mo';
    diffEl.style.color = diff > 0 ? '#dc2626' : '#16a34a';
  }

  // ZD equity at year 5
  const zd5  = zdS.yearly[4];
  set('equityAt5', fmt(zd5?.equity || 0));

  // Break-even: year when ZD cumulative cost exceeds traditional cumulative
  let breakEven = null;
  for (let i = 0; i < Math.min(tradS.yearly.length, zdS.yearly.length); i++) {
    const zdCum   = zdS.yearly[i].cumCost;
    const tradCum = tradUpfront + tradS.yearly[i].cumCost;
    if (zdCum > tradCum) { breakEven = zdS.yearly[i].year; break; }
  }
  if (breakEven) {
    set('breakEvenYear', 'Year ' + breakEven);
    set('breakEvenNote', 'ZD total cost exceeds Traditional — Traditional is better long-term');
  } else {
    set('breakEvenYear', '>' + termYrs + ' yrs');
    set('breakEvenNote', 'Zero-Down stays cheaper through full loan term');
  }

  // Invested savings at 10 years
  const investYrs10  = Math.min(10, termYrs);
  const investVal10  = tradUpfront * Math.pow(1 + v.investReturn / 100, investYrs10);
  set('investAt10', fmt(investVal10));
}

// ── Charts ───────────────────────────────────────────────────────────────────

const TRAD_COLOR  = '#2563eb';
const TRAD_LIGHT  = 'rgba(37,99,235,0.15)';
const ZD_COLOR    = '#16a34a';
const ZD_LIGHT    = 'rgba(22,163,74,0.15)';
const GOLD_COLOR  = '#d97706';

const BASE_OPTS = {
  responsive: true,
  maintainAspectRatio: true,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', padding: 16, font: { size: 12 } } },
    tooltip: {
      callbacks: {
        label: ctx => ` ${ctx.dataset.label}: $${Math.round(ctx.parsed.y).toLocaleString()}`,
      }
    }
  },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
    y: {
      ticks: {
        font: { size: 11 },
        callback: v => '$' + (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v),
      }
    }
  }
};

function initCharts() {
  const make = (id, type, data, opts) => {
    const ctx = document.getElementById(id)?.getContext('2d');
    if (!ctx) return;
    if (CHARTS[id]) CHARTS[id].destroy();
    CHARTS[id] = new Chart(ctx, { type, data, options: opts });
  };

  const labels = Array.from({ length: 30 }, (_, i) => `Yr ${i + 1}`);
  const emptyData = { labels, datasets: [] };
  const barEmptyData = { labels: ['Traditional', 'Zero-Down'], datasets: [] };

  make('costChart',      'line', emptyData,    BASE_OPTS);
  make('equityChart',    'line', emptyData,    BASE_OPTS);
  make('investChart',    'line', emptyData,    BASE_OPTS);
  make('breakdownChart', 'bar',  barEmptyData, {
    ...BASE_OPTS,
    scales: {
      x: { stacked: true, grid: { display: false } },
      y: { stacked: true, ticks: { callback: v => '$' + v.toLocaleString() } }
    }
  });
}

function renderCharts(v, tradS, zdS, tradUpfront) {
  const yrs    = Math.min(tradS.yearly.length, zdS.yearly.length, v.loanTerm);
  const labels = tradS.yearly.slice(0, yrs).map(d => `Yr ${d.year}`);

  // ── Total Cost chart ──
  const tradTotalCosts = tradS.yearly.slice(0, yrs).map(d => tradUpfront + d.cumCost);
  const zdTotalCosts   = zdS.yearly.slice(0, yrs).map(d => d.cumCost);

  updateLineChart('costChart', labels, [
    { label: 'Traditional (incl. upfront)', data: tradTotalCosts, borderColor: TRAD_COLOR, backgroundColor: TRAD_LIGHT, fill: false },
    { label: 'Reach™ Zero-Down',            data: zdTotalCosts,   borderColor: ZD_COLOR,   backgroundColor: ZD_LIGHT,  fill: false },
  ]);

  // ── Equity chart ──
  const tradEquity  = tradS.yearly.slice(0, yrs).map(d => d.equity);
  const zdEquity    = zdS.yearly.slice(0, yrs).map(d => d.equity);
  const rentLine    = Array(yrs).fill(0);

  updateLineChart('equityChart', labels, [
    { label: 'Traditional Equity',   data: tradEquity, borderColor: TRAD_COLOR, backgroundColor: TRAD_LIGHT, fill: false },
    { label: 'Zero-Down Equity',     data: zdEquity,   borderColor: ZD_COLOR,   backgroundColor: ZD_LIGHT,  fill: false },
    { label: 'Renting (no equity)',  data: rentLine,   borderColor: '#94a3b8',  borderDash: [6,4],           fill: false },
  ]);

  // ── Monthly Breakdown bar chart ──
  const t0 = tradS.yearly[0];
  const z0 = zdS.yearly[0];

  updateBarChart('breakdownChart',
    ['Traditional', 'Reach™ Zero-Down'],
    [
      { label: 'Principal & Interest', data: [t0?.mPI || 0, z0?.mPI || 0], backgroundColor: ['#3b82f6', '#34d399'] },
      { label: 'Property Tax',         data: [t0?.mTax || 0, z0?.mTax || 0], backgroundColor: ['#60a5fa', '#6ee7b7'] },
      { label: 'Insurance',            data: [t0?.mIns || 0, z0?.mIns || 0], backgroundColor: ['#93c5fd', '#a7f3d0'] },
      { label: 'PMI',                  data: [t0?.mPmi || 0, z0?.mPmi || 0], backgroundColor: ['#ef4444', '#fbbf24'] },
    ]
  );

  // ── Investment Impact chart ──
  const investGrowth = tradS.yearly.slice(0, yrs).map((_, i) =>
    tradUpfront * Math.pow(1 + v.investReturn / 100, i + 1)
  );
  const zdExtra12 = zdS.yearly.slice(0, yrs).map((zdRow, i) => {
    const tradRow = tradS.yearly[i];
    return ((zdRow?.total || 0) - (tradRow?.total || 0)) * 12;
  });
  let cumExtra = 0;
  const zdExtraCumulArr = zdExtra12.map(mo => (cumExtra += mo, cumExtra));

  updateLineChart('investChart', labels, [
    { label: `Invested Savings at ${v.investReturn}% Return`, data: investGrowth,      borderColor: GOLD_COLOR, backgroundColor: 'rgba(217,119,6,0.12)', fill: false },
    { label: 'Cumulative Extra Cost of Zero-Down',             data: zdExtraCumulArr,   borderColor: '#e11d48',  backgroundColor: 'rgba(225,29,72,0.1)',  fill: false },
  ]);
}

function updateLineChart(id, labels, datasets) {
  const chart = CHARTS[id];
  if (!chart) return;
  chart.data.labels = labels;
  chart.data.datasets = datasets.map(ds => ({
    tension: 0.35, pointRadius: 0, borderWidth: 2.5, ...ds
  }));
  chart.update('none');
}

function updateBarChart(id, labels, datasets) {
  const chart = CHARTS[id];
  if (!chart) return;
  chart.data.labels = labels;
  chart.data.datasets = datasets.map(ds => ({ ...ds }));
  chart.update('none');
}

// ── Year-by-Year Table ───────────────────────────────────────────────────────

function renderTable(tradS, zdS, tradUpfront) {
  const tbody = document.getElementById('tableBody');
  if (!tbody) return;

  const rows = Math.min(tradS.yearly.length, zdS.yearly.length);
  let html = '';

  for (let i = 0; i < rows; i++) {
    const t = tradS.yearly[i];
    const z = zdS.yearly[i];

    const tradCum = tradUpfront + t.cumCost;
    const zdCum   = z.cumCost;
    const diff    = zdCum - tradCum;
    const advCls  = diff < 0 ? 'adv-zd' : (diff > 0 ? 'adv-trad' : '');
    const advLbl  = diff < 0 ? `ZD saves ${fmt(Math.abs(diff))}` : (diff > 0 ? `Trad saves ${fmt(diff)}` : 'Equal');

    html += `
      <tr>
        <td>${t.year}</td>
        <td>${fmt(t.homeValue)}</td>
        <td class="trad-col">${fmt(t.total)}/mo</td>
        <td class="trad-col">${fmt(tradCum)}</td>
        <td class="trad-col">${fmt(t.equity)}</td>
        <td class="zd-col">${fmt(z.total)}/mo</td>
        <td class="zd-col">${fmt(zdCum)}</td>
        <td class="zd-col">${fmt(z.equity)}</td>
        <td class="${advCls}">${advLbl}</td>
      </tr>`;
  }

  tbody.innerHTML = html;
}
