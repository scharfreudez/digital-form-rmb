// Portal Home & HO Accounting Dashboard (portal.js)

let portalState = {
  activeView: 'kasir',
  submittedKasir: [],
  submittedAudit: [],
  submittedForms: []
};

document.addEventListener('DOMContentLoaded', () => {
  initClock();
  loadData();
  renderDashboard();
  lucide.createIcons();
  initCloudSync();
});

async function initCloudSync() {
  const syncBadge = document.getElementById('cloud-sync-status');
  if (syncBadge) {
    syncBadge.innerHTML = '<span class="w-2 h-2 rounded-full bg-blue-500 inline-block mr-1.5 animate-ping"></span>Sinkronisasi Supabase...';
  }

  if (typeof window.fetchClosingReportsFromSupabase === 'function') {
    const cloudKasir = await window.fetchClosingReportsFromSupabase();
    if (cloudKasir && Array.isArray(cloudKasir)) {
      cloudKasir.forEach(cr => {
        const idx = portalState.submittedKasir.findIndex(k => k.id === cr.id);
        const mapped = {
          id: cr.id,
          outlet: cr.outlet_name,
          inisialOutlet: cr.outlet_code,
          outletFullLabel: cr.outlet_name,
          tanggal: cr.closing_date,
          isRevision: cr.is_revision,
          revisionOriginalId: cr.original_report_id,
          namaKasir: cr.cashier_shift_1,
          namaKasirShift2: cr.cashier_shift_2,
          namaSpv: cr.spv_name,
          totalPos: cr.total_pos,
          totalActual: cr.total_actual,
          totalDiff: cr.total_raw_diff,
          isBalanced: cr.is_balanced,
          bapList: cr.bap_records || [],
          cloudSynced: true
        };
        if (idx >= 0) {
          portalState.submittedKasir[idx] = { ...portalState.submittedKasir[idx], ...mapped };
        } else {
          portalState.submittedKasir.unshift(mapped);
        }
      });
      renderDashboard();
    }
  }

  if (typeof window.fetchAuditReportsFromSupabase === 'function') {
    const cloudAudit = await window.fetchAuditReportsFromSupabase();
    if (cloudAudit && Array.isArray(cloudAudit)) {
      cloudAudit.forEach(ar => {
        const idx = portalState.submittedAudit.findIndex(a => a.id === ar.id);
        const mapped = {
          id: ar.id,
          outlet: ar.outlet_name,
          outletFullLabel: ar.outlet_name,
          tanggal: ar.audit_date,
          auditor: ar.auditor_name,
          saksi: ar.witness_name,
          bahanNama: ar.material_name,
          satuan: ar.unit,
          frozen: { berat: ar.weight_frozen },
          summary: {
            thawingLossPct: ar.thawing_loss_pct,
            finalYieldPct: ar.cooking_yield_pct
          },
          utensil: {
            nama: ar.utensil_name,
            volume: ar.utensil_capacity
          },
          cloudSynced: true
        };
        if (idx >= 0) {
          portalState.submittedAudit[idx] = { ...portalState.submittedAudit[idx], ...mapped };
        } else {
          portalState.submittedAudit.unshift(mapped);
        }
      });
      renderDashboard();
    }
  }

  if (typeof window.fetchDigitalFormsFromSupabase === 'function') {
    const cloudForms = await window.fetchDigitalFormsFromSupabase({ outletCode: 'ALL' });
    if (cloudForms && Array.isArray(cloudForms)) {
      portalState.submittedForms = cloudForms;
      renderDashboard();
    }
  }

  if (syncBadge) {
    syncBadge.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block mr-1.5 animate-pulse"></span>Supabase Realtime Aktif';
  }

  // Subscribe to Realtime Updates
  if (typeof window.subscribeToRealtimeReports === 'function') {
    window.subscribeToRealtimeReports(
      () => { initCloudSync(); },
      () => { initCloudSync(); }
    );
  }
  if (typeof window.subscribeToDigitalFormsRealtime === 'function') {
    window.subscribeToDigitalFormsRealtime(() => { initCloudSync(); });
  }
}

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
  const tabFormsCount = document.getElementById('tab-count-forms');
  if (tabFormsCount) tabFormsCount.textContent = portalState.submittedForms.length;

  let totalBap = 0;
  portalState.submittedKasir.forEach(k => {
    if (k.bapList) totalBap += k.bapList.length;
  });
  document.getElementById('metric-count-bap').textContent = `${totalBap} Kasus`;

  renderKasirTable();
  renderAuditTable();
  renderFormsTable();
}

function switchRekapView(view) {
  portalState.activeView = view;
  const btnK = document.getElementById('tab-btn-kasir');
  const btnA = document.getElementById('tab-btn-audit');
  const btnF = document.getElementById('tab-btn-forms');
  const viewK = document.getElementById('rekap-view-kasir');
  const viewA = document.getElementById('rekap-view-audit');
  const viewF = document.getElementById('rekap-view-forms');

  const inactiveCls = 'px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition';
  if (btnK) btnK.className = inactiveCls;
  if (btnA) btnA.className = inactiveCls;
  if (btnF) btnF.className = inactiveCls;
  if (viewK) viewK.classList.add('hidden');
  if (viewA) viewA.classList.add('hidden');
  if (viewF) viewF.classList.add('hidden');

  if (view === 'kasir') {
    btnK.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 transition';
    viewK.classList.remove('hidden');
  } else if (view === 'audit') {
    btnA.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-teal-100 text-teal-800 border border-teal-300 transition';
    viewA.classList.remove('hidden');
  } else if (view === 'forms') {
    btnF.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white border border-slate-900 transition';
    viewF.classList.remove('hidden');
  }
  lucide.createIcons();
}

function renderFormsTable() {
  const tbody = document.getElementById('rekap-tbody-forms');
  const empty = document.getElementById('rekap-empty-forms');
  if (!tbody || !empty) return;
  tbody.innerHTML = '';

  if (portalState.submittedForms.length === 0) {
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  portalState.submittedForms.forEach(item => {
    const statusMap = {
      COMPLETED: '<span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">Selesai</span>',
      REVISION_REQUIRED: '<span class="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-semibold">Perlu Koreksi</span>',
      WAITING_APPROVAL: '<span class="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">Menunggu Approval</span>'
    };
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
    tr.innerHTML = `
      <td class="py-2.5 px-3">
        <div class="font-bold font-mono text-slate-900">${item.doc_number}</div>
        <div class="text-[10px] text-slate-400">${item.form_date}</div>
      </td>
      <td class="py-2.5 px-3 font-semibold text-slate-800">${item.form_title}</td>
      <td class="py-2.5 px-3">
        <div class="font-medium text-slate-700">${item.outlet_code}</div>
        <div class="text-[10px] text-slate-400">${item.division}</div>
      </td>
      <td class="py-2.5 px-3 text-slate-700">${item.creator_name}</td>
      <td class="py-2.5 px-3 text-slate-600">${item.current_step_label}</td>
      <td class="py-2.5 px-3">${statusMap[item.status] || item.status}</td>
      <td class="py-2.5 px-3 text-right">
        <a href="forms.html" class="text-xs font-semibold text-slate-800 hover:underline">Buka</a>
      </td>
    `;
    tbody.appendChild(tr);
  });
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
