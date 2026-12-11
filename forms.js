// Digital Operational Forms Module (forms.js)
// Integrated with RMB Operational Portal & Supabase

const FORM_DEFINITIONS = {
  DSP: {
    code: 'DSP',
    title: 'Form Disposal',
    shortDesc: 'Pemusnahan barang / bahan',
    divisions: ['Service Outlet', 'Kitchen Outlet', 'Gudang / Inventory', 'HO - Operations', 'HO - Inventory', 'HO - Purchasing', 'HO - Finance & Accounting', 'HO - Lainnya'],
    extraColLabel: 'Est. Nilai (Rp)',
    reasonColLabel: 'Alasan Disposal',
    steps: [
      { key: 'creator', label: 'Pembuat', roleHint: 'Tim Service / Kitchen / Divisi HO' },
      { key: 'leader', label: 'Disetujui oleh Leader Tim', roleHint: 'Leader / SPV / Manager Tim Pembuat' },
      { key: 'accounting', label: 'Diterima oleh Accounting', roleHint: 'Tim Accounting HO' }
    ]
  },
  BRK: {
    code: 'BRK',
    title: 'Form Breakage',
    shortDesc: 'Barang pecah / rusak',
    divisions: ['Service Outlet', 'Kitchen Outlet', 'Gudang / Inventory', 'HO - Operations', 'HO - General Affair', 'HO - Lainnya'],
    extraColLabel: 'Est. Nilai (Rp)',
    reasonColLabel: 'Penyebab / Kronologi',
    steps: [
      { key: 'creator', label: 'Pembuat', roleHint: 'Tim Service / Kitchen / Divisi HO' },
      { key: 'leader', label: 'Disetujui oleh Leader Tim', roleHint: 'Leader / SPV / Manager Tim Pembuat' },
      { key: 'accounting', label: 'Diterima oleh Accounting', roleHint: 'Tim Accounting HO' }
    ]
  },
  SPL: {
    code: 'SPL',
    title: 'Form Spoilage',
    shortDesc: 'Bahan basi / kadaluarsa',
    divisions: ['Kitchen Outlet', 'Service Outlet', 'Gudang / Inventory', 'HO - Central Kitchen', 'HO - Inventory', 'HO - Lainnya'],
    extraColLabel: 'Est. Nilai (Rp)',
    reasonColLabel: 'Penyebab / Tgl Exp',
    steps: [
      { key: 'creator', label: 'Pembuat', roleHint: 'Tim Kitchen / Service / Divisi HO' },
      { key: 'leader', label: 'Disetujui oleh Leader Tim', roleHint: 'Leader / CDP / SPV Tim Pembuat' },
      { key: 'accounting', label: 'Diterima oleh Accounting', roleHint: 'Tim Accounting HO' }
    ]
  },
  SJN: {
    code: 'SJN',
    title: 'Form Surat Jalan',
    shortDesc: 'Pengiriman / transfer barang',
    divisions: ['Gudang / Inventory', 'Kitchen Outlet', 'Service Outlet', 'HO - Inventory', 'HO - Purchasing', 'HO - Operations', 'HO - General Affair', 'HO - Lainnya'],
    extraColLabel: 'Berat / Koli (Ops)',
    reasonColLabel: 'Kondisi / Keterangan',
    steps: [
      { key: 'creator', label: 'Pembuat', roleHint: 'Tim Pengirim (Outlet / HO)' },
      { key: 'leader', label: 'Disetujui oleh Leader Tim', roleHint: 'Leader Tim Pengirim' },
      { key: 'driver', label: 'Diserahterimakan ke Driver', roleHint: 'Driver / Pengantar Barang' },
      { key: 'receiver', label: 'Diterima oleh Penerima Barang', roleHint: 'PIC Penerima Fisik Barang' }
    ]
  },
  DPY: {
    code: 'DPY',
    title: 'Form Down Payment',
    shortDesc: 'Tanda terima DP customer',
    divisions: ['Kasir Outlet', 'Service / Reservation Outlet', 'HO - Sales & Event'],
    extraColLabel: '',
    reasonColLabel: '',
    steps: [
      { key: 'creator', label: 'Pembuat (Tim Kasir)', roleHint: 'Kasir Penerima DP' },
      { key: 'customer_email', label: 'Penerima (Customer) & Email', roleHint: 'Konfirmasi Customer & Kirim Bukti ke Email' }
    ]
  }
};

const ALL_LOCATIONS = [
  { kode: 'HO', branch: 'Head Office', label: 'HO_Head Office' },
  ...(Array.isArray(window.MASTER_OUTLETS) ? window.MASTER_OUTLETS : [])
];

let appState = {
  accessMode: localStorage.getItem('rmb_forms_mode') || 'outlet', // 'outlet' | 'ho'
  scopeOutlet: localStorage.getItem('rmb_forms_outlet') || 'DPMS',
  hoRole: localStorage.getItem('rmb_forms_ho_role') || 'HO_LEADER',
  selectedFormType: 'DSP',
  forms: [],
  currentModalFormId: null,
  editingRevisionId: null,
  pendingPhotoDataUrl: null,
  itemRowCounter: 0
};

// =========================================================================
// INITIALIZATION
// =========================================================================
document.addEventListener('DOMContentLoaded', async () => {
  populateLocationDropdowns();
  initDefaultDate();
  applyAccessModeUI();
  renderFormTypeCards();
  selectFormType('DSP');
  loadLocalCache();
  renderFormsList();
  lucide.createIcons();

  await refreshForms();

  if (typeof window.subscribeToDigitalFormsRealtime === 'function') {
    window.subscribeToDigitalFormsRealtime(() => {
      refreshForms();
    });
  }
});

function populateLocationDropdowns() {
  const scopeSelect = document.getElementById('scope-outlet-select');
  const formOutletSelect = document.getElementById('f-outlet');
  const sjnDestSelect = document.getElementById('f-sjn-dest-outlet');

  const optsHtml = ALL_LOCATIONS.map(o => `<option value="${escapeHtml(o.kode)}">${escapeHtml(o.kode)} — ${escapeHtml(o.branch)}</option>`).join('');
  if (scopeSelect) {
    scopeSelect.innerHTML = optsHtml;
    scopeSelect.value = ALL_LOCATIONS.some(o => o.kode === appState.scopeOutlet) ? appState.scopeOutlet : 'DPMS';
  }
  if (formOutletSelect) {
    formOutletSelect.innerHTML = optsHtml;
    formOutletSelect.value = scopeSelect ? scopeSelect.value : 'DPMS';
  }
  if (sjnDestSelect) {
    sjnDestSelect.innerHTML = optsHtml;
    sjnDestSelect.value = 'HO';
  }
}

function initDefaultDate() {
  const today = new Date().toISOString().split('T')[0];
  const dateEl = document.getElementById('f-date');
  if (dateEl && !dateEl.value) dateEl.value = today;
}

