'use strict';

const CHARTS = {};

document.addEventListener('DOMContentLoaded', () => {
  wireInputs();
  wireTabs();
  initCharts();
  calculate();
});

function wireInputs() {
  [
    ['appreciationSlider','appreciation'],['taxRateSlider','taxRate'],['insuranceRateSlider','insuranceRate'],
    ['investReturnSlider','investReturn'],['downPaymentSlider','downPayment'],['tradRateSlider','tradRate'],
    ['pmiRateSlider','pmiRate'],['closingCostsSlider','closingCosts'],['zdRateSlider','zdRate'],['zdPmiRateSlider','zdPmiRate'],
  ].forEach(([sid, nid]) => {
    const sl = document.getElementById(sid), nm = document.getElementById(nid);
    if (!sl || !nm) return;
    sl.addEventListener('input', () => { nm.value = sl.value; calculate(); });
    nm.addEventListener('input', () => { sl.value = nm.value; calculate(); });
  });
  ['homePrice','loanTerm','monthlySavings'].forEach(id => {
    const el = document.getElementById(id); if (el) el.addEventListener('input', calculate);
  });
  const t = document.getElementById('zdPmiEnabled');
  if (t) t.addEventListener('change', function() {
    const g = document.getElementById('zdPmiRateGroup'), l = document.getElementById('zdPmiLabel');
    if (g) g.style.display = this.checked ? 'flex' : 'none';
    if (l) l.textContent = this.checked ? 'Included' : 'Waived by Program';
    calculate();
  });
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

function vals() {
  const n = id => parseFloat(document.getElementById(id)?.value) || 0;
  const ni = id => parseInt(document.getElementById(id)?.value, 10) || 30;
  const cb = id => document.getElementById(id)?.checked ?? false;
  return {
    homePrice: n('homePrice') || 350000, loanTerm: ni('loanTerm'),
    appreciation: n('appreciation') || 3.5, taxRate: n('taxRate') || 1.2,
    insuranceRate: n('insuranceRate') || 0.5, monthlySavings: n('monthlySavings') || 1000,
    investReturn: n('investReturn') || 7, downPayment: n('downPayment') || 20,
    tradRate: n('tradRate') || 7.0, pmiRate: n('pmiRate') || 0.75,
    closingCosts: n('closingCosts') || 3.0, zdRate: n('zdRate') || 7.25,
    zdPmiEnabled: cb('zdPmiEnabled'), zdPmiRate: n('zdPmiRate') || 0.75,
  };
}

function monthlyPI(principal, annualRatePct, termMonths) {
  if (principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (r === 0) return principal / termMonths;
  const f = Math.pow(1 + r, termMonths);
  return principal * (r * f) / (f - 1);
}

function buildSchedule({ principal, annualRate, termMonths, homePrice, taxRate, insuranceRate, pmiRate, hasPmi, appreciation }) {
  const mPI = monthlyPI(principal, annualRate, termMonths);
  const mTax = (homePrice * taxRate) / 100 / 12;
  const mIns = (homePrice * insuranceRate) / 100 / 12;
  const mr = annualRate / 100 / 12;
  let balance = principal, cumCost = 0, cumInterest = 0, cumPmi = 0;
  const yearly = [];
  for (let mo = 1; mo <= termMonths; mo++) {
    const interest = balance * mr;
    const princPaid = Math.min(mPI - interest, balance);
    balance = Math.max(0, balance - princPaid);
    const hv = homePrice * Math.pow(1 + appreciation / 100, mo / 12);
    const equity = hv - balance;
    const equityPct = hv > 0 ? (equity / hv) * 100 : 0;
    const pmiOn = hasPmi && equityPct < 20;
    const mPmi = pmiOn ? (principal * pmiRate) / 100 / 12 : 0;
    const total = mPI + mTax + mIns + mPmi;
    cumCost += total; cumInterest += interest; cumPmi += mPmi;
    if (mo % 12 === 0) yearly.push({ year: mo/12, balance, homeValue: hv, equity, equityPct, mPI, mTax, mIns, mPmi, total, cumCost, cumInterest, cumPmi });
  }
  return { yearly, mPI, mTax, mIns };
}

function calculate() {
  const v = vals();
  const termMonths = v.loanTerm * 12;
  const tradDownAmt = v.homePrice * v.downPayment / 100;
  const tradClosingAmt = v.homePrice * v.closingCosts / 100;
  const tradLoan = v.homePrice - tradDownAmt;
  const tradUpfront = tradDownAmt + tradClosingAmt;
  const tradHasPmi = v.downPayment < 20;
  const tradS = buildSchedule({ principal: tradLoan, annualRate: v.tradRate, termMonths, homePrice: v.homePrice, taxRate: v.taxRate, insuranceRate: v.insuranceRate, pmiRate: v.pmiRate, hasPmi: tradHasPmi, appreciation: v.appreciation });
  const zdS = buildSchedule({ principal: v.homePrice, annualRate: v.zdRate, termMonths, homePrice: v.homePrice, taxRate: v.taxRate, insuranceRate: v.insuranceRate, pmiRate: v.zdPmiRate, hasPmi: v.zdPmiEnabled, appreciation: v.appreciation });
  renderSummary(v, tradS, zdS, tradUpfront, tradLoan, tradDownAmt, tradClosingAmt, tradHasPmi);
  renderMetrics(v, tradS, zdS, tradUpfront);
  renderCharts(v, tradS, zdS, tradUpfront);
  renderTable(tradS, zdS, tradUpfront);
}

const fmt = n => '$' + Math.round(Math.abs(n)).toLocaleString();
const fmtS = (n, fp) => (fp && n >= 0 ? '+' : n < 0 ? '-' : '') + '$' + Math.round(Math.abs(n)).toLocaleString();
const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

function renderSummary(v, tradS, zdS, tradUpfront, tradLoan, tradDownAmt, tradClosingAmt, tradHasPmi) {
  const t0 = tradS.yearly[0], z0 = zdS.yearly[0];
  set('downPaymentAmt', `= ${fmt(tradDownAmt)}`);
  set('closingCostsAmt', `= ${fmt(tradClosingAmt)}`);
  set('tradUpfront', fmt(tradUpfront));
  set('tradLoan', fmt(tradLoan));
  set('tradMonthlyPI', fmt(tradS.mPI));
  set('tradMonthlyTI', fmt(tradS.mTax + tradS.mIns));
  set('tradMonthlyPMI', tradHasPmi ? fmt(t0?.mPmi || 0) : '$0 — Not required');
  set('tradMonthly', fmt(t0?.total || 0));
  const pmiNote = document.getElementById('tradPmiNote');
  if (pmiNote) {
    if (tradHasPmi) { pmiNote.textContent = `≈ ${fmt(tradLoan * v.pmiRate / 100 / 12)}/mo until 20% equity reached`; pmiNote.className = 'calc-note warn'; }
    else { pmiNote.textContent = '20% down — No PMI required'; pmiNote.className = 'calc-note ok'; }
  }
  set('zdLoan', fmt(v.homePrice));
  set('zdMonthlyPI', fmt(zdS.mPI));
  set('zdMonthlyTI', fmt(zdS.mTax + zdS.mIns));
  set('zdMonthlyPMI', v.zdPmiEnabled ? fmt(z0?.mPmi || 0) : '$0 — Waived by Program');
  set('zdMonthly', fmt(z0?.total || 0));
}

function renderMetrics(v, tradS, zdS, tradUpfront) {
  const t0 = tradS.yearly[0], z0 = zdS.yearly[0];
  set('immediateSavings', fmt(tradUpfront));
  const yrs = v.monthlySavings > 0 ? (tradUpfront / v.monthlySavings / 12) : Infinity;
  set('timeSaved', isFinite(yrs) ? yrs.toFixed(1) + ' yrs' : '∞');
  const diff = (z0?.total || 0) - (t0?.total || 0);
  const diffEl = document.getElementById('extraMonthly');
  if (diffEl) { diffEl.textContent = fmtS(diff, true) + '/mo'; diffEl.style.color = diff > 0 ? '#dc2626' : '#16a34a'; }
  set('equityAt5', fmt(zdS.yearly[4]?.equity || 0));
  let breakEven = null;
  for (let i = 0; i < Math.min(tradS.yearly.length, zdS.yearly.length); i++) {
    if (zdS.yearly[i].cumCost > tradUpfront + tradS.yearly[i].cumCost) { breakEven = zdS.yearly[i].year; break; }
  }
  if (breakEven) { set('breakEvenYear', 'Year ' + breakEven); set('breakEvenNote', 'ZD total cost exceeds Traditional — Traditional is better long-term'); }
  else { set('breakEvenYear', '>' + v.loanTerm + ' yrs'); set('breakEvenNote', 'Zero-Down stays cheaper through full loan term'); }
  set('investAt10', fmt(tradUpfront * Math.pow(1 + v.investReturn / 100, Math.min(10, v.loanTerm))));
}

const TRAD_COLOR = '#2563eb', TRAD_LIGHT = 'rgba(37,99,235,0.15)';
const ZD_COLOR = '#16a34a', ZD_LIGHT = 'rgba(22,163,74,0.15)';
const GOLD_COLOR = '#d97706';

const BASE_OPTS = {
  responsive: true, maintainAspectRatio: true,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { position: 'top', labels: { usePointStyle: true, pointStyle: 'circle', padding: 16, font: { size: 12 } } },
    tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: $${Math.round(ctx.parsed.y).toLocaleString()}` } }
  },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
    y: { ticks: { font: { size: 11 }, callback: v => '$' + (v >= 1000 ? (v/1000).toFixed(0)+'k' : v) } }
  }
};

function initCharts() {
  const make = (id, type, data, opts) => {
    const ctx = document.getElementById(id)?.getContext('2d');
    if (!ctx) return;
    if (CHARTS[id]) CHARTS[id].destroy();
    CHARTS[id] = new Chart(ctx, { type, data, options: opts });
  };
  const labels = Array.from({length:30},(_,i)=>`Yr ${i+1}`);
  make('costChart',   'line', {labels,datasets:[]}, BASE_OPTS);
  make('equityChart', 'line', {labels,datasets:[]}, BASE_OPTS);
  make('investChart', 'line', {labels,datasets:[]}, BASE_OPTS);
  make('breakdownChart','bar',{labels:['Traditional','Zero-Down'],datasets:[]},{
    ...BASE_OPTS, scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,ticks:{callback:v=>'$'+v.toLocaleString()}}}
  });
}

function renderCharts(v, tradS, zdS, tradUpfront) {
  const yrs = Math.min(tradS.yearly.length, zdS.yearly.length, v.loanTerm);
  const labels = tradS.yearly.slice(0,yrs).map(d=>`Yr ${d.year}`);
  updateLineChart('costChart', labels, [
    {label:'Traditional (incl. upfront)', data:tradS.yearly.slice(0,yrs).map(d=>tradUpfront+d.cumCost), borderColor:TRAD_COLOR, backgroundColor:TRAD_LIGHT, fill:false},
    {label:'Reach™ Zero-Down',            data:zdS.yearly.slice(0,yrs).map(d=>d.cumCost),              borderColor:ZD_COLOR,   backgroundColor:ZD_LIGHT,  fill:false},
  ]);
  updateLineChart('equityChart', labels, [
    {label:'Traditional Equity',  data:tradS.yearly.slice(0,yrs).map(d=>d.equity), borderColor:TRAD_COLOR, backgroundColor:TRAD_LIGHT, fill:false},
    {label:'Zero-Down Equity',    data:zdS.yearly.slice(0,yrs).map(d=>d.equity),   borderColor:ZD_COLOR,   backgroundColor:ZD_LIGHT,  fill:false},
    {label:'Renting (no equity)', data:Array(yrs).fill(0),                          borderColor:'#94a3b8',  borderDash:[6,4],           fill:false},
  ]);
  const t0=tradS.yearly[0], z0=zdS.yearly[0];
  updateBarChart('breakdownChart',['Traditional','Reach™ Zero-Down'],[
    {label:'Principal & Interest',data:[t0?.mPI||0,z0?.mPI||0],  backgroundColor:['#3b82f6','#34d399']},
    {label:'Property Tax',        data:[t0?.mTax||0,z0?.mTax||0],backgroundColor:['#60a5fa','#6ee7b7']},
    {label:'Insurance',           data:[t0?.mIns||0,z0?.mIns||0],backgroundColor:['#93c5fd','#a7f3d0']},
    {label:'PMI',                 data:[t0?.mPmi||0,z0?.mPmi||0],backgroundColor:['#ef4444','#fbbf24']},
  ]);
  const investGrowth = tradS.yearly.slice(0,yrs).map((_,i)=>tradUpfront*Math.pow(1+v.investReturn/100,i+1));
  let cumExtra=0;
  const zdExtraArr = zdS.yearly.slice(0,yrs).map((zr,i)=>(cumExtra+=((zr?.total||0)-(tradS.yearly[i]?.total||0))*12, cumExtra));
  updateLineChart('investChart', labels, [
    {label:`Invested Savings at ${v.investReturn}% Return`, data:investGrowth,  borderColor:GOLD_COLOR, backgroundColor:'rgba(217,119,6,0.12)', fill:false},
    {label:'Cumulative Extra Cost of Zero-Down',            data:zdExtraArr,    borderColor:'#e11d48',  backgroundColor:'rgba(225,29,72,0.1)',  fill:false},
  ]);
}

function updateLineChart(id, labels, datasets) {
  const c = CHARTS[id]; if (!c) return;
  c.data.labels = labels;
  c.data.datasets = datasets.map(ds => ({tension:0.35,pointRadius:0,borderWidth:2.5,...ds}));
  c.update('none');
}

function updateBarChart(id, labels, datasets) {
  const c = CHARTS[id]; if (!c) return;
  c.data.labels = labels;
  c.data.datasets = datasets.map(ds=>({...ds}));
  c.update('none');
}

function renderTable(tradS, zdS, tradUpfront) {
  const tbody = document.getElementById('tableBody'); if (!tbody) return;
  const rows = Math.min(tradS.yearly.length, zdS.yearly.length);
  let html = '';
  for (let i = 0; i < rows; i++) {
    const t=tradS.yearly[i], z=zdS.yearly[i];
    const tradCum=tradUpfront+t.cumCost, zdCum=z.cumCost, diff=zdCum-tradCum;
    const cls=diff<0?'adv-zd':diff>0?'adv-trad':'';
    const lbl=diff<0?`ZD saves ${fmt(Math.abs(diff))}`:diff>0?`Trad saves ${fmt(diff)}`:'Equal';
    html+=`<tr><td>${t.year}</td><td>${fmt(t.homeValue)}</td><td class="trad-col">${fmt(t.total)}/mo</td><td class="trad-col">${fmt(tradCum)}</td><td class="trad-col">${fmt(t.equity)}</td><td class="zd-col">${fmt(z.total)}/mo</td><td class="zd-col">${fmt(zdCum)}</td><td class="zd-col">${fmt(z.equity)}</td><td class="${cls}">${lbl}</td></tr>`;
  }
  tbody.innerHTML = html;
}