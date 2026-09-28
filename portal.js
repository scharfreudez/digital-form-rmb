// Portal Home & HO Accounting Dashboard (portal.js)

let portalState = {
  activeView: 'kasir',
  submittedKasir: [],
  submittedAudit: []
};

document.addEventListener('DOMContentLoaded', () => {
  initClock();
  loadData();
  renderDashboard();
  lucide.createIcons();
});

function initClock() {
  function update() {
    const now = new Date();
    const opts = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    const el = document.getElementById('current-clock');
    if (el) el.textContent = now.toLocaleDateString('id-ID', opts) + ' WIB';
  }
  update();
  setInterval(update, 1000);
}

function loadData() {
  const k = localStorage.getItem('submitted_kasir_reports');
  const a = localStorage.getItem('submitted_audit_reports');

  portalState.submittedKasir = k ? JSON.parse(k) : [];
  portalState.submittedAudit = a ? JSON.parse(a) : [];
}

function formatRp(val) {
  const num = Number(val) || 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

function renderDashboard() {
  // Update Counts
  document.getElementById('metric-count-kasir').textContent = `${portalState.submittedKasir.length} Laporan`;
  document.getElementById('metric-count-audit').textContent = `${portalState.submittedAudit.length} Laporan`;
  document.getElementById('tab-count-kasir').textContent = portalState.submittedKasir.length;
  document.getElementById('tab-count-audit').textContent = portalState.submittedAudit.length;

  let totalBap = 0;
  portalState.submittedKasir.forEach(k => {
    if (k.bapList) totalBap += k.bapList.length;
  });
  document.getElementById('metric-count-bap').textContent = `${totalBap} Kasus`;

  renderKasirTable();
  renderAuditTable();
}

function switchRekapView(view) {
  portalState.activeView = view;
  const btnK = document.getElementById('tab-btn-kasir');
  const btnA = document.getElementById('tab-btn-audit');
  const viewK = document.getElementById('rekap-view-kasir');
  const viewA = document.getElementById('rekap-view-audit');

  if (view === 'kasir') {
    btnK.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 transition';
    btnA.className = 'px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition';
    viewK.classList.remove('hidden');
    viewA.classList.add('hidden');
  } else {
    btnA.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-teal-100 text-teal-800 border border-teal-300 transition';
    btnK.className = 'px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition';
    viewA.classList.remove('hidden');
    viewK.classList.add('hidden');
  }
  lucide.createIcons();
}

function renderKasirTable() {
  const tbody = document.getElementById('rekap-tbody-kasir');
  const empty = document.getElementById('rekap-empty-kasir');
  tbody.innerHTML = '';

  if (portalState.submittedKasir.length === 0) {
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  portalState.submittedKasir.forEach((item, idx) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
    tr.innerHTML = `
      <td class="py-2.5 px-3">
        <div class="flex items-center space-x-1.5">
          <span class="font-bold text-slate-800">${item.tanggal}</span>
          ${item.isRevision ? '<span class="text-[9px] bg-amber-100 text-amber-900 border border-amber-300 font-bold px-1.5 py-0.2 rounded">REVISI</span>' : ''}
        </div>
        <div class="text-[10px] text-slate-400 font-mono">${item.id}</div>
        <span class="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">${item.outletFullLabel || item.outlet}</span>
      </td>
      <td class="py-2.5 px-3">
        <div class="font-semibold text-slate-700">${item.namaKasir}</div>
        <div class="text-[10px] text-slate-400">SPV: ${item.namaSpv}</div>
      </td>
      <td class="py-2.5 px-3 font-mono text-slate-700">${formatRp(item.totalPos)}</td>
      <td class="py-2.5 px-3 font-mono text-slate-900 font-bold">${formatRp(item.totalActual)}</td>
      <td class="py-2.5 px-3 font-mono">
        <div class="${item.totalDiff < 0 ? 'text-rose-600 font-bold' : (item.totalDiff > 0 ? 'text-emerald-600 font-bold' : 'text-slate-600')}">
          ${formatRp(item.totalDiff)}
        </div>
        ${item.isBalanced !== undefined ? `
          <div class="mt-0.5">
            ${item.isBalanced ? `
              <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">✓ Balance (0)</span>
            ` : `
              <span class="inline-flex items-center px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-rose-100 text-rose-800 border border-rose-300">⚠️ Ada Selisih</span>
            `}
          </div>
        ` : ''}
      </td>
      <td class="py-2.5 px-3">
        <span class="px-2 py-0.5 rounded-full ${item.bapList && item.bapList.length > 0 ? 'bg-amber-100 text-amber-900 font-bold' : 'bg-slate-100 text-slate-500'}">
          ${item.bapList ? item.bapList.length : 0} Insiden
        </span>
        ${(item.totalLembarVoucher > 0 || (item.vouchers && item.vouchers.length > 0)) ? `
          <div class="mt-1">
            <span class="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold font-mono">
              🎟️ ${item.totalLembarVoucher || item.vouchers.reduce((a,c)=>a+(Number(c.totalLembar)||0), 0)} Lbr Voucher
            </span>
          </div>
        ` : ''}
      </td>
      <td class="py-2.5 px-3 text-right">
        <button onclick="downloadJson('kasir', ${idx})" class="p-1 hover:text-emerald-700 text-slate-400" title="Unduh File JSON">
          <i data-lucide="download" class="w-4 h-4"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderAuditTable() {
  const tbody = document.getElementById('rekap-tbody-audit');
  const empty = document.getElementById('rekap-empty-audit');
  tbody.innerHTML = '';

  if (portalState.submittedAudit.length === 0) {
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  portalState.submittedAudit.forEach((item, idx) => {
    const susutThawing = item.beratFrozen > 0 ? ((item.beratFrozen - item.beratThawing) / item.beratFrozen * 100).toFixed(1) : 0;
    const yieldMasak = item.beratThawing > 0 ? (item.beratMasak / item.beratThawing * 100).toFixed(1) : 0;
    const utensilLabel = item.utensil ? `${item.utensil.nama} (${item.utensil.volume} ${item.utensil.satuan})` : '-';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
    tr.innerHTML = `
      <td class="py-2.5 px-3">
        <div class="font-bold text-slate-800">${item.tanggal}</div>
        <div class="text-[10px] text-slate-400 font-mono">${item.id}</div>
        <span class="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-teal-50 text-teal-800 border border-teal-200">${item.outletFullLabel || item.outlet}</span>
      </td>
      <td class="py-2.5 px-3 font-bold text-teal-800">${item.bahanNama}</td>
      <td class="py-2.5 px-3">
        <div class="font-medium text-slate-700">${item.auditor}</div>
        <div class="text-[10px] text-slate-400">Saksi: ${item.saksi || '-'}</div>
      </td>
      <td class="py-2.5 px-3 font-mono">${item.beratFrozen} gr</td>
      <td class="py-2.5 px-3 font-mono text-amber-700 font-bold">${susutThawing}%</td>
      <td class="py-2.5 px-3 font-mono text-teal-700 font-bold">${yieldMasak}%</td>
      <td class="py-2.5 px-3 text-[11px] text-slate-700 font-medium">${utensilLabel}</td>
      <td class="py-2.5 px-3 text-right">
        <button onclick="downloadJson('audit', ${idx})" class="p-1 hover:text-teal-700 text-slate-400" title="Unduh File JSON">
          <i data-lucide="download" class="w-4 h-4"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function simulateGoogleSheetsSync() {
  const count = portalState.submittedKasir.length + portalState.submittedAudit.length;
  if (count === 0) {
    alert('Belum ada data laporan yang disubmit. Silakan isi form di Portal Kasir atau Portal Audit terlebih dahulu.');
    return;
  }

  alert(`[SINKRONISASI GOOGLE SHEETS HO]\n\nStatus: BERHASIL\nTarget File: Google Sheets "Rekap Ops F&B Semarang (Accounting HO)"\n• Sheet Closing Kasir: ${portalState.submittedKasir.length} baris tersinkron\n• Sheet Audit Bahan & WIP: ${portalState.submittedAudit.length} baris tersinkron\n\nData dan link foto cloud berhasil diperbarui.`);
}

function exportAllCSV() {
  let csv = 'MODUL,REPORT_ID,TANGGAL,STATUS_REVISI,OUTLET,PIC,TOTAL_POS,TOTAL_ACTUAL,TOTAL_SELISIH,STATUS_BALANCE,VOUCHER_LEMBAR,BAP_KASUS,DETAIL\n';
  portalState.submittedKasir.forEach(k => {
    const vCount = k.totalLembarVoucher || (k.vouchers ? k.vouchers.reduce((a,c)=>a+(Number(c.totalLembar)||0), 0) : 0);
    const bCount = k.bapList ? k.bapList.length : 0;
    const revStatus = k.isRevision ? 'REVISI' : 'NORMAL';
    const balStatus = k.isBalanced ? 'BALANCE' : 'ADA_SELISIH';
    csv += `"CLOSING_KASIR","${k.id}","${k.tanggal}","${revStatus}","${k.outletFullLabel || k.outlet}","${k.namaKasir}",${k.totalPos},${k.totalActual},${k.totalDiff},"${balStatus}",${vCount},${bCount},"SPV: ${k.namaSpv}"\n`;
  });
  portalState.submittedAudit.forEach(a => {
    csv += `"AUDIT_WIP","${a.id}","${a.tanggal}","NORMAL","${a.outletFullLabel || a.outlet}","${a.auditor}",0,0,0,"-",0,0,"${a.bahanNama}"\n`;
  });

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekap_HO_Semarang_Full_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function downloadJson(type, idx) {
  const item = type === 'kasir' ? portalState.submittedKasir[idx] : portalState.submittedAudit[idx];
  const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.id}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