function getLocationName(kode) {
  const found = ALL_LOCATIONS.find(o => o.kode === kode);
  return found ? `${found.kode} — ${found.branch}` : kode;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRp(val) {
  const num = Number(val) || 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// =========================================================================
// ACCESS MODE & SCOPE (OUTLET ISOLATION VS HO LEADER)
// =========================================================================
function setAccessMode(mode) {
  appState.accessMode = mode;
  localStorage.setItem('rmb_forms_mode', mode);
  applyAccessModeUI();
  refreshForms();
}

function onScopeOutletChange() {
  const sel = document.getElementById('scope-outlet-select');
  appState.scopeOutlet = sel.value;
  localStorage.setItem('rmb_forms_outlet', appState.scopeOutlet);
  const fOutlet = document.getElementById('f-outlet');
  if (fOutlet && !appState.editingRevisionId) {
    fOutlet.value = appState.scopeOutlet;
    updateSequencePreview();
  }
  refreshForms();
}

function onHoRoleChange() {
  const sel = document.getElementById('ho-role-select');
  appState.hoRole = sel.value;
  localStorage.setItem('rmb_forms_ho_role', appState.hoRole);
  applyAccessModeUI();
}

function applyAccessModeUI() {
  const btnOutlet = document.getElementById('mode-btn-outlet');
  const btnHo = document.getElementById('mode-btn-ho');
  const outletWrap = document.getElementById('outlet-scope-wrap');
  const hoWrap = document.getElementById('ho-role-wrap');
  const hint = document.getElementById('scope-hint');
  const btnExport = document.getElementById('btn-export-csv');
  const hoRoleSel = document.getElementById('ho-role-select');

  if (hoRoleSel) hoRoleSel.value = appState.hoRole;

  if (appState.accessMode === 'ho') {
    btnHo.className = 'px-3 py-1.5 rounded font-medium bg-white text-slate-900 border border-slate-200';
    btnOutlet.className = 'px-3 py-1.5 rounded font-medium text-slate-600 hover:text-slate-900';
    outletWrap.classList.add('hidden');
    hoWrap.classList.remove('hidden');

    const canExport = appState.hoRole === 'HO_LEADER';
    btnExport.classList.toggle('hidden', !canExport);
    hint.textContent = canExport
      ? 'Akses HO Leader: Pantau 21 Outlet + HO & Export Data'
      : 'Akses HO: Pantau semua outlet & verifikasi dokumen';
  } else {
    btnOutlet.className = 'px-3 py-1.5 rounded font-medium bg-white text-slate-900 border border-slate-200';
    btnHo.className = 'px-3 py-1.5 rounded font-medium text-slate-600 hover:text-slate-900';
    outletWrap.classList.remove('hidden');
    hoWrap.classList.add('hidden');
    btnExport.classList.add('hidden');
    hint.textContent = `Isolasi Outlet: hanya dokumen ${appState.scopeOutlet}`;
  }
}

// =========================================================================
// TABS
// =========================================================================
function switchMainTab(tab) {
  const pMonitor = document.getElementById('panel-monitor');
  const pCreate = document.getElementById('panel-create');
  const tMonitor = document.getElementById('tab-monitor');
  const tCreate = document.getElementById('tab-create');

  if (tab === 'create') {
    pMonitor.classList.add('hidden');
    pCreate.classList.remove('hidden');
    tCreate.className = 'py-2.5 text-sm font-medium border-b-2 border-slate-900 text-slate-900';
    tMonitor.className = 'py-2.5 text-sm font-medium border-b-2 border-transparent text-slate-500 hover:text-slate-800';
  } else {
    pCreate.classList.add('hidden');
    pMonitor.classList.remove('hidden');
    tMonitor.className = 'py-2.5 text-sm font-medium border-b-2 border-slate-900 text-slate-900';
    tCreate.className = 'py-2.5 text-sm font-medium border-b-2 border-transparent text-slate-500 hover:text-slate-800';
  }
  lucide.createIcons();
}

function openNewFormTab() {
  cancelRevisionMode();
  switchMainTab('create');
}

// =========================================================================
// DATA LOADING (SUPABASE + LOCAL CACHE)
// =========================================================================
function loadLocalCache() {
  try {
    const raw = localStorage.getItem('rmb_digital_forms_cache');
    if (raw) appState.forms = JSON.parse(raw);
  } catch (_) {
    appState.forms = [];
  }
}

function saveLocalCache() {
  try {
    localStorage.setItem('rmb_digital_forms_cache', JSON.stringify(appState.forms.slice(0, 200)));
  } catch (_) {}
}

async function refreshForms() {
  const statusEl = document.getElementById('sync-status');
  if (statusEl) {
    statusEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-500 inline-block"></span><span class="hidden sm:inline">Sinkronisasi...</span>';
  }

  const outletFilter = appState.accessMode === 'outlet' ? appState.scopeOutlet : 'ALL';
  if (typeof window.fetchDigitalFormsFromSupabase === 'function') {
    const rows = await window.fetchDigitalFormsFromSupabase({ outletCode: outletFilter });
    if (Array.isArray(rows)) {
      appState.forms = rows;
      saveLocalCache();
      if (statusEl) {
        statusEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span><span class="hidden sm:inline">Supabase Aktif</span>';
      }
    } else if (statusEl) {
      statusEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-rose-500 inline-block"></span><span class="hidden sm:inline">Mode Lokal</span>';
    }
  }

  renderFormsList();
}

// =========================================================================
// FORM BUILDER (5 FORMS)
// =========================================================================
function renderFormTypeCards() {
  const grid = document.getElementById('form-type-grid');
  if (!grid) return;

  grid.innerHTML = Object.values(FORM_DEFINITIONS).map(def => {
    const isActive = appState.selectedFormType === def.code;
    return `
      <button type="button" onclick="selectFormType('${def.code}')"
        class="text-left p-3 rounded-md border transition ${isActive ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white hover:border-slate-400 text-slate-900'}">
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-xs">${escapeHtml(def.title)}</span>
          <span class="font-mono-num text-[10px] px-1.5 py-0.5 rounded ${isActive ? 'bg-slate-700 text-slate-100' : 'bg-slate-100 text-slate-600'}">${def.code}</span>
        </div>
        <div class="text-[11px] mt-1 ${isActive ? 'text-slate-300' : 'text-slate-500'}">${escapeHtml(def.shortDesc)}</div>
      </button>
    `;
  }).join('');
}

function selectFormType(code) {
  if (!FORM_DEFINITIONS[code]) return;
  appState.selectedFormType = code;
  const def = FORM_DEFINITIONS[code];

  renderFormTypeCards();

  // Workflow preview strip
  const wfBar = document.getElementById('selected-workflow-bar');
  if (wfBar) {
    wfBar.innerHTML = `<span class="font-semibold text-slate-700 mr-1">Alur Approval:</span>` +
      def.steps.map((s, idx) => `
        <span class="inline-flex items-center gap-1">
          <span class="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">${idx + 1}</span>
          <span>${escapeHtml(s.label)}</span>
          ${idx < def.steps.length - 1 ? '<span class="text-slate-400 mx-1">→</span>' : ''}
        </span>
      `).join('');
  }

  // Populate divisions for this form type
  const divSel = document.getElementById('f-division');
  if (divSel) {
    divSel.innerHTML = def.divisions.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  }

  // Toggle form-specific sections
  const sjnSec = document.getElementById('section-sjn-fields');
  const itemsSec = document.getElementById('section-items');
  const dpySec = document.getElementById('section-dpy-fields');

  sjnSec.classList.toggle('hidden', code !== 'SJN');
  dpySec.classList.toggle('hidden', code !== 'DPY');
  itemsSec.classList.toggle('hidden', code === 'DPY');

  // Update table column headers for items
  if (code !== 'DPY') {
    document.getElementById('th-item-extra').textContent = def.extraColLabel;
    document.getElementById('th-item-reason').textContent = def.reasonColLabel;
    const valCell = document.getElementById('items-total-val-cell');
    valCell.classList.toggle('invisible', code === 'SJN');

    // Ensure at least 1 item row
    const tbody = document.getElementById('items-tbody');
    if (tbody.children.length === 0) addItemRow();
  }

  // Update required attributes for DPY
  const dpyCustomer = document.getElementById('f-dpy-customer');
  const dpyEmail = document.getElementById('f-dpy-email');
  const dpyAmount = document.getElementById('f-dpy-amount');
  if (dpyCustomer) dpyCustomer.required = (code === 'DPY');
  if (dpyEmail) dpyEmail.required = (code === 'DPY');
  if (dpyAmount) dpyAmount.required = (code === 'DPY');

  document.getElementById('form-input-heading').textContent = `2. Detail ${def.title}`;
  updateSequencePreview();
  lucide.createIcons();
}

function updateSequencePreview() {
  const outlet = document.getElementById('f-outlet')?.value || 'OUTLET';
  const dateVal = document.getElementById('f-date')?.value || new Date().toISOString().split('T')[0];
  const ym = dateVal.slice(0, 7).replace('-', '');
  const el = document.getElementById('preview-seq-code');
  if (el) {
    el.textContent = `Kode Unik: ${appState.selectedFormType}/${outlet}/${ym}/0001`;
  }
}

function toggleSjnDestination() {
  const t = document.getElementById('f-sjn-dest-type').value;
  document.getElementById('sjn-dest-outlet-wrap').classList.toggle('hidden', t !== 'OUTLET');
  document.getElementById('sjn-dest-external-wrap').classList.toggle('hidden', t === 'OUTLET');
}

function addItemRow(prefill = null) {
  const tbody = document.getElementById('items-tbody');
  appState.itemRowCounter += 1;
  const rowId = `item-row-${appState.itemRowCounter}`;
  const isSjn = appState.selectedFormType === 'SJN';

  const tr = document.createElement('tr');
  tr.id = rowId;
  tr.className = 'item-row-tr';
  tr.innerHTML = `
    <td class="py-1.5 px-2 text-center font-mono-num text-slate-400 row-num">1</td>
    <td class="py-1.5 px-2">
      <input type="text" class="item-name w-full text-xs border border-slate-300 rounded px-2 py-1.5 focus:outline-none focus:border-slate-900" placeholder="Nama barang / bahan" value="${escapeHtml(prefill?.name || '')}">
    </td>
    <td class="py-1.5 px-2">
      <input type="number" step="any" min="0.01" class="item-qty w-full text-xs font-mono-num text-right border border-slate-300 rounded px-2 py-1.5 focus:outline-none focus:border-slate-900" placeholder="1" value="${prefill?.qty ?? 1}" oninput="recalcItemsSummary()">
    </td>
    <td class="py-1.5 px-2">
      <select class="item-unit w-full text-xs border border-slate-300 rounded px-1.5 py-1.5 bg-white focus:outline-none focus:border-slate-900">
        ${['pcs', 'porsi', 'kg', 'gram', 'liter', 'ml', 'box', 'pack', 'btl', 'unit', 'dus'].map(u => `<option value="${u}" ${(prefill?.unit || 'pcs') === u ? 'selected' : ''}>${u}</option>`).join('')}
      </select>
    </td>
    <td class="py-1.5 px-2">
      <input type="${isSjn ? 'text' : 'number'}" ${isSjn ? '' : 'min="0"'} class="item-extra w-full text-xs font-mono-num text-right border border-slate-300 rounded px-2 py-1.5 focus:outline-none focus:border-slate-900" placeholder="${isSjn ? '1 dus' : '0'}" value="${escapeHtml(prefill?.extra ?? '')}" oninput="recalcItemsSummary()">
    </td>
    <td class="py-1.5 px-2">
      <input type="text" class="item-reason w-full text-xs border border-slate-300 rounded px-2 py-1.5 focus:outline-none focus:border-slate-900" placeholder="Keterangan / alasan" value="${escapeHtml(prefill?.reason || '')}">
    </td>
    <td class="py-1.5 px-1.5 text-center">
      <button type="button" onclick="removeItemRow('${rowId}')" class="p-1 text-slate-400 hover:text-rose-600" title="Hapus baris">
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      </button>
    </td>
  `;
  tbody.appendChild(tr);
  recalcItemsSummary();
  lucide.createIcons();
}

function removeItemRow(rowId) {
  const el = document.getElementById(rowId);
  const tbody = document.getElementById('items-tbody');
  if (el && tbody.children.length > 1) {
    el.remove();
    recalcItemsSummary();
  }
}

function recalcItemsSummary() {
  const rows = Array.from(document.querySelectorAll('#items-tbody .item-row-tr'));
  let totalVal = 0;
  rows.forEach((tr, i) => {
    const numEl = tr.querySelector('.row-num');
    if (numEl) numEl.textContent = String(i + 1);
    if (appState.selectedFormType !== 'SJN') {
      const val = Number(tr.querySelector('.item-extra')?.value) || 0;
      totalVal += val;
    }
  });
  document.getElementById('items-total-count').textContent = String(rows.length);
  document.getElementById('items-total-val-cell').textContent = formatRp(totalVal);
}

function updateDpyBalance() {
  const est = Number(document.getElementById('f-dpy-est-total')?.value) || 0;
  const dp = Number(document.getElementById('f-dpy-amount')?.value) || 0;
  const rem = Math.max(0, est - dp);
  document.getElementById('dpy-remaining-val').textContent = formatRp(rem);
}

// Optional client-side image compression (~150-200 KB)
function handleOptionalPhoto(event) {
  const file = event.target.files?.[0];
  const status = document.getElementById('photo-status-text');
  if (!file) {
    appState.pendingPhotoDataUrl = null;
    status.textContent = 'Tidak wajib. Jika diunggah, foto dikompres otomatis.';
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1200;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round(h * (maxDim / w));
          w = maxDim;
        } else {
          w = Math.round(w * (maxDim / h));
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      appState.pendingPhotoDataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const kb = Math.round((appState.pendingPhotoDataUrl.length * 3) / 4 / 1024);
      status.textContent = `Foto siap dilampirkan (${w}×${h}px, ~${kb} KB).`;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function resetCreateForm() {
  document.getElementById('digital-form-el').reset();
  initDefaultDate();
  document.getElementById('f-outlet').value = appState.scopeOutlet || 'DPMS';
  document.getElementById('items-tbody').innerHTML = '';
  appState.pendingPhotoDataUrl = null;
  document.getElementById('photo-status-text').textContent = 'Tidak wajib. Jika diunggah, foto dikompres otomatis.';
  selectFormType(appState.selectedFormType);
  updateDpyBalance();
}

function cancelRevisionMode() {
  appState.editingRevisionId = null;
  document.getElementById('edit-revision-banner').classList.add('hidden');
  document.getElementById('btn-submit-label').textContent = 'Simpan & Ajukan Approval';
  resetCreateForm();
}

// =========================================================================
// SUBMIT / REVISE FORM
// =========================================================================
async function handleFormSubmit(event) {
  event.preventDefault();
  const btn = document.getElementById('btn-submit-form');
  btn.disabled = true;

  try {
    const code = appState.selectedFormType;
    const def = FORM_DEFINITIONS[code];
    const outletCode = document.getElementById('f-outlet').value;
    const outletName = getLocationName(outletCode);
    const division = document.getElementById('f-division').value;
    const formDate = document.getElementById('f-date').value;
    const creatorName = document.getElementById('f-creator').value.trim();
    const notes = document.getElementById('f-notes').value.trim();

    if (!creatorName) {
      alert('Nama pembuat (PIC) wajib diisi.');
      return;
    }

    let items = [];
    let totalValue = 0;
    let metadata = {};

    if (code === 'DPY') {
      const customerName = document.getElementById('f-dpy-customer').value.trim();
      const customerEmail = document.getElementById('f-dpy-email').value.trim();
      const customerPhone = document.getElementById('f-dpy-phone').value.trim();
      const eventDate = document.getElementById('f-dpy-event-date').value;
      const paxCount = Number(document.getElementById('f-dpy-pax').value) || 0;
      const paymentMethod = document.getElementById('f-dpy-method').value;
      const estTotal = Number(document.getElementById('f-dpy-est-total').value) || 0;
      const dpAmount = Number(document.getElementById('f-dpy-amount').value) || 0;

      if (!customerName || !customerEmail || dpAmount <= 0) {
        alert('Nama customer, email customer, dan nominal DP wajib diisi.');
        return;
      }

      totalValue = dpAmount;
      metadata = {
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        event_date: eventDate,
        pax_count: paxCount,
        payment_method: paymentMethod,
        estimated_total: estTotal,
        dp_amount: dpAmount,
        remaining_balance: Math.max(0, estTotal - dpAmount),
        email_sent: false,
        email_sent_at: null
      };
    } else {
      const rows = Array.from(document.querySelectorAll('#items-tbody .item-row-tr'));
      items = rows.map(tr => ({
        name: tr.querySelector('.item-name').value.trim(),
        qty: Number(tr.querySelector('.item-qty').value) || 0,
        unit: tr.querySelector('.item-unit').value,
        extra: tr.querySelector('.item-extra').value.trim(),
        reason: tr.querySelector('.item-reason').value.trim()
      })).filter(it => it.name.length > 0);

      if (items.length === 0) {
        alert('Minimal isi 1 baris nama barang / bahan.');
        return;
      }

      if (code !== 'SJN') {
        totalValue = items.reduce((sum, it) => sum + (Number(it.extra) || 0), 0);
      } else {
        const destType = document.getElementById('f-sjn-dest-type').value;
        const destOutlet = destType === 'OUTLET' ? document.getElementById('f-sjn-dest-outlet').value : null;
        const destLabel = destType === 'OUTLET'
          ? getLocationName(destOutlet)
          : document.getElementById('f-sjn-dest-external').value.trim();

        if (!destLabel) {
          alert('Tujuan pengiriman Surat Jalan wajib diisi.');
          return;
        }
        metadata = {
          destination_type: destType,
          destination_outlet: destOutlet,
          destination_label: destLabel,
          vehicle_no: document.getElementById('f-sjn-vehicle').value.trim()
        };
      }
    }

    // Build workflow steps
    const nowIso = new Date().toISOString();
    const workflowSteps = def.steps.map((s, idx) => ({
      step_index: idx,
      key: s.key,
      label: s.label,
      role_hint: s.roleHint,
      status: idx === 0 ? 'done' : 'pending',
      actor_name: idx === 0 ? creatorName : null,
      acted_at: idx === 0 ? nowIso : null,
      note: idx === 0 ? (appState.editingRevisionId ? 'Revisi diajukan ulang' : 'Dokumen dibuat') : ''
    }));

    const attachments = appState.pendingPhotoDataUrl
      ? [{ name: `lampiran_${Date.now()}.jpg`, data_url: appState.pendingPhotoDataUrl }]
      : [];

    // CASE A: REVISING AN EXISTING FORM
    if (appState.editingRevisionId) {
      const existing = appState.forms.find(f => f.id === appState.editingRevisionId);
      const revCount = (existing?.revision_count || 0) + 1;
      const mergedAttachments = attachments.length > 0 ? attachments : (existing?.attachments || []);

      const updates = {
        outlet_code: outletCode,
        outlet_name: outletName,
        division,
        form_date: formDate,
        creator_name: creatorName,
        status: 'WAITING_APPROVAL',
        current_step_index: 1,
        current_step_label: def.steps[1].label,
        workflow_steps: workflowSteps,
        items,
        metadata,
        total_items: code === 'DPY' ? 1 : items.length,
        total_value: totalValue,
        notes,
        revision_note: null,
        revision_count: revCount,
        attachments: mergedAttachments
      };

      const res = await window.updateDigitalFormInSupabase(appState.editingRevisionId, updates, {
        action: 'REVISED',
        step_label: def.steps[0].label,
        actor_name: creatorName,
        actor_role: division,
        note: `Revisi ke-${revCount} diajukan ulang untuk approval.`
      });

      if (!res.success) {
        alert('Gagal menyimpan revisi ke Supabase: ' + (res.error || 'Unknown error'));
        return;
      }

      cancelRevisionMode();
      await refreshForms();
      switchMainTab('monitor');
      openDetailModal(res.data.id);
      return;
    }

    // CASE B: CREATING A NEW FORM WITH ATOMIC SEQUENCE NUMBER
    const periodYm = formDate.slice(0, 7).replace('-', '');
    const { docNumber } = await window.generateNextFormNumber(code, outletCode, periodYm);

    const payload = {
      doc_number: docNumber,
      form_type: code,
      form_title: def.title,
      outlet_code: outletCode,
      outlet_name: outletName,
      division,
      form_date: formDate,
      creator_name: creatorName,
      creator_role: division,
      status: 'WAITING_APPROVAL',
      current_step_index: 1,
      current_step_label: def.steps[1].label,
      workflow_steps: workflowSteps,
      items,
      metadata,
      total_items: code === 'DPY' ? 1 : items.length,
      total_value: totalValue,
      notes,
      revision_count: 0,
      attachments
    };

    const res = await window.createDigitalFormInSupabase(payload, {
      action: 'CREATED',
      step_label: def.steps[0].label,
      actor_name: creatorName,
      actor_role: division,
      note: `Dokumen ${docNumber} dibuat oleh ${creatorName} (${division}).`
    });

    if (!res.success) {
      alert('Gagal menyimpan dokumen ke Supabase: ' + (res.error || 'Periksa koneksi internet.'));
      return;
    }

    resetCreateForm();
    await refreshForms();
    switchMainTab('monitor');
    openDetailModal(res.data.id);
  } finally {
    btn.disabled = false;
  }
}

// =========================================================================
// MONITORING TABLE & KPI RENDERING
// =========================================================================
function getFilteredForms() {
  const q = (document.getElementById('filter-search')?.value || '').toLowerCase().trim();
  const typeF = document.getElementById('filter-type')?.value || 'ALL';
  const statusF = document.getElementById('filter-status')?.value || 'ALL';

  return appState.forms.filter(f => {
    if (appState.accessMode === 'outlet') {
      const destOutlet = f.metadata?.destination_outlet;
      if (f.outlet_code !== appState.scopeOutlet && destOutlet !== appState.scopeOutlet) return false;
    }
    if (typeF !== 'ALL' && f.form_type !== typeF) return false;
    if (statusF !== 'ALL' && f.status !== statusF) return false;
    if (q) {
      const haystack = [
        f.doc_number,
        f.form_title,
        f.outlet_name,
        f.division,
        f.creator_name,
        f.metadata?.customer_name,
        f.metadata?.destination_label,
        ...(Array.isArray(f.items) ? f.items.map(i => i.name) : [])
      ].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function renderFormsList() {
  const scopedAll = appState.forms.filter(f => {
    if (appState.accessMode !== 'outlet') return true;
    return f.outlet_code === appState.scopeOutlet || f.metadata?.destination_outlet === appState.scopeOutlet;
  });

  // Update KPIs honestly from scoped data
  document.getElementById('kpi-total').textContent = String(scopedAll.length);
  document.getElementById('kpi-waiting').textContent = String(scopedAll.filter(f => f.status === 'WAITING_APPROVAL').length);
  document.getElementById('kpi-revision').textContent = String(scopedAll.filter(f => f.status === 'REVISION_REQUIRED').length);
  document.getElementById('kpi-completed').textContent = String(scopedAll.filter(f => f.status === 'COMPLETED').length);

  const list = getFilteredForms();
  const tbody = document.getElementById('forms-tbody');
  const empty = document.getElementById('forms-empty');

  if (list.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  tbody.innerHTML = list.map(f => {
    const steps = Array.isArray(f.workflow_steps) ? f.workflow_steps : [];
    const summaryText = buildFormSummaryText(f);
    const statusBadge = renderStatusBadge(f.status);
    const stepperHtml = steps.map((s, idx) => {
      let dot = 'bg-slate-200 text-slate-500';
      if (s.status === 'done') dot = 'bg-emerald-600 text-white';
      else if (f.status === 'REVISION_REQUIRED' && idx === f.current_step_index) dot = 'bg-rose-600 text-white';
      else if (idx === f.current_step_index && f.status === 'WAITING_APPROVAL') dot = 'bg-amber-500 text-white';
      return `<span title="${escapeHtml(s.label)}${s.actor_name ? ' (' + escapeHtml(s.actor_name) + ')' : ''}" class="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-mono-num font-semibold ${dot}">${idx + 1}</span>`;
    }).join('<span class="text-slate-300 mx-0.5">—</span>');

    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-3 px-4 align-top">
          <div class="font-mono-num font-semibold text-slate-900">${escapeHtml(f.doc_number)}</div>
          <div class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(f.form_date)}${f.revision_count > 0 ? ` · <span class="text-amber-700 font-medium">Rev #${f.revision_count}</span>` : ''}</div>
        </td>
        <td class="py-3 px-3 align-top">
          <div class="font-medium text-slate-900">${escapeHtml(f.form_title)}</div>
          <div class="text-[11px] text-slate-500 mt-0.5">${escapeHtml(f.outlet_code)} · ${escapeHtml(f.division)}</div>
          <div class="text-[11px] text-slate-400">PIC: ${escapeHtml(f.creator_name)}</div>
        </td>
        <td class="py-3 px-3 align-top text-slate-700 max-w-[230px]">
          ${summaryText}
        </td>
        <td class="py-3 px-3 align-top">
          <div class="flex items-center">${stepperHtml}</div>
          <div class="text-[11px] text-slate-500 mt-1">${f.status === 'COMPLETED' ? 'Semua tahap selesai' : escapeHtml(f.current_step_label)}</div>
        </td>
        <td class="py-3 px-3 align-top">
          ${statusBadge}
        </td>
        <td class="py-3 px-4 align-top text-right whitespace-nowrap">
          <button onclick="openDetailModal('${escapeHtml(f.id)}')" class="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-medium">
            Detail / Proses
          </button>
          <button onclick="printFormById('${escapeHtml(f.id)}')" class="ml-1 p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600" title="Cetak / PDF">
            <i data-lucide="printer" class="w-3.5 h-3.5 inline"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');

  lucide.createIcons();
}

function buildFormSummaryText(f) {
  if (f.form_type === 'DPY') {
    const cust = escapeHtml(f.metadata?.customer_name || '—');
    const dp = formatRp(f.metadata?.dp_amount || f.total_value);
    const emailTag = f.metadata?.email_sent
      ? '<span class="text-emerald-700 font-medium">Email terkirim</span>'
      : '<span class="text-amber-700">Belum kirim email</span>';
    return `<div class="font-medium text-slate-900">${cust}</div><div class="font-mono-num text-[11px] text-slate-600">${dp} · ${emailTag}</div>`;
  }
  if (f.form_type === 'SJN') {
    const dest = escapeHtml(f.metadata?.destination_label || '—');
    const firstItem = f.items?.[0]?.name ? escapeHtml(f.items[0].name) : '—';
    return `<div class="font-medium text-slate-900 truncate">Tujuan: ${dest}</div><div class="text-[11px] text-slate-500 truncate">${f.total_items} item (${firstItem}${f.total_items > 1 ? ', ...' : ''})</div>`;
  }
  const firstItem = f.items?.[0]?.name ? escapeHtml(f.items[0].name) : '—';
  const valStr = Number(f.total_value) > 0 ? ` · <span class="font-mono-num">${formatRp(f.total_value)}</span>` : '';
  return `<div class="truncate font-medium text-slate-800">${firstItem}${f.total_items > 1 ? ` (+${f.total_items - 1} lainnya)` : ''}</div><div class="text-[11px] text-slate-500">${f.total_items} item${valStr}</div>`;
}

function renderStatusBadge(status) {
  switch (status) {
    case 'COMPLETED':
      return '<span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">Selesai</span>';
    case 'REVISION_REQUIRED':
      return '<span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-800 border border-rose-200">Perlu Koreksi</span>';
    case 'WAITING_APPROVAL':
    default:
      return '<span class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">Menunggu Approval</span>';
  }
}

// =========================================================================
// DETAIL, APPROVAL & KOREKSI MODAL
// =========================================================================
async function openDetailModal(formId) {
  const form = appState.forms.find(f => f.id === formId);
  if (!form) return;

  appState.currentModalFormId = formId;
  document.getElementById('m-doc-number').textContent = form.doc_number;
  document.getElementById('m-subtitle').textContent = `${form.form_title} · ${form.outlet_name} (${form.division}) · ${form.form_date}`;

  const badgeEl = document.getElementById('m-status-badge');
  badgeEl.outerHTML = renderStatusBadge(form.status).replace('<span ', '<span id="m-status-badge" ');

  const logs = typeof window.fetchDigitalFormLogsFromSupabase === 'function'
    ? await window.fetchDigitalFormLogsFromSupabase(formId)
    : [];

  renderDetailModalBody(form, logs);
  document.getElementById('detail-modal').classList.remove('hidden');
  lucide.createIcons();
}

function closeDetailModal() {
  document.getElementById('detail-modal').classList.add('hidden');
  appState.currentModalFormId = null;
}

function renderDetailModalBody(f, logs) {
  const body = document.getElementById('detail-modal-body');
  const steps = Array.isArray(f.workflow_steps) ? f.workflow_steps : [];
  const currentStep = steps[f.current_step_index];

  // 1. Revision Alert if needed
  let revisionBlock = '';
  if (f.status === 'REVISION_REQUIRED') {
    revisionBlock = `
      <div class="bg-rose-50 border border-rose-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div class="font-semibold text-rose-900">Dokumen Dikembalikan untuk Koreksi</div>
          <p class="text-rose-800 mt-0.5">Alasan: ${escapeHtml(f.revision_note || 'Perlu penyesuaian dengan fisik barang.')}</p>
        </div>
        <button onclick="startRevisionFromModal('${escapeHtml(f.id)}')" class="px-3.5 py-2 rounded-md bg-rose-700 hover:bg-rose-800 text-white font-medium shrink-0">
          Revisi &amp; Ajukan Ulang
        </button>
      </div>
    `;
  }

  // 2. Content Details (DPY vs Items)
  let detailContent = '';
  if (f.form_type === 'DPY') {
    const m = f.metadata || {};
    detailContent = `
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
        <div><div class="text-slate-500">Customer</div><div class="font-semibold text-slate-900 mt-0.5">${escapeHtml(m.customer_name || '—')}</div></div>
        <div><div class="text-slate-500">Email Customer</div><div class="font-medium text-slate-900 mt-0.5 break-all">${escapeHtml(m.customer_email || '—')}</div></div>
        <div><div class="text-slate-500">No. HP</div><div class="font-mono-num text-slate-900 mt-0.5">${escapeHtml(m.customer_phone || '—')}</div></div>
        <div><div class="text-slate-500">Tgl Event / Pax</div><div class="text-slate-900 mt-0.5">${escapeHtml(m.event_date || '—')} (${m.pax_count || 0} pax)</div></div>
        <div><div class="text-slate-500">Metode Bayar</div><div class="text-slate-900 mt-0.5">${escapeHtml(m.payment_method || '—')}</div></div>
        <div><div class="text-slate-500">Status Email</div><div class="mt-0.5 font-medium ${m.email_sent ? 'text-emerald-700' : 'text-amber-700'}">${m.email_sent ? 'Terkirim (' + formatDateTime(m.email_sent_at) + ')' : 'Belum dikirim'}</div></div>
        <div><div class="text-slate-500">Estimasi Total</div><div class="font-mono-num text-slate-900 mt-0.5">${formatRp(m.estimated_total)}</div></div>
        <div><div class="text-slate-500">Nominal DP</div><div class="font-mono-num font-semibold text-slate-900 mt-0.5">${formatRp(m.dp_amount)}</div></div>
        <div><div class="text-slate-500">Sisa Pelunasan</div><div class="font-mono-num text-slate-900 mt-0.5">${formatRp(m.remaining_balance)}</div></div>
      </div>
      <div class="flex flex-wrap items-center gap-2 pt-1">
        <button onclick="sendDownPaymentEmail('${escapeHtml(f.id)}')" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white font-medium">
          <i data-lucide="mail" class="w-3.5 h-3.5"></i>
          <span>Kirim Bukti DP ke Email Customer</span>
        </button>
        <span class="text-[11px] text-slate-500">Membuka aplikasi email (Outlook/Mail) dengan isi bukti DP terformat otomatis.</span>
      </div>
    `;
  } else {
    const def = FORM_DEFINITIONS[f.form_type];
    const sjnMeta = f.form_type === 'SJN' ? `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3 mb-3">
        <div><span class="text-slate-500">Tujuan Pengiriman:</span> <strong class="text-slate-900">${escapeHtml(f.metadata?.destination_label || '—')}</strong></div>
        <div><span class="text-slate-500">Kendaraan / Ekspedisi:</span> <strong class="text-slate-900">${escapeHtml(f.metadata?.vehicle_no || '—')}</strong></div>
      </div>
    ` : '';

    const items = Array.isArray(f.items) ? f.items : [];
    detailContent = `
      ${sjnMeta}
      <div class="border border-slate-200 rounded-lg overflow-x-auto">
        <table class="w-full text-left border-collapse min-w-[520px]">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <th class="py-2 px-3 w-8">#</th>
              <th class="py-2 px-3">Nama Barang / Bahan</th>
              <th class="py-2 px-3 text-right">Qty</th>
              <th class="py-2 px-3 text-right">${escapeHtml(def.extraColLabel)}</th>
              <th class="py-2 px-3">${escapeHtml(def.reasonColLabel)}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${items.map((it, idx) => `
              <tr>
                <td class="py-2 px-3 font-mono-num text-slate-400">${idx + 1}</td>
                <td class="py-2 px-3 font-medium text-slate-900">${escapeHtml(it.name)}</td>
                <td class="py-2 px-3 text-right font-mono-num">${escapeHtml(it.qty)} ${escapeHtml(it.unit)}</td>
                <td class="py-2 px-3 text-right font-mono-num">${f.form_type === 'SJN' ? escapeHtml(it.extra || '—') : formatRp(it.extra)}</td>
                <td class="py-2 px-3 text-slate-600">${escapeHtml(it.reason || '—')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // Optional Photo Preview
  const attachments = Array.isArray(f.attachments) ? f.attachments : [];
  const photoHtml = attachments.length > 0 ? `
    <div>
      <div class="font-semibold text-slate-800 mb-1.5">Lampiran Foto</div>
      <div class="flex flex-wrap gap-2">
        ${attachments.map(a => `<img src="${escapeHtml(a.data_url || a.url)}" alt="Lampiran" class="h-28 rounded border border-slate-200 object-cover">`).join('')}
      </div>
    </div>
  ` : '';

  // 3. Workflow Progress Timeline
  const timelineHtml = `
    <div class="space-y-2">
      <div class="font-semibold text-slate-800">Status Approval Bertingkat</div>
      <div class="grid grid-cols-1 sm:grid-cols-${Math.min(steps.length, 4)} gap-2">
        ${steps.map((s, idx) => {
          const isDone = s.status === 'done';
          const isActive = f.status === 'WAITING_APPROVAL' && idx === f.current_step_index;
          return `
            <div class="p-2.5 rounded-md border ${isDone ? 'border-emerald-200 bg-emerald-50/40' : (isActive ? 'border-amber-300 bg-amber-50/50' : 'border-slate-200 bg-white')}">
              <div class="flex items-center justify-between gap-1">
                <span class="font-mono-num text-[10px] font-semibold text-slate-500">TAHAP ${idx + 1}</span>
                <span class="text-[10px] font-medium ${isDone ? 'text-emerald-700' : (isActive ? 'text-amber-700' : 'text-slate-400')}">${isDone ? 'Selesai' : (isActive ? 'Menunggu' : 'Belum')}</span>
              </div>
              <div class="font-medium text-slate-900 mt-1">${escapeHtml(s.label)}</div>
              <div class="text-[11px] text-slate-600 mt-1">${s.actor_name ? escapeHtml(s.actor_name) : '<span class="text-slate-400">Belum diproses</span>'}</div>
              <div class="text-[10px] text-slate-400 font-mono-num mt-0.5">${s.acted_at ? formatDateTime(s.acted_at) : '—'}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  // 4. Approval / Correction Action Box (if WAITING_APPROVAL)
  let actionBox = '';
  if (f.status === 'WAITING_APPROVAL' && currentStep) {
    actionBox = `
      <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
        <div>
          <div class="font-semibold text-slate-900">Aksi Tahap ${f.current_step_index + 1}: ${escapeHtml(currentStep.label)}</div>
          <p class="text-[11px] text-slate-500 mt-0.5">Peran yang bertugas: ${escapeHtml(currentStep.role_hint)}. Pastikan data sesuai barang fisik sebelum menyetujui.</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">Nama PIC (${escapeHtml(currentStep.label)}) *</label>
            <input id="act-pic-name" type="text" placeholder="Nama lengkap PIC" class="w-full text-xs border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:outline-none focus:border-slate-900">
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">PIN Verifikasi (4-6 digit) *</label>
            <input id="act-pic-pin" type="password" maxlength="6" inputmode="numeric" placeholder="••••" class="w-full text-xs font-mono-num border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:outline-none focus:border-slate-900">
          </div>
          <div>
            <label class="block text-[11px] font-medium text-slate-600 mb-1">Catatan / Alasan Koreksi</label>
            <input id="act-note" type="text" placeholder="Opsional saat setuju, wajib saat koreksi" class="w-full text-xs border border-slate-300 rounded-md px-2.5 py-2 bg-white focus:outline-none focus:border-slate-900">
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button onclick="processFormStep('${escapeHtml(f.id)}', 'REVISION')" class="px-3.5 py-2 rounded-md border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 font-medium">
            Ajukan Koreksi
          </button>
          <button onclick="processFormStep('${escapeHtml(f.id)}', 'APPROVE')" class="px-4 py-2 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white font-medium">
            Setujui / Terima Tahap Ini
          </button>
        </div>
      </div>
    `;
  }

  // 5. Audit Log History
  const logsHtml = `
    <div class="space-y-1.5 pt-2 border-t border-slate-200">
      <div class="font-semibold text-slate-800">Riwayat Audit (${logs.length})</div>
      ${logs.length === 0 ? '<div class="text-slate-400">Belum ada catatan log.</div>' : `
        <div class="divide-y divide-slate-100 border border-slate-200 rounded-md">
          ${logs.map(l => `
            <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <span class="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 mr-1.5">${escapeHtml(l.action)}</span>
                <span class="font-medium text-slate-800">${escapeHtml(l.actor_name)}</span>
                <span class="text-slate-500">(${escapeHtml(l.step_label)})</span>
                ${l.note ? `<div class="text-slate-600 mt-0.5">${escapeHtml(l.note)}</div>` : ''}
              </div>
              <div class="text-[10px] font-mono-num text-slate-400 shrink-0">${formatDateTime(l.created_at)}</div>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;

  body.innerHTML = `
    ${revisionBlock}
    ${detailContent}
    ${f.notes ? `<div class="text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2"><span class="font-medium text-slate-800">Catatan:</span> ${escapeHtml(f.notes)}</div>` : ''}
    ${photoHtml}
    ${timelineHtml}
    ${actionBox}
    ${logsHtml}
  `;
}

async function processFormStep(formId, decision) {
  const form = appState.forms.find(f => f.id === formId);
  if (!form) return;

  const picName = document.getElementById('act-pic-name')?.value.trim();
  const picPin = document.getElementById('act-pic-pin')?.value.trim();
  const note = document.getElementById('act-note')?.value.trim();

  if (!picName) {
    alert('Nama PIC wajib diisi untuk jejak audit.');
    return;
  }
  if (!picPin || picPin.length < 4) {
    alert('Masukkan PIN verifikasi pribadi (minimal 4 digit).');
    return;
  }

  const steps = JSON.parse(JSON.stringify(form.workflow_steps || []));
  const idx = form.current_step_index;
  const currentStep = steps[idx];
  const nowIso = new Date().toISOString();

  if (decision === 'REVISION') {
    if (!note) {
      alert('Alasan koreksi wajib diisi agar pembuat tahu bagian mana yang harus diperbaiki.');
      return;
    }

    steps[idx] = {
      ...currentStep,
      status: 'revision',
      actor_name: picName,
      acted_at: nowIso,
      note
    };

    const res = await window.updateDigitalFormInSupabase(formId, {
      status: 'REVISION_REQUIRED',
      revision_note: note,
      workflow_steps: steps
    }, {
      action: 'REVISION_REQUESTED',
      step_label: currentStep.label,
      actor_name: picName,
      actor_role: currentStep.role_hint,
      note
    });

    if (!res.success) {
      alert('Gagal mengajukan koreksi: ' + (res.error || 'Unknown error'));
      return;
    }

    await refreshForms();
    openDetailModal(formId);
    return;
  }

  // APPROVE / RECEIVE STEP
  steps[idx] = {
    ...currentStep,
    status: 'done',
    actor_name: picName,
    actor_pin_verified: true,
    acted_at: nowIso,
    note: note || 'Disetujui / diterima sesuai fisik'
  };

  const nextIdx = idx + 1;
  const isCompleted = nextIdx >= steps.length;

  let actionCode = 'APPROVED';
  if (currentStep.key === 'driver') actionCode = 'HANDED_OVER';
  else if (currentStep.key === 'receiver' || currentStep.key === 'accounting') actionCode = 'RECEIVED';

  const updates = {
    workflow_steps: steps,
    current_step_index: isCompleted ? idx : nextIdx,
    current_step_label: isCompleted ? 'Selesai' : steps[nextIdx].label,
    status: isCompleted ? 'COMPLETED' : 'WAITING_APPROVAL'
  };

  const res = await window.updateDigitalFormInSupabase(formId, updates, {
    action: actionCode,
    step_label: currentStep.label,
    actor_name: picName,
    actor_role: currentStep.role_hint,
    note: note || `Diverifikasi dengan PIN oleh ${picName}`
  });

  if (!res.success) {
    alert('Gagal memproses approval: ' + (res.error || 'Unknown error'));
    return;
  }

  await refreshForms();
  openDetailModal(formId);
}

// =========================================================================
// REVISION LOADER
// =========================================================================
function startRevisionFromModal(formId) {
  const f = appState.forms.find(x => x.id === formId);
  if (!f) return;

  closeDetailModal();
  appState.editingRevisionId = f.id;
  selectFormType(f.form_type);

  document.getElementById('edit-revision-banner').classList.remove('hidden');
  document.getElementById('edit-revision-docno').textContent = f.doc_number;
  document.getElementById('edit-revision-reason').textContent = `Catatan Koreksi: ${f.revision_note || '-'}`;
  document.getElementById('btn-submit-label').textContent = 'Simpan Revisi & Ajukan Ulang';

  document.getElementById('f-outlet').value = f.outlet_code;
  document.getElementById('f-division').value = f.division;
  document.getElementById('f-date').value = f.form_date;
  document.getElementById('f-creator').value = f.creator_name;
  document.getElementById('f-notes').value = f.notes || '';

  if (f.form_type === 'DPY') {
    const m = f.metadata || {};
    document.getElementById('f-dpy-customer').value = m.customer_name || '';
    document.getElementById('f-dpy-email').value = m.customer_email || '';
    document.getElementById('f-dpy-phone').value = m.customer_phone || '';
    document.getElementById('f-dpy-event-date').value = m.event_date || '';
    document.getElementById('f-dpy-pax').value = m.pax_count || '';
    document.getElementById('f-dpy-method').value = m.payment_method || 'Transfer Bank';
    document.getElementById('f-dpy-est-total').value = m.estimated_total || 0;
    document.getElementById('f-dpy-amount').value = m.dp_amount || 0;
    updateDpyBalance();
  } else {
    if (f.form_type === 'SJN') {
      const m = f.metadata || {};
      document.getElementById('f-sjn-dest-type').value = m.destination_type || 'OUTLET';
      toggleSjnDestination();
      if (m.destination_outlet) document.getElementById('f-sjn-dest-outlet').value = m.destination_outlet;
      else document.getElementById('f-sjn-dest-external').value = m.destination_label || '';
      document.getElementById('f-sjn-vehicle').value = m.vehicle_no || '';
    }
    const tbody = document.getElementById('items-tbody');
    tbody.innerHTML = '';
    (f.items || []).forEach(it => addItemRow(it));
    if (tbody.children.length === 0) addItemRow();
  }

  switchMainTab('create');
}

// =========================================================================
// DOWN PAYMENT EMAIL HANDLER
// =========================================================================
async function sendDownPaymentEmail(formId) {
  const f = appState.forms.find(x => x.id === formId);
  if (!f || f.form_type !== 'DPY') return;

  const m = f.metadata || {};
  const to = m.customer_email || '';
  const subject = `[RMB] Tanda Terima Down Payment — ${f.doc_number}`;
  const bodyLines = [
    `Yth. Bapak/Ibu ${m.customer_name || 'Customer'},`,
    '',
    `Berikut adalah konfirmasi tanda terima Down Payment (DP) Anda di ${f.outlet_name}:`,
    '',
    `No. Dokumen      : ${f.doc_number}`,
    `Tanggal          : ${f.form_date}`,
    `Tanggal Event    : ${m.event_date || '-'} (${m.pax_count || 0} pax)`,
    `Metode Bayar     : ${m.payment_method || '-'}`,
    `Estimasi Total   : ${formatRp(m.estimated_total)}`,
    `Nominal DP       : ${formatRp(m.dp_amount)}`,
    `Sisa Pelunasan   : ${formatRp(m.remaining_balance)}`,
    `Kasir / PIC      : ${f.creator_name}`,
    f.notes ? `Keterangan       : ${f.notes}` : '',
    '',
    'Mohon simpan email ini sebagai bukti pembayaran Down Payment yang sah.',
    'Terima kasih atas kepercayaan Anda.',
    '',
    `Hormat kami,`,
    `${f.outlet_name} — RMB Group`
  ].filter(line => line !== null);

  const mailtoUrl = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyLines.join('\n'))}`;
  window.location.href = mailtoUrl;

  // Mark email_sent = true in Supabase & advance step if still pending
  const nowIso = new Date().toISOString();
  const updatedMeta = { ...m, email_sent: true, email_sent_at: nowIso };
  const steps = JSON.parse(JSON.stringify(f.workflow_steps || []));
  if (steps[1] && steps[1].status !== 'done') {
    steps[1] = {
      ...steps[1],
      status: 'done',
      actor_name: m.customer_name || 'Customer',
      acted_at: nowIso,
      note: `Bukti DP dikirim ke ${to}`
    };
  }

  await window.updateDigitalFormInSupabase(formId, {
    metadata: updatedMeta,
    workflow_steps: steps,
    status: 'COMPLETED',
    current_step_index: 1,
    current_step_label: 'Selesai'
  }, {
    action: 'EMAIL_SENT',
    step_label: 'Penerima (Customer) & Email',
    actor_name: f.creator_name,
    actor_role: f.division,
    note: `Bukti Down Payment diteruskan ke email customer: ${to}`
  });

  await refreshForms();
  if (appState.currentModalFormId === formId) openDetailModal(formId);
}

// =========================================================================
// OFFICIAL PRINT FORMAT (A4)
// =========================================================================
function printCurrentModalForm() {
  if (appState.currentModalFormId) printFormById(appState.currentModalFormId);
}

function printFormById(formId) {
  const f = appState.forms.find(x => x.id === formId);
  if (!f) return;

  const printArea = document.getElementById('print-area');
  const steps = Array.isArray(f.workflow_steps) ? f.workflow_steps : [];
  const def = FORM_DEFINITIONS[f.form_type];

  let mainTableHtml = '';
  if (f.form_type === 'DPY') {
    const m = f.metadata || {};
    mainTableHtml = `
      <table style="width:100%; border-collapse:collapse; margin-top:12px;">
        <tr><td style="border:1px solid #334155; padding:6px 8px; width:35%; background:#f8fafc; font-weight:600;">Nama Customer</td><td style="border:1px solid #334155; padding:6px 8px;">${escapeHtml(m.customer_name || '-')}</td></tr>
        <tr><td style="border:1px solid #334155; padding:6px 8px; background:#f8fafc; font-weight:600;">Email / No. HP</td><td style="border:1px solid #334155; padding:6px 8px;">${escapeHtml(m.customer_email || '-')} / ${escapeHtml(m.customer_phone || '-')}</td></tr>
        <tr><td style="border:1px solid #334155; padding:6px 8px; background:#f8fafc; font-weight:600;">Tanggal Event &amp; Pax</td><td style="border:1px solid #334155; padding:6px 8px;">${escapeHtml(m.event_date || '-')} (${m.pax_count || 0} pax)</td></tr>
        <tr><td style="border:1px solid #334155; padding:6px 8px; background:#f8fafc; font-weight:600;">Metode Pembayaran</td><td style="border:1px solid #334155; padding:6px 8px;">${escapeHtml(m.payment_method || '-')}</td></tr>
        <tr><td style="border:1px solid #334155; padding:6px 8px; background:#f8fafc; font-weight:600;">Estimasi Total Tagihan</td><td style="border:1px solid #334155; padding:6px 8px; font-family:monospace;">${formatRp(m.estimated_total)}</td></tr>
        <tr><td style="border:1px solid #334155; padding:6px 8px; background:#f8fafc; font-weight:700;">NOMINAL DOWN PAYMENT</td><td style="border:1px solid #334155; padding:6px 8px; font-family:monospace; font-weight:700; font-size:13px;">${formatRp(m.dp_amount)}</td></tr>
        <tr><td style="border:1px solid #334155; padding:6px 8px; background:#f8fafc; font-weight:600;">Sisa Pelunasan Estimasi</td><td style="border:1px solid #334155; padding:6px 8px; font-family:monospace;">${formatRp(m.remaining_balance)}</td></tr>
      </table>
    `;
  } else {
    const items = Array.isArray(f.items) ? f.items : [];
    const sjnHeader = f.form_type === 'SJN' ? `
      <div style="margin-top:8px; padding:6px 8px; border:1px solid #334155; background:#f8fafc;">
        <strong>Tujuan Pengiriman:</strong> ${escapeHtml(f.metadata?.destination_label || '-')} &nbsp;|&nbsp;
        <strong>Kendaraan / Ekspedisi:</strong> ${escapeHtml(f.metadata?.vehicle_no || '-')}
      </div>
    ` : '';

    mainTableHtml = `
      ${sjnHeader}
      <table style="width:100%; border-collapse:collapse; margin-top:10px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #334155; padding:6px; width:30px; text-align:center;">No</th>
            <th style="border:1px solid #334155; padding:6px; text-align:left;">Nama Barang / Bahan</th>
            <th style="border:1px solid #334155; padding:6px; width:75px; text-align:right;">Qty</th>
            <th style="border:1px solid #334155; padding:6px; width:105px; text-align:right;">${escapeHtml(def.extraColLabel)}</th>
            <th style="border:1px solid #334155; padding:6px; text-align:left;">${escapeHtml(def.reasonColLabel)}</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((it, idx) => `
            <tr>
              <td style="border:1px solid #334155; padding:5px 6px; text-align:center;">${idx + 1}</td>
              <td style="border:1px solid #334155; padding:5px 6px;">${escapeHtml(it.name)}</td>
              <td style="border:1px solid #334155; padding:5px 6px; text-align:right; font-family:monospace;">${escapeHtml(it.qty)} ${escapeHtml(it.unit)}</td>
              <td style="border:1px solid #334155; padding:5px 6px; text-align:right; font-family:monospace;">${f.form_type === 'SJN' ? escapeHtml(it.extra || '-') : formatRp(it.extra)}</td>
              <td style="border:1px solid #334155; padding:5px 6px;">${escapeHtml(it.reason || '-')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  const sigCols = steps.map(s => `
    <td style="border:1px solid #334155; padding:8px; width:${Math.floor(100 / steps.length)}%; vertical-align:top; text-align:center;">
      <div style="font-weight:700; font-size:10px; text-transform:uppercase;">${escapeHtml(s.label)}</div>
      <div style="height:44px; display:flex; align-items:center; justify-content:center; font-size:10px; color:#475569;">
        ${s.status === 'done' ? '<span style="border:1px solid #059669; color:#059669; padding:2px 6px; font-weight:700;">VERIFIED DIGITAL</span>' : ''}
      </div>
      <div style="font-weight:700; border-top:1px solid #94a3b8; padding-top:4px;">${escapeHtml(s.actor_name || '( ........................ )')}</div>
      <div style="font-size:9px; color:#64748b; font-family:monospace; margin-top:2px;">${s.acted_at ? formatDateTime(s.acted_at) : ''}</div>
    </td>
  `).join('');

  printArea.innerHTML = `
    <div style="border:2px solid #0f172a; padding:14px;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f172a; padding-bottom:10px;">
        <div>
          <div style="font-size:16px; font-weight:800; letter-spacing:0.03em;">RMB OPERATIONAL PORTAL</div>
          <div style="font-size:13px; font-weight:700; margin-top:2px; text-transform:uppercase;">${escapeHtml(f.form_title)}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:13px; font-weight:800; font-family:monospace;">${escapeHtml(f.doc_number)}</div>
          <div style="font-size:10px; margin-top:2px;">Tanggal: ${escapeHtml(f.form_date)} | Status: ${escapeHtml(f.status)}</div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; margin-top:10px; font-size:11px;">
        <div><strong>Outlet / Lokasi:</strong> ${escapeHtml(f.outlet_name)}</div>
        <div><strong>Divisi Pembuat:</strong> ${escapeHtml(f.division)}</div>
        <div><strong>PIC Pembuat:</strong> ${escapeHtml(f.creator_name)}</div>
      </div>

      ${mainTableHtml}

      ${f.notes ? `<div style="margin-top:10px; padding:6px 8px; border:1px solid #94a3b8;"><strong>Catatan:</strong> ${escapeHtml(f.notes)}</div>` : ''}

      <table style="width:100%; border-collapse:collapse; margin-top:18px;">
        <tr>${sigCols}</tr>
      </table>

      <div style="margin-top:10px; font-size:9px; color:#64748b; display:flex; justify-content:space-between;">
        <span>Dicetak dari RMB Digital Forms Portal</span>
        <span>Waktu cetak: ${formatDateTime(new Date().toISOString())}</span>
      </div>
    </div>
  `;

  window.print();
}

// =========================================================================
// EXPORT CSV (HO LEADER ONLY)
// =========================================================================
function exportDigitalFormsCSV() {
  if (appState.accessMode !== 'ho' || appState.hoRole !== 'HO_LEADER') {
    alert('Hanya HO Leader yang memiliki izin untuk mengunduh/export data.');
    return;
  }

  const rows = getFilteredForms();
  if (rows.length === 0) {
    alert('Tidak ada data untuk di-export.');
    return;
  }

  let csv = 'NO_DOKUMEN,JENIS_FORM,TANGGAL,OUTLET,DIVISI,PEMBUAT,STATUS,TAHAP_SAAT_INI,TOTAL_ITEM,TOTAL_NILAI,TUJUAN_ATAU_CUSTOMER,CATATAN\n';
  rows.forEach(f => {
    const target = f.form_type === 'DPY'
      ? (f.metadata?.customer_name || '')
      : (f.metadata?.destination_label || '');
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    csv += [
      esc(f.doc_number),
      esc(f.form_title),
      esc(f.form_date),
      esc(f.outlet_name),
      esc(f.division),
      esc(f.creator_name),
      esc(f.status),
      esc(f.current_step_label),
      f.total_items || 0,
      f.total_value || 0,
      esc(target),
      esc(f.notes || '')
    ].join(',') + '\n';
  });

  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `RMB_Digital_Forms_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
