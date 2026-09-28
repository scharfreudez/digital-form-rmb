// Ops & Audit F&B Semarang Application Logic

// ==========================================
// STATE & CONFIGURATION
// ==========================================
const PAYMENT_METHODS = [
  { id: 'tunai', name: 'TUNAI (Uang Fisik Kas)', isEdc: false, category: 'Tunai' },
  { id: 'edc_cimb', name: 'EDC CIMB', isEdc: true, category: 'EDC' },
  { id: 'edc_cim', name: 'EDC CIM', isEdc: true, category: 'EDC' },
  { id: 'edc_bca', name: 'EDC BCA', isEdc: true, category: 'EDC' },
  { id: 'edc_bcam', name: 'EDC BCAM', isEdc: true, category: 'EDC' },
  { id: 'edc_mandiri', name: 'EDC MANDIRI', isEdc: true, category: 'EDC' },
  { id: 'edc_bni', name: 'EDC BNI', isEdc: true, category: 'EDC' },
  { id: 'edc_bri', name: 'EDC BRI', isEdc: true, category: 'EDC' },
  { id: 'grab', name: 'Grab', isEdc: false, category: 'Online' },
  { id: 'gobiz', name: 'GO-BIZ', isEdc: false, category: 'Online' },
  { id: 'shopeepay', name: 'ShopeePay', isEdc: false, category: 'Online' },
  { id: 'member_deposit', name: 'MEMBER DEPOSIT', isEdc: false, category: 'Member' },
  { id: 'voucher_rmb', name: 'VOUCHER RMB', isEdc: false, category: 'Voucher' },
  { id: 'voucher_mall', name: 'VOUCHER MALL', isEdc: false, category: 'Voucher' },
];

let state = {
  currentTab: 'kasir',
  rekapSubTab: 'kasir',
  kasirData: {
    id: '',
    outlet: 'Semarang - Pandanaran',
    tanggal: '',
    namaKasir: '',
    namaSpv: '',
    payments: {},
    photos: {}, // methodId -> base64
    bapList: [],
    kasirNotes: '',
    spvPin: '',
    spvApprovalStatus: 'approved',
    spvNotes: ''
  },
  auditData: {
    id: '',
    outlet: 'Semarang - Pandanaran',
    tanggal: '',
    auditor: '',
    saksi: '',
    bahanNama: 'WIP - Isian Nasi Bakar Ayam Suwir',
    satuan: 'gram',
    menuList: [
      { nama: 'Nasi Bakar Ayam Pedas', porsi: 75 },
      { nama: 'Nasi Bakar Ayam Jamur', porsi: 75 }
    ],
    // Steps
    frozen: { berat: '', photo: null, mandatory: true },
    thawing: { berat: '', suhu: '', durasi: '', photo: null, mandatory: true },
    additives: [], // { nama, berat, photo }
    additiveMandatory: false,
    cook: { berat: '', suhu: '', durasi: '', photo: null, mandatory: true },
    utensil: { nama: 'Centong Takar Ungu Standar #70', photo: null, mandatory: true },
    serving: { porsiSop: 75, porsiAktual: '', photo: null, mandatory: true },
    hoNotes: ''
  },
  submittedKasir: [],
  submittedAudit: []
};

// ==========================================
// INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  initClock();
  initDatesAndIds();
  renderPaymentTable();
  renderBapTable();
  renderAuditMenuList();
  renderAdditiveList();
  loadSavedDrafts();
  loadSubmittedData();
  updateRekapView();
  lucide.createIcons();
});

function initClock() {
  function update() {
    const now = new Date();
    const opts = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' };
    const el = document.getElementById('current-clock');
    if (el) el.textContent = now.toLocaleDateString('id-ID', opts) + ' WIB';
  }
  update();
  setInterval(update, 1000);
}

function initDatesAndIds() {
  const today = new Date().toISOString().split('T')[0];
  const randKasir = Math.floor(1000 + Math.random() * 9000);
  const randAudit = Math.floor(1000 + Math.random() * 9000);

  const kasirId = `KSR-${today.replace(/-/g, '')}-${randKasir}`;
  const auditId = `AUD-${today.replace(/-/g, '')}-${randAudit}`;

  state.kasirData.id = kasirId;
  state.kasirData.tanggal = today;
  state.auditData.id = auditId;
  state.auditData.tanggal = today;

  document.getElementById('kasir-report-id').textContent = `ID: ${kasirId}`;
  document.getElementById('kasir-tanggal').value = today;
  document.getElementById('audit-report-id').textContent = `ID: ${auditId}`;
  document.getElementById('audit-tanggal').value = today;
}

// ==========================================
// NAVIGATION & TABS
// ==========================================
function switchTab(tabId) {
  state.currentTab = tabId;

  // Tabs UI
  const tabs = ['kasir', 'audit', 'rekap'];
  tabs.forEach(t => {
    const btn = document.getElementById(`tab-${t}`);
    const panel = document.getElementById(`panel-${t}`);
    if (t === tabId) {
      btn.className = 'flex items-center space-x-2 py-3 px-4 text-sm font-semibold border-b-2 border-emerald-600 text-emerald-700 whitespace-nowrap transition-colors';
      panel.classList.remove('hidden');
    } else {
      btn.className = 'flex items-center space-x-2 py-3 px-4 text-sm font-semibold border-b-2 border-transparent text-slate-500 hover:text-slate-800 whitespace-nowrap transition-colors';
      panel.classList.add('hidden');
    }
  });

  if (tabId === 'rekap') {
    updateRekapView();
  }
  lucide.createIcons();
}

function switchRekapSubTab(sub) {
  state.rekapSubTab = sub;
  const btnK = document.getElementById('subtab-rekap-kasir');
  const btnA = document.getElementById('subtab-rekap-audit');
  const viewK = document.getElementById('rekap-view-kasir');
  const viewA = document.getElementById('rekap-view-audit');

  if (sub === 'kasir') {
    btnK.className = 'px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300';
    btnA.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200';
    viewK.classList.remove('hidden');
    viewA.classList.add('hidden');
  } else {
    btnA.className = 'px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-100 text-teal-800 border border-teal-300';
    btnK.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200';
    viewA.classList.remove('hidden');
    viewK.classList.add('hidden');
  }
  lucide.createIcons();
}

// ==========================================
// HELPERS (FORMAT CURRENCY, NUMBERS)
// ==========================================
function formatRp(val) {
  const num = Number(val) || 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

function parseRp(str) {
  if (typeof str === 'number') return str;
  if (!str) return 0;
  const clean = str.replace(/[^\d.-]/g, '');
  return parseFloat(clean) || 0;
}

// ==========================================
// TAB 1: LAPORAN CLOSING KASIR
// ==========================================
function renderPaymentTable() {
  const tbody = document.getElementById('payment-table-body');
  tbody.innerHTML = '';

  PAYMENT_METHODS.forEach(pm => {
    const data = state.kasirData.payments[pm.id] || { pos: '', actual: '', diff: 0, notes: '' };
    const hasPhoto = !!state.kasirData.photos[pm.id];

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition-colors payment-row';
    tr.id = `row-${pm.id}`;

    tr.innerHTML = `
      <td class="py-3 px-3">
        <div class="flex items-center space-x-2">
          <span class="font-semibold text-slate-800 text-xs sm:text-sm">${pm.name}</span>
          ${pm.isEdc ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-200">EDC</span>' : ''}
        </div>
      </td>
      <td class="py-3 px-3">
        <input type="number" id="pos-${pm.id}" value="${data.pos}" placeholder="0" 
          oninput="onPaymentValueChange('${pm.id}')"
          class="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-right focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none">
      </td>
      <td class="py-3 px-3">
        <input type="number" id="act-${pm.id}" value="${data.actual}" placeholder="0" 
          oninput="onPaymentValueChange('${pm.id}')"
          class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-right font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none">
      </td>
      <td class="py-3 px-3 text-right">
        <span id="diff-${pm.id}" class="font-mono text-xs font-bold diff-zero">${formatRp(data.diff)}</span>
      </td>
      <td class="py-3 px-3">
        <input type="text" id="note-${pm.id}" value="${data.notes}" placeholder="Wajib diisi jika ada selisih" 
          oninput="onPaymentNotesChange('${pm.id}')"
          class="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none">
      </td>
      <td class="py-3 px-3">
        ${pm.isEdc ? `
          <div class="flex items-center space-x-1.5" id="photo-box-${pm.id}">
            ${hasPhoto ? `
              <div class="relative group cursor-pointer" onclick="viewPhotoModal('${state.kasirData.photos[pm.id]}', 'Struk Settlement ${pm.name}')">
                <img src="${state.kasirData.photos[pm.id]}" class="w-10 h-10 rounded-lg object-cover border border-emerald-500 shadow-xs">
                <span class="absolute -top-1 -right-1 bg-emerald-600 text-white rounded-full p-0.5"><i data-lucide="check" class="w-2.5 h-2.5"></i></span>
              </div>
              <button type="button" onclick="removeEdcPhoto('${pm.id}')" class="text-rose-500 hover:text-rose-700 text-xs p-1" title="Hapus Foto">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            ` : `
              <button type="button" onclick="triggerEdcPhotoUpload('${pm.id}')" class="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700 transition">
                <i data-lucide="camera" class="w-3 h-3 text-slate-500"></i>
                <span>Foto Struk</span>
              </button>
              <input type="file" id="photo-input-${pm.id}" accept="image/*" capture="environment" class="hidden" onchange="handleEdcPhotoUpload('${pm.id}', this)">
            `}
          </div>
        ` : `
          <span class="text-[11px] text-slate-400 italic">Non-EDC (N/A)</span>
        `}
      </td>
    `;
    tbody.appendChild(tr);
  });

  recalculateKasirTotals();
}

function onPaymentValueChange(pmId) {
  const posVal = parseFloat(document.getElementById(`pos-${pmId}`).value) || 0;
  const actVal = parseFloat(document.getElementById(`act-${pmId}`).value) || 0;
  const diffVal = actVal - posVal;

  if (!state.kasirData.payments[pmId]) {
    state.kasirData.payments[pmId] = {};
  }
  state.kasirData.payments[pmId].pos = posVal;
  state.kasirData.payments[pmId].actual = actVal;
  state.kasirData.payments[pmId].diff = diffVal;

  const diffEl = document.getElementById(`diff-${pmId}`);
  diffEl.textContent = formatRp(diffVal);

  if (diffVal < 0) {
    diffEl.className = 'font-mono text-xs font-bold diff-negative';
    highlightRequiredNote(pmId, true);
  } else if (diffVal > 0) {
    diffEl.className = 'font-mono text-xs font-bold diff-positive';
    highlightRequiredNote(pmId, true);
  } else {
    diffEl.className = 'font-mono text-xs font-semibold diff-zero';
    highlightRequiredNote(pmId, false);
  }

  recalculateKasirTotals();
  saveKasirDraft(false);
}

function onPaymentNotesChange(pmId) {
  const note = document.getElementById(`note-${pmId}`).value;
  if (!state.kasirData.payments[pmId]) state.kasirData.payments[pmId] = {};
  state.kasirData.payments[pmId].notes = note;
  saveKasirDraft(false);
}

function highlightRequiredNote(pmId, isRequired) {
  const noteEl = document.getElementById(`note-${pmId}`);
  if (isRequired && !noteEl.value.trim()) {
    noteEl.classList.add('border-amber-400', 'bg-amber-50/50');
  } else {
    noteEl.classList.remove('border-amber-400', 'bg-amber-50/50');
  }
}

function recalculateKasirTotals() {
  let totalPos = 0;
  let totalAct = 0;
  let totalDiff = 0;

  PAYMENT_METHODS.forEach(pm => {
    const data = state.kasirData.payments[pm.id] || {};
    totalPos += Number(data.pos) || 0;
    totalAct += Number(data.actual) || 0;
  });

  totalDiff = totalAct - totalPos;

  document.getElementById('total-pos-val').textContent = formatRp(totalPos);
  document.getElementById('total-actual-val').textContent = formatRp(totalAct);
  
  const diffEl = document.getElementById('total-diff-val');
  diffEl.textContent = formatRp(totalDiff);
  if (totalDiff < 0) {
    diffEl.className = 'py-3 px-3 text-right font-mono diff-negative';
  } else if (totalDiff > 0) {
    diffEl.className = 'py-3 px-3 text-right font-mono diff-positive';
  } else {
    diffEl.className = 'py-3 px-3 text-right font-mono diff-zero';
  }

  const miniDiff = document.getElementById('kasir-total-selisih');
  miniDiff.textContent = formatRp(totalDiff);
  miniDiff.className = totalDiff < 0 ? 'font-bold text-rose-600 text-sm font-mono' : (totalDiff > 0 ? 'font-bold text-emerald-600 text-sm font-mono' : 'font-bold text-slate-800 text-sm font-mono');
}

// Handle EDC Photo Upload
function triggerEdcPhotoUpload(pmId) {
  const input = document.getElementById(`photo-input-${pmId}`);
  if (input) input.click();
}

function handleEdcPhotoUpload(pmId, input) {
  if (input.files && input.files[0]) {
    compressImage(input.files[0], (base64) => {
      state.kasirData.photos[pmId] = base64;
      renderPaymentTable();
      saveKasirDraft(false);
      showToast(`Foto settlement ${pmId.toUpperCase()} berhasil diupload`, 'success');
    });
  }
}

function removeEdcPhoto(pmId) {
  delete state.kasirData.photos[pmId];
  renderPaymentTable();
  saveKasirDraft(false);
}

// BAP (Berita Acara Peristiwa - Salah Tipe Payment)
function renderBapTable() {
  const container = document.getElementById('bap-container');
  const emptyState = document.getElementById('bap-empty-state');
  const summary = document.getElementById('bap-summary');

  container.innerHTML = '';

  if (state.kasirData.bapList.length === 0) {
    emptyState.classList.remove('hidden');
    summary.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  summary.classList.remove('hidden');

  let totalBap = 0;

  state.kasirData.bapList.forEach((bap, idx) => {
    totalBap += Number(bap.nominal) || 0;
    const item = document.createElement('div');
    item.className = 'p-3.5 bg-amber-50/50 rounded-xl border border-amber-200/80 space-y-3';
    item.innerHTML = `
      <div class="flex items-center justify-between text-xs pb-2 border-b border-amber-200/50">
        <span class="font-bold text-amber-900 flex items-center space-x-1">
          <i data-lucide="tag" class="w-3.5 h-3.5 text-amber-600 mr-1"></i>
          Kasus BAP #${idx + 1}
        </span>
        <button type="button" onclick="removeBapRow(${idx})" class="text-rose-600 hover:text-rose-800 text-xs font-semibold flex items-center space-x-1">
          <i data-lucide="trash-2" class="w-3 h-3"></i>
          <span>Hapus</span>
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <label class="block font-semibold text-rose-700 mb-1">Yang Salah (POS)</label>
          <select onchange="updateBapField(${idx}, 'tipeSalah', this.value)" class="w-full px-2 py-1.5 bg-white border border-rose-200 rounded-lg text-xs font-medium">
            <option value="">Pilih Tipe POS Salah</option>
            ${PAYMENT_METHODS.map(m => `<option value="${m.id}" ${bap.tipeSalah === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
          </select>
        </div>

        <div>
          <label class="block font-semibold text-emerald-700 mb-1">Seharusnya (Aktual)</label>
          <select onchange="updateBapField(${idx}, 'tipeBenar', this.value)" class="w-full px-2 py-1.5 bg-white border border-emerald-200 rounded-lg text-xs font-medium">
            <option value="">Pilih Tipe Seharusnya</option>
            ${PAYMENT_METHODS.map(m => `<option value="${m.id}" ${bap.tipeBenar === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
          </select>
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">Nominal Transaksi (Rp)</label>
          <input type="number" value="${bap.nominal || ''}" placeholder="0" 
            oninput="updateBapField(${idx}, 'nominal', this.value)"
            class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800">
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">No. Order / Penjelasan</label>
          <input type="text" value="${bap.keterangan || ''}" placeholder="Contoh: Order #12, kasir salah klik EDC" 
            oninput="updateBapField(${idx}, 'keterangan', this.value)"
            class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs">
        </div>
      </div>
    `;
    container.appendChild(item);
  });

  document.getElementById('bap-total-amount').textContent = formatRp(totalBap);
  lucide.createIcons();
}

function addBapRow() {
  state.kasirData.bapList.push({
    tipeSalah: '',
    tipeBenar: '',
    nominal: '',
    keterangan: ''
  });
  renderBapTable();
  saveKasirDraft(false);
}

function removeBapRow(idx) {
  state.kasirData.bapList.splice(idx, 1);
  renderBapTable();
  saveKasirDraft(false);
}

function updateBapField(idx, field, val) {
  if (state.kasirData.bapList[idx]) {
    state.kasirData.bapList[idx][field] = val;
    if (field === 'nominal') {
      let totalBap = 0;
      state.kasirData.bapList.forEach(b => totalBap += Number(b.nominal) || 0);
      document.getElementById('bap-total-amount').textContent = formatRp(totalBap);
    }
    saveKasirDraft(false);
  }
}

// SUBMIT & VALIDATION: KASIR
function validateKasirForm() {
  const errors = [];
  const namaKasir = document.getElementById('kasir-nama').value.trim();
  const namaSpv = document.getElementById('kasir-spv').value.trim();
  const spvPin = document.getElementById('spv-pin').value.trim();

  if (!namaKasir) errors.push('Nama Kasir On-Duty wajib diisi.');
  if (!namaSpv) errors.push('Nama Supervisor Outlet wajib diisi.');
  if (!spvPin || spvPin.length < 4) errors.push('PIN Otorisasi Supervisor (minimal 4 digit) wajib diisi.');

  // Validate Selisih Notes
  PAYMENT_METHODS.forEach(pm => {
    const data = state.kasirData.payments[pm.id] || {};
    const diff = Number(data.diff) || 0;
    const note = (data.notes || '').trim();

    if (diff !== 0 && !note) {
      errors.push(`Keterangan selisih untuk ${pm.name} wajib diisi karena ada selisih (${formatRp(diff)}).`);
    }

    // Validate EDC Photo requirement
    if (pm.isEdc) {
      const posVal = Number(data.pos) || 0;
      const actVal = Number(data.actual) || 0;
      const hasValue = posVal > 0 || actVal > 0;
      const hasPhoto = !!state.kasirData.photos[pm.id];

      if (hasValue && !hasPhoto) {
        errors.push(`Foto struk settlement wajib diupload untuk ${pm.name} karena ada transaksi EDC.`);
      }
    }
  });

  return errors;
}

function submitKasirReport() {
  const errors = validateKasirForm();
  const errorBox = document.getElementById('kasir-validation-error');
  const errorList = document.getElementById('kasir-error-list');

  if (errors.length > 0) {
    errorList.innerHTML = errors.map(e => `<li>${e}</li>`).join('');
    errorBox.classList.remove('hidden');
    errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('Harap lengkapi semua data wajib sebelum submit', 'error');
    return;
  }

  errorBox.classList.add('hidden');

  // Prepare submission record
  const record = {
    id: state.kasirData.id,
    type: 'kasir_closing',
    outlet: document.getElementById('kasir-outlet').value,
    tanggal: document.getElementById('kasir-tanggal').value,
    namaKasir: document.getElementById('kasir-nama').value,
    namaSpv: document.getElementById('kasir-spv').value,
    spvApprovalStatus: document.getElementById('spv-approval-status').value,
    spvNotes: document.getElementById('spv-notes').value,
    kasirNotes: document.getElementById('kasir-notes').value,
    payments: JSON.parse(JSON.stringify(state.kasirData.payments)),
    photos: JSON.parse(JSON.stringify(state.kasirData.photos)),
    bapList: JSON.parse(JSON.stringify(state.kasirData.bapList)),
    totalPos: parseRp(document.getElementById('total-pos-val').textContent),
    totalActual: parseRp(document.getElementById('total-actual-val').textContent),
    totalDiff: parseRp(document.getElementById('total-diff-val').textContent),
    timestamp: new Date().toISOString()
  };

  state.submittedKasir.unshift(record);
  localStorage.setItem('submitted_kasir_reports', JSON.stringify(state.submittedKasir));
  localStorage.removeItem('draft_kasir_report');

  showToast('Laporan Closing Kasir Berhasil Disubmit ke HO!', 'success');
  
  // Reset for next day / refresh
  setTimeout(() => {
    alert(`Sukses! Laporan Closing Kasir ${record.id} telah diserahkan & terkunci. Rekap sudah masuk ke database HO Accounting.`);
    window.location.reload();
  }, 800);
}

function saveKasirDraft(manual = false) {
  state.kasirData.outlet = document.getElementById('kasir-outlet').value;
  state.kasirData.tanggal = document.getElementById('kasir-tanggal').value;
  state.kasirData.namaKasir = document.getElementById('kasir-nama').value;
  state.kasirData.namaSpv = document.getElementById('kasir-spv').value;
  state.kasirData.kasirNotes = document.getElementById('kasir-notes').value;
  state.kasirData.spvNotes = document.getElementById('spv-notes').value;

  localStorage.setItem('draft_kasir_report', JSON.stringify(state.kasirData));
  
  const ind = document.getElementById('draft-text');
  if (ind) ind.textContent = 'Draft Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (manual) {
    showToast('Draft laporan closing kasir berhasil disimpan di perangkat.', 'success');
  }
}


// ==========================================
// TAB 2: AUDIT PROSES & BAHAN BAKU / WIP
// ==========================================
function renderAuditMenuList() {
  const container = document.getElementById('audit-menu-list');
  container.innerHTML = '';

  state.auditData.menuList.forEach((m, idx) => {
    const row = document.createElement('div');
    row.className = 'flex items-center space-x-2 text-xs';
    row.innerHTML = `
      <input type="text" value="${m.nama}" placeholder="Nama Menu (cth: Nasi Bakar Ayam Pedas)" 
        oninput="updateAuditMenu(${idx}, 'nama', this.value)"
        class="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none">
      <div class="relative w-28">
        <input type="number" value="${m.porsi}" placeholder="75" 
          oninput="updateAuditMenu(${idx}, 'porsi', this.value)"
          class="w-full pl-2.5 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right font-mono focus:bg-white focus:ring-2 focus:ring-teal-500 focus:outline-none">
        <span class="absolute right-2 top-1.5 text-[10px] text-slate-400 font-bold">gr</span>
      </div>
      <button type="button" onclick="removeAuditMenuRow(${idx})" class="p-1 text-slate-400 hover:text-rose-600 transition">
        <i data-lucide="trash-2" class="w-4 h-4"></i>
      </button>
    `;
    container.appendChild(row);
  });
  lucide.createIcons();
}

function addAuditMenuRow() {
  state.auditData.menuList.push({ nama: '', porsi: 75 });
  renderAuditMenuList();
  saveAuditDraft(false);
}

function removeAuditMenuRow(idx) {
  state.auditData.menuList.splice(idx, 1);
  renderAuditMenuList();
  saveAuditDraft(false);
}

function updateAuditMenu(idx, field, val) {
  if (state.auditData.menuList[idx]) {
    state.auditData.menuList[idx][field] = field === 'porsi' ? (parseFloat(val) || 0) : val;
    saveAuditDraft(false);
  }
}

// Additive Ingredients (Tahap 3)
function renderAdditiveList() {
  const container = document.getElementById('additive-list');
  container.innerHTML = '';

  state.auditData.additives.forEach((add, idx) => {
    const row = document.createElement('div');
    row.className = 'p-2.5 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2 items-center text-xs';
    row.innerHTML = `
      <div>
        <input type="text" value="${add.nama}" placeholder="Nama Bahan (Bumbu/Minyak/Air)" 
          oninput="updateAdditive(${idx}, 'nama', this.value)"
          class="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none">
      </div>
      <div class="relative">
        <input type="number" step="0.1" value="${add.berat || ''}" placeholder="Berat / Volume" 
          oninput="updateAdditive(${idx}, 'berat', this.value)"
          class="w-full pl-2.5 pr-8 py-1.5 bg-white border border-slate-200 rounded-lg text-right font-mono font-bold focus:ring-2 focus:ring-teal-500 focus:outline-none">
        <span class="absolute right-2 top-1.5 text-[10px] text-slate-400 font-bold">gr</span>
      </div>
      <div class="flex items-center justify-between space-x-2">
        <button type="button" onclick="triggerPhotoUpload('additive-photo-${idx}')" class="px-2 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg text-[11px] font-semibold text-slate-600 flex items-center space-x-1">
          <i data-lucide="camera" class="w-3 h-3 text-slate-500"></i>
          <span>${add.photo ? '✓ Ganti Foto' : '+ Foto Bahan'}</span>
        </button>
        <input type="file" id="additive-photo-${idx}" accept="image/*" capture="environment" class="hidden" onchange="handleAdditivePhoto(${idx}, this)">
        <button type="button" onclick="removeAdditiveRow(${idx})" class="text-rose-500 hover:text-rose-700 p-1">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    `;
    container.appendChild(row);
  });
  calculateAuditProcess();
  lucide.createIcons();
}

function addAdditiveRow() {
  state.auditData.additives.push({ nama: '', berat: '', photo: null });
  renderAdditiveList();
  saveAuditDraft(false);
}

function removeAdditiveRow(idx) {
  state.auditData.additives.splice(idx, 1);
  renderAdditiveList();
  saveAuditDraft(false);
}

function updateAdditive(idx, field, val) {
  if (state.auditData.additives[idx]) {
    state.auditData.additives[idx][field] = field === 'berat' ? (parseFloat(val) || 0) : val;
    calculateAuditProcess();
    saveAuditDraft(false);
  }
}

function handleAdditivePhoto(idx, input) {
  if (input.files && input.files[0]) {
    compressImage(input.files[0], (base64) => {
      state.auditData.additives[idx].photo = base64;
      renderAdditiveList();
      showToast('Foto bahan tambahan berhasil diupload', 'success');
      saveAuditDraft(false);
    });
  }
}

// Step Mandatory Toggles
function updateStepMandatory(step) {
  const toggle = document.getElementById(`toggle-mandatory-${step}`);
  const isChecked = toggle ? toggle.checked : true;
  
  if (step === 'additive') {
    state.auditData.additiveMandatory = isChecked;
  } else {
    state.auditData[step].mandatory = isChecked;
  }

  // Update star indicators
  const card = document.getElementById(`card-step-${step}`);
  if (card) {
    const star = card.querySelector('.photo-req-star');
    if (star) star.style.display = isChecked ? 'inline' : 'none';
  }

  saveAuditDraft(false);
}

// Audit Step Photo Upload
function triggerPhotoUpload(inputId) {
  const input = document.getElementById(inputId);
  if (input) input.click();
}

function handleStepPhoto(step, input) {
  if (input.files && input.files[0]) {
    compressImage(input.files[0], (base64) => {
      state.auditData[step].photo = base64;
      renderStepPhotoPreview(step, base64);
      showToast(`Foto tahap ${step.toUpperCase()} berhasil diambil`, 'success');
      saveAuditDraft(false);
    });
  }
}

function renderStepPhotoPreview(step, base64) {
  const box = document.getElementById(`preview-${step}`);
  if (!box) return;

  const timestamp = new Date().toLocaleTimeString('id-ID');
  box.className = 'photo-preview-active';
  box.onclick = () => viewPhotoModal(base64, `Tahap Audit: ${step.toUpperCase()}`);
  box.innerHTML = `
    <img src="${base64}" class="photo-preview-img">
    <div class="photo-preview-overlay">
      <div class="photo-watermark">
        <i data-lucide="map-pin" class="w-2.5 h-2.5"></i>
        <span>Semarang • ${timestamp}</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-[10px] bg-black/60 px-1.5 py-0.5 rounded text-white font-mono">Angka Valid</span>
        <button type="button" onclick="event.stopPropagation(); removeStepPhoto('${step}')" class="photo-action-btn">
          Hapus
        </button>
      </div>
    </div>
  `;
  lucide.createIcons();
}

function removeStepPhoto(step) {
  state.auditData[step].photo = null;
  const box = document.getElementById(`preview-${step}`);
  if (!box) return;

  box.className = 'border-2 border-dashed border-slate-300 hover:border-teal-400 rounded-xl p-3 text-center cursor-pointer transition bg-slate-50/50 flex flex-col items-center justify-center min-h-[90px]';
  box.onclick = () => triggerPhotoUpload(`photo-input-${step}`);
  box.innerHTML = `
    <i data-lucide="camera" class="w-6 h-6 text-slate-400 mb-1"></i>
    <span class="text-xs text-slate-600 font-medium">Klik untuk ambil foto / upload</span>
  `;
  lucide.createIcons();
  saveAuditDraft(false);
}

// Audit Real-time Mathematical Calculations
function calculateAuditProcess() {
  const frozen = parseFloat(document.getElementById('audit-berat-frozen').value) || 0;
  const thawing = parseFloat(document.getElementById('audit-berat-thawing').value) || 0;
  const cooked = parseFloat(document.getElementById('audit-berat-masak').value) || 0;
  const sopPorsi = parseFloat(document.getElementById('audit-porsi-sop').value) || 75;
  const actPorsi = parseFloat(document.getElementById('audit-porsi-aktual').value) || 0;

  // Additives sum
  let sumAdditives = 0;
  state.auditData.additives.forEach(a => sumAdditives += Number(a.berat) || 0);
  const totalPreCook = thawing + sumAdditives;
  document.getElementById('metric-total-pre-cook').textContent = totalPreCook.toFixed(1) + ' gr';

  // 1. Thawing Loss
  let thawingDiff = 0;
  let thawingPct = 0;
  if (frozen > 0 && thawing > 0) {
    thawingDiff = frozen - thawing;
    thawingPct = (thawingDiff / frozen) * 100;
  }
  document.getElementById('metric-thawing-diff').textContent = thawingDiff.toFixed(1) + ' gr';
  document.getElementById('metric-thawing-pct').textContent = `(${thawingPct.toFixed(1)}% susut)`;
  document.getElementById('sum-thawing-loss').textContent = `${thawingDiff.toFixed(1)} gr (${thawingPct.toFixed(1)}%)`;

  // 2. Cooking Yield & Shrinkage
  let cookYieldPct = 0;
  let cookShrinkPct = 0;
  let cookDiff = 0;
  const baseCookWeight = totalPreCook > 0 ? totalPreCook : thawing;

  if (baseCookWeight > 0 && cooked > 0) {
    cookYieldPct = (cooked / baseCookWeight) * 100;
    cookDiff = baseCookWeight - cooked;
    cookShrinkPct = (cookDiff / baseCookWeight) * 100;
  }
  document.getElementById('metric-cooking-yield').textContent = `Yield: ${cookYieldPct.toFixed(1)}%`;
  document.getElementById('metric-cooking-shrink').textContent = `Susut: ${cookShrinkPct.toFixed(1)}%`;
  document.getElementById('sum-cooking-loss').textContent = `${cookDiff.toFixed(1)} gr (${cookShrinkPct.toFixed(1)}%)`;

  // 3. Final Overall Yield (from Frozen)
  let finalYieldPct = 0;
  if (frozen > 0 && cooked > 0) {
    finalYieldPct = (cooked / frozen) * 100;
  }
  document.getElementById('sum-final-yield').textContent = `${finalYieldPct.toFixed(1)}%`;

  // 4. Estimated Portions
  let estPortions = 0;
  if (cooked > 0 && sopPorsi > 0) {
    estPortions = Math.floor(cooked / sopPorsi);
  }
  document.getElementById('sum-estimated-portions').textContent = `${estPortions} Porsi (@${sopPorsi}g)`;

  // 5. Serving Portion Variance
  let porsiDiff = 0;
  let porsiDiffPct = 0;
  if (actPorsi > 0 && sopPorsi > 0) {
    porsiDiff = actPorsi - sopPorsi;
    porsiDiffPct = (porsiDiff / sopPorsi) * 100;
  }
  const varBox = document.getElementById('metric-porsi-variance');
  const sign = porsiDiff > 0 ? '+' : '';
  varBox.innerHTML = `
    <span class="${porsiDiff > 2 ? 'text-amber-600' : (porsiDiff < -2 ? 'text-rose-600' : 'text-slate-800')}">${sign}${porsiDiff.toFixed(1)} gr</span>
    <span class="text-[10px] font-semibold text-slate-500">(${sign}${porsiDiffPct.toFixed(1)}%)</span>
  `;

  saveAuditDraft(false);
}

// SUBMIT & VALIDATION: AUDIT
function validateAuditForm() {
  const errors = [];
  const auditor = document.getElementById('audit-auditor').value.trim();
  const bahan = document.getElementById('audit-bahan-nama').value.trim();
  const frozen = parseFloat(document.getElementById('audit-berat-frozen').value);
  const thawing = parseFloat(document.getElementById('audit-berat-thawing').value);
  const cooked = parseFloat(document.getElementById('audit-berat-masak').value);
  const actPorsi = parseFloat(document.getElementById('audit-porsi-aktual').value);

  if (!auditor) errors.push('Nama Auditor HO wajib diisi.');
  if (!bahan) errors.push('Nama Bahan Baku / WIP yang diaudit wajib diisi.');
  if (isNaN(frozen) || frozen <= 0) errors.push('Berat Frozen wajib diisi.');
  if (isNaN(thawing) || thawing <= 0) errors.push('Berat Setelah Thawing wajib diisi.');
  if (isNaN(cooked) || cooked <= 0) errors.push('Berat After Masak wajib diisi.');
  if (isNaN(actPorsi) || actPorsi <= 0) errors.push('Sampel Berat Serving Aktual wajib diisi.');

  // Validate Mandatory Photos
  if (state.auditData.frozen.mandatory && !state.auditData.frozen.photo) {
    errors.push('Foto Tahap 1 (Frozen di timbangan) wajib diambil.');
  }
  if (state.auditData.thawing.mandatory && !state.auditData.thawing.photo) {
    errors.push('Foto Tahap 2 (Setelah Thawing di timbangan) wajib diambil.');
  }
  if (state.auditData.cook.mandatory && !state.auditData.cook.photo) {
    errors.push('Foto Tahap 4 (After Masak di timbangan) wajib diambil.');
  }
  if (state.auditData.utensil.mandatory && !state.auditData.utensil.photo) {
    errors.push('Foto Tahap 5 (Utensil/Alat Serving) wajib diambil.');
  }
  if (state.auditData.serving.mandatory && !state.auditData.serving.photo) {
    errors.push('Foto Tahap 6 (Porsi Serving di timbangan) wajib diambil.');
  }

  return errors;
}

function submitAuditReport() {
  const errors = validateAuditForm();
  const errorBox = document.getElementById('audit-validation-error');
  const errorList = document.getElementById('audit-error-list');

  if (errors.length > 0) {
    errorList.innerHTML = errors.map(e => `<li>${e}</li>`).join('');
    errorBox.classList.remove('hidden');
    errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast('Harap lengkapi semua checklist audit & foto wajib', 'error');
    return;
  }

  errorBox.classList.add('hidden');

  const record = {
    id: state.auditData.id,
    type: 'audit_bahan_wip',
    outlet: document.getElementById('audit-outlet').value,
    tanggal: document.getElementById('audit-tanggal').value,
    auditor: document.getElementById('audit-auditor').value,
    saksi: document.getElementById('audit-saksi').value,
    bahanNama: document.getElementById('audit-bahan-nama').value,
    satuan: document.getElementById('audit-satuan').value,
    menuList: JSON.parse(JSON.stringify(state.auditData.menuList)),
    beratFrozen: parseFloat(document.getElementById('audit-berat-frozen').value) || 0,
    beratThawing: parseFloat(document.getElementById('audit-berat-thawing').value) || 0,
    suhuThawing: parseFloat(document.getElementById('audit-suhu-thawing').value) || 0,
    durasiThawing: parseFloat(document.getElementById('audit-durasi-thawing').value) || 0,
    additives: JSON.parse(JSON.stringify(state.auditData.additives)),
    beratMasak: parseFloat(document.getElementById('audit-berat-masak').value) || 0,
    suhuMasak: parseFloat(document.getElementById('audit-suhu-masak').value) || 0,
    durasiMasak: parseFloat(document.getElementById('audit-durasi-masak').value) || 0,
    utensilNama: document.getElementById('audit-utensil-nama').value,
    porsiSop: parseFloat(document.getElementById('audit-porsi-sop').value) || 75,
    porsiAktual: parseFloat(document.getElementById('audit-porsi-aktual').value) || 0,
    photos: {
      frozen: state.auditData.frozen.photo,
      thawing: state.auditData.thawing.photo,
      cook: state.auditData.cook.photo,
      utensil: state.auditData.utensil.photo,
      serving: state.auditData.serving.photo
    },
    hoNotes: document.getElementById('audit-ho-notes').value,
    timestamp: new Date().toISOString()
  };

  state.submittedAudit.unshift(record);
  localStorage.setItem('submitted_audit_reports', JSON.stringify(state.submittedAudit));
  localStorage.removeItem('draft_audit_report');

  showToast('Laporan Audit Berhasil Disubmit ke HO!', 'success');
  
  setTimeout(() => {
    alert(`Sukses! Laporan Audit Lapangan ${record.id} (${record.bahanNama}) telah tersimpan dan siap disinkronkan ke Google Sheets HO.`);
    window.location.reload();
  }, 800);
}

function saveAuditDraft(manual = false) {
  state.auditData.outlet = document.getElementById('audit-outlet').value;
  state.auditData.tanggal = document.getElementById('audit-tanggal').value;
  state.auditData.auditor = document.getElementById('audit-auditor').value;
  state.auditData.saksi = document.getElementById('audit-saksi').value;
  state.auditData.bahanNama = document.getElementById('audit-bahan-nama').value;
  state.auditData.satuan = document.getElementById('audit-satuan').value;
  state.auditData.frozen.berat = document.getElementById('audit-berat-frozen').value;
  state.auditData.thawing.berat = document.getElementById('audit-berat-thawing').value;
  state.auditData.thawing.suhu = document.getElementById('audit-suhu-thawing').value;
  state.auditData.thawing.durasi = document.getElementById('audit-durasi-thawing').value;
  state.auditData.cook.berat = document.getElementById('audit-berat-masak').value;
  state.auditData.cook.suhu = document.getElementById('audit-suhu-masak').value;
  state.auditData.cook.durasi = document.getElementById('audit-durasi-masak').value;
  state.auditData.utensil.nama = document.getElementById('audit-utensil-nama').value;
  state.auditData.serving.porsiSop = document.getElementById('audit-porsi-sop').value;
  state.auditData.serving.porsiAktual = document.getElementById('audit-porsi-aktual').value;
  state.auditData.hoNotes = document.getElementById('audit-ho-notes').value;

  localStorage.setItem('draft_audit_report', JSON.stringify(state.auditData));
  
  const ind = document.getElementById('draft-text');
  if (ind) ind.textContent = 'Draft Audit Disimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (manual) {
    showToast('Draft audit bahan baku berhasil disimpan di perangkat.', 'success');
  }
}


// ==========================================
// TAB 3: REKAP HO ACCOUNTING & SYNC
// ==========================================
function loadSubmittedData() {
  const k = localStorage.getItem('submitted_kasir_reports');
  const a = localStorage.getItem('submitted_audit_reports');

  if (k) state.submittedKasir = JSON.parse(k);
  if (a) state.submittedAudit = JSON.parse(a);
}

function updateRekapView() {
  // Update Counts
  document.getElementById('rekap-count-kasir').textContent = state.submittedKasir.length;
  document.getElementById('rekap-count-audit').textContent = state.submittedAudit.length;

  // Render Kasir Table
  const tbodyK = document.getElementById('rekap-tbody-kasir');
  const emptyK = document.getElementById('rekap-empty-kasir');
  tbodyK.innerHTML = '';

  if (state.submittedKasir.length === 0) {
    emptyK.classList.remove('hidden');
  } else {
    emptyK.classList.add('hidden');
    state.submittedKasir.forEach((item, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-2.5 px-3">
          <div class="font-bold text-slate-800">${item.tanggal}</div>
          <div class="text-[10px] text-slate-400 font-mono">${item.id}</div>
        </td>
        <td class="py-2.5 px-3">
          <div class="font-medium text-slate-700">${item.namaKasir}</div>
          <div class="text-[10px] text-slate-400">SPV: ${item.namaSpv}</div>
        </td>
        <td class="py-2.5 px-3 font-mono text-slate-700">${formatRp(item.totalPos)}</td>
        <td class="py-2.5 px-3 font-mono text-slate-900 font-semibold">${formatRp(item.totalActual)}</td>
        <td class="py-2.5 px-3 font-mono ${item.totalDiff < 0 ? 'text-rose-600 font-bold' : (item.totalDiff > 0 ? 'text-emerald-600 font-bold' : 'text-slate-600')}">
          ${formatRp(item.totalDiff)}
        </td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded-full ${item.bapList.length > 0 ? 'bg-amber-100 text-amber-800 font-bold' : 'bg-slate-100 text-slate-500'}">
            ${item.bapList.length} Kasus
          </span>
        </td>
        <td class="py-2.5 px-3">
          <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
            ${item.spvApprovalStatus}
          </span>
        </td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="downloadSingleReportJson('kasir', ${idx})" class="p-1 hover:text-emerald-700 text-slate-400" title="Unduh JSON">
            <i data-lucide="download" class="w-4 h-4"></i>
          </button>
        </td>
      `;
      tbodyK.appendChild(tr);
    });
  }

  // Render Audit Table
  const tbodyA = document.getElementById('rekap-tbody-audit');
  const emptyA = document.getElementById('rekap-empty-audit');
  tbodyA.innerHTML = '';

  if (state.submittedAudit.length === 0) {
    emptyA.classList.remove('hidden');
  } else {
    emptyA.classList.add('hidden');
    state.submittedAudit.forEach((item, idx) => {
      const susutThawing = item.beratFrozen > 0 ? ((item.beratFrozen - item.beratThawing) / item.beratFrozen * 100).toFixed(1) : 0;
      const yieldMasak = item.beratThawing > 0 ? (item.beratMasak / item.beratThawing * 100).toFixed(1) : 0;
      const devPorsi = (item.porsiAktual - item.porsiSop).toFixed(1);

      const tr = document.createElement('tr');
      tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';
      tr.innerHTML = `
        <td class="py-2.5 px-3">
          <div class="font-bold text-slate-800">${item.tanggal}</div>
          <div class="text-[10px] text-slate-400 font-mono">${item.id}</div>
        </td>
        <td class="py-2.5 px-3 font-semibold text-teal-800">${item.bahanNama}</td>
        <td class="py-2.5 px-3">
          <div class="font-medium text-slate-700">${item.auditor}</div>
          <div class="text-[10px] text-slate-400">Saksi: ${item.saksi}</div>
        </td>
        <td class="py-2.5 px-3 font-mono">${item.beratFrozen} gr</td>
        <td class="py-2.5 px-3 font-mono text-amber-700 font-bold">${susutThawing}%</td>
        <td class="py-2.5 px-3 font-mono text-teal-700 font-bold">${yieldMasak}%</td>
        <td class="py-2.5 px-3 font-mono ${Math.abs(devPorsi) > 2 ? 'text-rose-600 font-bold' : 'text-slate-700'}">
          ${devPorsi > 0 ? '+' : ''}${devPorsi} gr
        </td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="downloadSingleReportJson('audit', ${idx})" class="p-1 hover:text-teal-700 text-slate-400" title="Unduh JSON">
            <i data-lucide="download" class="w-4 h-4"></i>
          </button>
        </td>
      `;
      tbodyA.appendChild(tr);
    });
  }
  lucide.createIcons();
}

function simulateGoogleSheetsSync() {
  const count = state.submittedKasir.length + state.submittedAudit.length;
  if (count === 0) {
    alert('Belum ada data laporan yang disubmit untuk disinkronkan.');
    return;
  }

  showToast('Menghubungkan ke Google Sheets API...', 'info');

  setTimeout(() => {
    alert(`[Sinkronisasi Berhasil]\n\n• Target: Google Sheets "Rekap Ops F&B Semarang (HO)"\n• Sheet 1 (Closing Kasir): ${state.submittedKasir.length} baris ditambahkan\n• Sheet 2 (Audit WIP): ${state.submittedAudit.length} baris ditambahkan\n• Waktu Sync: ${new Date().toLocaleString('id-ID')}\n\nHanya akun email accounting HO yang memiliki izin edit.`);
    showToast('Sinkronisasi Google Sheets Berhasil', 'success');
  }, 1200);
}

function exportAllToCSV() {
  let csv = 'TYPE,ID,TANGGAL,OUTLET,PIC,TOTAL_POS,TOTAL_ACTUAL,TOTAL_SELISIH,STATUS\n';
  state.submittedKasir.forEach(k => {
    csv += `"CLOSING_KASIR","${k.id}","${k.tanggal}","${k.outlet}","${k.namaKasir}",${k.totalPos},${k.totalActual},${k.totalDiff},"${k.spvApprovalStatus}"\n`;
  });
  state.submittedAudit.forEach(a => {
    csv += `"AUDIT_WIP","${a.id}","${a.tanggal}","${a.outlet}","${a.auditor}",0,0,0,"${a.bahanNama}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekap_HO_Semarang_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  showToast('File CSV berhasil diunduh', 'success');
}

function downloadSingleReportJson(type, idx) {
  const item = type === 'kasir' ? state.submittedKasir[idx] : state.submittedAudit[idx];
  const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.id}.json`;
  a.click();
}


// ==========================================
// VISUAL GUIDE MODAL (CONTOH BENAR VS SALAH)
// ==========================================
const GUIDES = {
  'edc-settlement': {
    title: 'Standar Foto Struk Settlement EDC',
    desc: 'Struk settlement adalah bukti mutlak pencairan dana EDC hari ini.',
    good: {
      title: 'Contoh Foto BENAR (Diterima HO)',
      points: [
        'Struk difoto lurus dari atas dengan cahaya cukup.',
        'Header (Nama Merchant & Terminal ID) terlihat jelas.',
        'Batch Number dan Tanggal Closing sesuai hari ini.',
        'Total Settlement Amount dan tulisan "SETTLEMENT SUCCESS" terbaca tajam.'
      ]
    },
    bad: {
      title: 'Contoh Foto SALAH (Ditolak HO)',
      points: [
        'Foto blur / buram akibat tangan goyang.',
        'Struk terpotong (hanya foto nominal, tidak ada tanggal/batch).',
        'Struk lecek atau terkena tumpahan saus/minyak.',
        'Salah struk (mengambil struk transaksi customer, bukan struk settlement).'
      ]
    }
  },
  'frozen': {
    title: 'Standar Foto Bahan Baku Frozen (Beku)',
    desc: 'Memastikan gramasi awal bahan beku sebelum terkena pencairan air.',
    good: {
      title: 'Contoh Foto BENAR',
      points: [
        'Timbangan digital sudah di-TARE / NOL sebelum bahan diletakkan.',
        'Layar digital timbangan terbaca tajam tanpa pantulan lampu.',
        'Label barcode atau tanggal produksi dari supplier tampak di samping bahan.'
      ]
    },
    bad: {
      title: 'Contoh Foto SALAH',
      points: [
        'Timbangan belum di-nolkan (berat wadah ikut terhitung).',
        'Layar angka timbangan tertutup oleh tangan atau wadah.',
        'Bahan sudah meleleh/mencair sebagian saat ditimbang.'
      ]
    }
  },
  'thawing': {
    title: 'Standar Foto & Pencatatan Thawing',
    desc: 'Memantau kehilangan cairan (drip loss) dan keamanan pangan (suhu chiller).',
    good: {
      title: 'Contoh Foto BENAR',
      points: [
        'Bahan ditiriskan dari air lelehan sebelum ditimbang ulang.',
        'Termometer tusuk (probe) tertancap di bagian terdalam bahan.',
        'Suhu terukur berada di kisaran 1°C s/d 4°C (standar chiller).'
      ]
    },
    bad: {
      title: 'Contoh Foto SALAH',
      points: [
        'Menimbang bahan bersama dengan air rendaman lelehan es.',
        'Thawing dipaksa menggunakan air panas (merusak tekstur bahan).',
        'Suhu melebihi 8°C (zona bahaya bakteri).'
      ]
    }
  },
  'cooking': {
    title: 'Standar Foto Hasil Masak (Yield)',
    desc: 'Mengukur rendemen hasil olahan setelah melalui pemanasan.',
    good: {
      title: 'Contoh Foto BENAR',
      points: [
        'Bahan matang ditimbang di wadah bersih terkalibrasi.',
        'Pencatatan suhu masak dan durasi sesuai standar resep.',
        'Tingkat kematangan merata tanpa gosong.'
      ]
    },
    bad: {
      title: 'Contoh Foto SALAH',
      points: [
        'Minyak berlebih belum ditiriskan sehingga berat minyak ikut tertimbang.',
        'Menimbang panci masak panas yang merusak timbangan digital.'
      ]
    }
  },
  'utensil': {
    title: 'Standar Alat Takar / Utensil Serving',
    desc: 'Menjamin porsi seragam antar kasir/cook di seluruh outlet.',
    good: {
      title: 'Contoh Foto BENAR',
      points: [
        'Menggunakan centong / scoop porsi berkode warna resmi perusahaan.',
        'Permukaan sendok takar diisi peres (level), bukan menggunung.'
      ]
    },
    bad: {
      title: 'Contoh Foto SALAH',
      points: [
        'Menggunakan sendok makan biasa atau centong bebas tanpa kalibrasi.',
        'Takaran dikira-kira dengan perasaan tangan staff.'
      ]
    }
  },
  'serving': {
    title: 'Standar Uji Konsistensi Porsi Sajian',
    desc: 'Mengontrol selisih gramasi aktual terhadap standar resep (SOP).',
    good: {
      title: 'Contoh Foto BENAR',
      points: [
        'Wadah piring/mangkuk disetel tare 0 di timbangan.',
        '1 porsi diciduk dengan utensil dan ditumpahkan langsung ke timbangan.',
        'Deviasi berat masih di batas toleransi (maks +/- 2 gram).'
      ]
    },
    bad: {
      title: 'Contoh Foto SALAH',
      points: [
        'Porsi ditambah atau dikurangi secara manual di atas timbangan.',
        'Foto diambil tidak tegak lurus sehingga display timbangan tidak terbaca.'
      ]
    }
  }
};

function showVisualGuide(guideKey) {
  const guide = GUIDES[guideKey] || GUIDES['edc-settlement'];
  document.getElementById('guide-modal-title').textContent = guide.title;

  const body = document.getElementById('guide-modal-body');
  body.innerHTML = `
    <p class="text-slate-600">${guide.desc}</p>
    
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      <div class="guide-card-good space-y-2">
        <div class="flex items-center space-x-1.5 text-emerald-800 font-bold text-xs">
          <i data-lucide="check-circle" class="w-4 h-4 text-emerald-600"></i>
          <span>${guide.good.title}</span>
        </div>
        <ul class="space-y-1 text-slate-700 text-[11px] list-disc list-inside">
          ${guide.good.points.map(p => `<li>${p}</li>`).join('')}
        </ul>
      </div>

      <div class="guide-card-bad space-y-2">
        <div class="flex items-center space-x-1.5 text-rose-800 font-bold text-xs">
          <i data-lucide="x-circle" class="w-4 h-4 text-rose-600"></i>
          <span>${guide.bad.title}</span>
        </div>
        <ul class="space-y-1 text-slate-700 text-[11px] list-disc list-inside">
          ${guide.bad.points.map(p => `<li>${p}</li>`).join('')}
        </ul>
      </div>
    </div>
  `;

  document.getElementById('modal-visual-guide').classList.remove('hidden');
  lucide.createIcons();
}

function closeVisualGuide() {
  document.getElementById('modal-visual-guide').classList.add('hidden');
}

function viewPhotoModal(src, caption) {
  const modal = document.getElementById('modal-visual-guide');
  document.getElementById('guide-modal-title').textContent = caption;
  const body = document.getElementById('guide-modal-body');
  body.innerHTML = `
    <div class="bg-black rounded-xl overflow-hidden flex items-center justify-center p-2">
      <img src="${src}" class="max-h-[60vh] object-contain rounded">
    </div>
    <div class="text-center text-slate-500 text-[11px]">
      Bukti Tersimpan di Perangkat (Offline Safe)
    </div>
  `;
  modal.classList.remove('hidden');
  lucide.createIcons();
}


// ==========================================
// IMAGE COMPRESSION (CLIENT-SIDE)
// ==========================================
function compressImage(file, callback) {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = (event) => {
    const img = new Image();
    img.src = event.target.result;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX_WIDTH = 1000;
      const MAX_HEIGHT = 1000;
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > MAX_WIDTH) {
          height *= MAX_WIDTH / width;
          width = MAX_WIDTH;
        }
      } else {
        if (height > MAX_HEIGHT) {
          width *= MAX_HEIGHT / height;
          height = MAX_HEIGHT;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      // Add watermark overlay directly onto photo canvas
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(10, height - 35, 340, 25);
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`SEMARANG • ${new Date().toLocaleString('id-ID')}`, 20, height - 18);

      const compressedBase64 = canvas.toDataURL('image/jpeg', 0.72);
      callback(compressedBase64);
    };
  };
}


// ==========================================
// PERSISTENCE (LOCAL STORAGE DRAFTS)
// ==========================================
function loadSavedDrafts() {
  const kDraft = localStorage.getItem('draft_kasir_report');
  if (kDraft) {
    try {
      const parsed = JSON.parse(kDraft);
      state.kasirData = { ...state.kasirData, ...parsed };
      document.getElementById('kasir-outlet').value = state.kasirData.outlet || 'Semarang - Pandanaran';
      document.getElementById('kasir-tanggal').value = state.kasirData.tanggal || '';
      document.getElementById('kasir-nama').value = state.kasirData.namaKasir || '';
      document.getElementById('kasir-spv').value = state.kasirData.namaSpv || '';
      document.getElementById('kasir-notes').value = state.kasirData.kasirNotes || '';
      document.getElementById('spv-notes').value = state.kasirData.spvNotes || '';
      renderPaymentTable();
      renderBapTable();
    } catch (e) {
      console.error(e);
    }
  }

  const aDraft = localStorage.getItem('draft_audit_report');
  if (aDraft) {
    try {
      const parsed = JSON.parse(aDraft);
      state.auditData = { ...state.auditData, ...parsed };
      document.getElementById('audit-outlet').value = state.auditData.outlet || 'Semarang - Pandanaran';
      document.getElementById('audit-tanggal').value = state.auditData.tanggal || '';
      document.getElementById('audit-auditor').value = state.auditData.auditor || '';
      document.getElementById('audit-saksi').value = state.auditData.saksi || '';
      document.getElementById('audit-bahan-nama').value = state.auditData.bahanNama || '';
      document.getElementById('audit-satuan').value = state.auditData.satuan || 'gram';
      document.getElementById('audit-berat-frozen').value = state.auditData.frozen.berat || '';
      document.getElementById('audit-berat-thawing').value = state.auditData.thawing.berat || '';
      document.getElementById('audit-suhu-thawing').value = state.auditData.thawing.suhu || '';
      document.getElementById('audit-durasi-thawing').value = state.auditData.thawing.durasi || '';
      document.getElementById('audit-berat-masak').value = state.auditData.cook.berat || '';
      document.getElementById('audit-suhu-masak').value = state.auditData.cook.suhu || '';
      document.getElementById('audit-durasi-masak').value = state.auditData.cook.durasi || '';
      document.getElementById('audit-utensil-nama').value = state.auditData.utensil.nama || '';
      document.getElementById('audit-porsi-sop').value = state.auditData.serving.porsiSop || 75;
      document.getElementById('audit-porsi-aktual').value = state.auditData.serving.porsiAktual || '';
      document.getElementById('audit-ho-notes').value = state.auditData.hoNotes || '';

      // Restore photos previews
      ['frozen', 'thawing', 'cook', 'utensil', 'serving'].forEach(st => {
        if (state.auditData[st].photo) {
          renderStepPhotoPreview(st, state.auditData[st].photo);
        }
      });

      renderAuditMenuList();
      renderAdditiveList();
      calculateAuditProcess();
    } catch (e) {
      console.error(e);
    }
  }
}


// ==========================================
// TOAST NOTIFICATION
// ==========================================
function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');

  toastMsg.textContent = msg;
  
  if (type === 'success') {
    toastIcon.innerHTML = '<i data-lucide="check-circle" class="w-4 h-4 text-emerald-400"></i>';
  } else if (type === 'error') {
    toastIcon.innerHTML = '<i data-lucide="alert-octagon" class="w-4 h-4 text-rose-400"></i>';
  } else {
    toastIcon.innerHTML = '<i data-lucide="info" class="w-4 h-4 text-blue-400"></i>';
  }

  lucide.createIcons();

  toast.classList.remove('translate-y-20', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  setTimeout(() => {
    toast.classList.add('translate-y-20', 'opacity-0');
    toast.classList.remove('translate-y-0', 'opacity-100');
  }, 3200);
}
