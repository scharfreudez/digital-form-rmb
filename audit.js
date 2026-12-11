// Logic for Audit Bahan Baku & WIP (audit.js)

let auditState = {
  id: '',
  outlet: 'DP Mall Semarang',
  inisialOutlet: 'DPMS',
  outletFullLabel: 'DPMS_DP Mall Semarang',
  tanggal: '',
  auditor: '',
  saksi: '',
  bahanNama: 'WIP - Isian Nasi Bakar Ayam Suwir',
  satuan: 'gram',
  menuList: [
    { nama: 'Nasi Bakar Ayam Pedas', porsi: 75, satuan: 'gr' },
    { nama: 'Nasi Bakar Ayam Jamur', porsi: 75, satuan: 'gr' }
  ],
  frozen: { berat: '', photo: null, mandatory: true },
  thawing: { berat: '', suhu: '', durasi: '', photo: null, mandatory: true },
  additives: [],
  additiveMandatory: false,
  cook: { berat: '', suhu: '', durasi: '', photo: null, mandatory: true },
  utensil: {
    nama: 'Centong Takar Ungu Standar #70',
    volume: 70,
    satuan: 'gr',
    photo: null,
    mandatory: true
  },
  serving: { porsiSop: 75, porsiAktual: '', photo: null, mandatory: true },
  hoNotes: ''
};

document.addEventListener('DOMContentLoaded', () => {
  initClock();
  initDatesAndId();
  initAuditOutletDropdown();
  renderMenuList();
  renderAdditiveList();
  loadSavedDraft();
  calculateAuditProcess();
  lucide.createIcons();
});

function initAuditOutletDropdown() {
  const select = document.getElementById('audit-outlet-select');
  if (!select) return;

  select.innerHTML = '';
  const outletsList = (typeof MASTER_OUTLETS !== 'undefined' && MASTER_OUTLETS && MASTER_OUTLETS.length > 0)
    ? MASTER_OUTLETS
    : (window.MASTER_OUTLETS && window.MASTER_OUTLETS.length > 0)
    ? window.MASTER_OUTLETS
    : [
      { kode: 'DPMS', branch: 'DP Mall Semarang', label: 'DPMS_DP Mall Semarang' }
    ];

  outletsList.forEach(item => {
    const opt = document.createElement('option');
    opt.value = item.label; // Format: [Inisial]_[Nama Outlet]
    opt.textContent = item.label;
    if (item.kode === 'DPMS') {
      opt.selected = true;
    }
    select.appendChild(opt);
  });

  onAuditOutletChange(select.value);
}

function onAuditOutletChange(fullLabel) {
  if (!fullLabel) return;
  auditState.outletFullLabel = fullLabel;

  const parts = fullLabel.split('_');
  const kode = parts[0];
  const branch = parts.slice(1).join('_');

  auditState.inisialOutlet = kode;
  auditState.outlet = branch;
  saveAuditDraft(false);
}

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

function initDatesAndId() {
  const today = new Date().toISOString().split('T')[0];
  const rand = Math.floor(1000 + Math.random() * 9000);
  const auditId = `AUD-${today.replace(/-/g, '')}-${rand}`;

  auditState.id = auditId;
  auditState.tanggal = today;

  document.getElementById('audit-report-id').textContent = `ID: ${auditId}`;
  document.getElementById('audit-tanggal').value = today;
}

// ==========================================
// DAFTAR MENU MAPPING (EXCEL IMPORT & MANUAL)
// ==========================================
function renderMenuList() {
  const container = document.getElementById('audit-menu-list');
  const countBadge = document.getElementById('menu-count-badge');
  container.innerHTML = '';

  countBadge.textContent = auditState.menuList.length;

  if (auditState.menuList.length === 0) {
    container.innerHTML = `
      <div class="text-center py-4 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-400">
        Belum ada menu terdaftar. Klik "+ Tambah Baris Menu Manual" atau gunakan "Upload List Menu (Excel)".
      </div>
    `;
    return;
  }

  auditState.menuList.forEach((m, idx) => {
    const row = document.createElement('div');
    row.className = 'flex items-center space-x-2 text-xs bg-slate-50/50 p-1.5 rounded-lg border border-slate-200';
    row.innerHTML = `
      <span class="w-5 text-center text-slate-400 font-mono text-[11px]">${idx + 1}.</span>
      <input type="text" value="${m.nama}" placeholder="Nama Menu (cth: Nasi Bakar Ayam Pedas)" 
        oninput="updateMenuItem(${idx}, 'nama', this.value)"
        class="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-medium focus:ring-2 focus:ring-teal-500 focus:outline-none">
      
      <div class="relative w-28">
        <input type="number" step="0.1" value="${m.porsi}" placeholder="75" 
          oninput="updateMenuItem(${idx}, 'porsi', this.value)"
          class="w-full pl-2.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-right font-mono font-bold focus:ring-2 focus:ring-teal-500 focus:outline-none">
        <span class="absolute right-2 top-1.5 text-[10px] text-slate-400 font-bold">${m.satuan || 'gr'}</span>
      </div>

      <button type="button" onclick="removeMenuItem(${idx})" class="p-1.5 text-slate-400 hover:text-rose-600 transition" title="Hapus Menu">
        <i data-lucide="trash-2" class="w-4 h-4"></i>
      </button>
    `;
    container.appendChild(row);
  });

  lucide.createIcons();
}

function addAuditMenuRow() {
  auditState.menuList.push({ nama: '', porsi: 75, satuan: 'gr' });
  renderMenuList();
  saveAuditDraft(false);
}

function removeMenuItem(idx) {
  auditState.menuList.splice(idx, 1);
  renderMenuList();
  saveAuditDraft(false);
}

function updateMenuItem(idx, field, val) {
  if (auditState.menuList[idx]) {
    auditState.menuList[idx][field] = field === 'porsi' ? (parseFloat(val) || 0) : val;
    saveAuditDraft(false);
  }
}

// 1. Download Template Excel (CSV format yang otomatis terbuka rapi di Microsoft Excel)
function downloadMenuTemplateExcel() {
  const csvContent = 
`Nama_Menu,Gramasi_Porsi,Satuan,Kategori_Menu
Nasi Bakar Ayam Pedas,75,gr,Makanan Utama
Nasi Bakar Ayam Jamur,75,gr,Makanan Utama
Lemper Ayam Bakar,40,gr,Snack
Ayam Geprek Sambal Matah,90,gr,Ala Carte`;

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Template_Menu_Audit_Bahan_HO.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  showToast('Template Excel berhasil diunduh. Silakan isi dan upload kembali.', 'success');
}

// 2. Trigger & Parse Upload File Excel / CSV
function triggerMenuExcelUpload() {
  const input = document.getElementById('menu-excel-file-input');
  if (input) input.click();
}

function handleMenuExcelUpload(input) {
  if (!input.files || !input.files[0]) return;
  const file = input.files[0];
  const reader = new FileReader();

  reader.onload = function(e) {
    const text = e.target.result;
    parseMenuCSV(text);
    input.value = ''; // reset input
  };

  reader.readAsText(file);
}

function parseMenuCSV(text) {
  const lines = text.split(/\r\n|\n/);
  const newItems = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    // Split by comma or semicolon
    const delimiter = line.includes(';') ? ';' : ',';
    const cols = line.split(delimiter).map(c => c.replace(/^["']|["']$/g, '').trim());

    // Skip header row if contains 'Nama_Menu' or 'Menu'
    if (i === 0 && (cols[0].toLowerCase().includes('nama') || cols[0].toLowerCase().includes('menu'))) {
      continue;
    }

    if (cols[0]) {
      const nama = cols[0];
      const porsi = parseFloat(cols[1]) || 75;
      const satuan = cols[2] || 'gr';
      newItems.push({ nama, porsi, satuan });
    }
  }

  if (newItems.length > 0) {
    auditState.menuList = newItems;
    renderMenuList();
    saveAuditDraft(false);
    showToast(`Berhasil mengimpor ${newItems.length} menu dari file Excel!`, 'success');
  } else {
    alert('File kosong atau format tidak sesuai. Pastikan menggunakan template yang telah disediakan.');
  }
}

// ==========================================
// TAHAPAN AUDIT PROSES & FOTO
// ==========================================
function updateStepMandatory(step) {
  const toggle = document.getElementById(`toggle-mandatory-${step}`);
  const isChecked = toggle ? toggle.checked : true;
  
  if (step === 'additive') {
    auditState.additiveMandatory = isChecked;
  } else {
    auditState[step].mandatory = isChecked;
  }

  const card = document.getElementById(`card-step-${step}`);
  if (card) {
    const star = card.querySelector('.photo-req-star');
    if (star) star.style.display = isChecked ? 'inline' : 'none';
  }

  saveAuditDraft(false);
}

function triggerPhotoUpload(inputId) {
  const input = document.getElementById(inputId);
  if (input) input.click();
}

function handleStepPhoto(step, input) {
  if (input.files && input.files[0]) {
    compressImage(input.files[0], (base64) => {
      auditState[step].photo = base64;
      renderStepPhotoPreview(step, base64);
      showToast(`Foto tahap ${step.toUpperCase()} berhasil disimpan`, 'success');
      saveAuditDraft(false);
    });
  }
}

function renderStepPhotoPreview(step, base64) {
  const box = document.getElementById(`preview-${step}`);
  if (!box) return;

  const timestamp = new Date().toLocaleTimeString('id-ID');
  box.className = 'photo-preview-active';
  box.onclick = () => viewPhotoModal(base64, `Foto Tahap Audit: ${step.toUpperCase()}`);
  box.innerHTML = `
    <img src="${base64}" class="photo-preview-img">
    <div class="photo-preview-overlay">
      <div class="photo-watermark">
        <i data-lucide="map-pin" class="w-2.5 h-2.5"></i>
        <span>Semarang • ${timestamp}</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-[10px] bg-black/60 px-1.5 py-0.5 rounded text-white font-mono">Bukti Sah</span>
        <button type="button" onclick="event.stopPropagation(); removeStepPhoto('${step}')" class="photo-action-btn">
          Hapus
        </button>
      </div>
    </div>
  `;
  lucide.createIcons();
}

function removeStepPhoto(step) {
  auditState[step].photo = null;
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

// Additives (Tahap 3)
function renderAdditiveList() {
  const container = document.getElementById('additive-list');
  container.innerHTML = '';

  auditState.additives.forEach((add, idx) => {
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
  auditState.additives.push({ nama: '', berat: '', photo: null });
  renderAdditiveList();
  saveAuditDraft(false);
}

function removeAdditiveRow(idx) {
  auditState.additives.splice(idx, 1);
  renderAdditiveList();
  saveAuditDraft(false);
}

function updateAdditive(idx, field, val) {
  if (auditState.additives[idx]) {
    auditState.additives[idx][field] = field === 'berat' ? (parseFloat(val) || 0) : val;
    calculateAuditProcess();
    saveAuditDraft(false);
  }
}

function handleAdditivePhoto(idx, input) {
  if (input.files && input.files[0]) {
    compressImage(input.files[0], (base64) => {
      auditState.additives[idx].photo = base64;
      renderAdditiveList();
      showToast('Foto bahan campuran disimpan', 'success');
      saveAuditDraft(false);
    });
  }
}

// Calculations
function calculateAuditProcess() {
  const frozen = parseFloat(document.getElementById('audit-berat-frozen').value) || 0;
  const thawing = parseFloat(document.getElementById('audit-berat-thawing').value) || 0;
  const cooked = parseFloat(document.getElementById('audit-berat-masak').value) || 0;
  const sopPorsi = parseFloat(document.getElementById('audit-porsi-sop').value) || 75;
  const actPorsi = parseFloat(document.getElementById('audit-porsi-aktual').value) || 0;

  // Additives sum
  let sumAdditives = 0;
  auditState.additives.forEach(a => sumAdditives += Number(a.berat) || 0);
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

// ==========================================
// VALIDATION & SUBMIT
// ==========================================
function validateAuditForm() {
  const errors = [];
  const auditor = document.getElementById('audit-auditor').value.trim();
  const bahan = document.getElementById('audit-bahan-nama').value.trim();
  const utensilNama = document.getElementById('audit-utensil-nama').value.trim();
  const utensilVolume = parseFloat(document.getElementById('audit-utensil-volume').value);
  const frozen = parseFloat(document.getElementById('audit-berat-frozen').value);
  const thawing = parseFloat(document.getElementById('audit-berat-thawing').value);
  const cooked = parseFloat(document.getElementById('audit-berat-masak').value);
  const actPorsi = parseFloat(document.getElementById('audit-porsi-aktual').value);

  if (!auditor) errors.push('Nama Auditor HO (Accounting) wajib diisi.');
  if (!bahan) errors.push('Nama Bahan Baku / WIP yang diaudit wajib diisi.');
  if (!utensilNama) errors.push('Nama Barang / Utensil Takar (Tahap 5) wajib diisi.');
  if (isNaN(utensilVolume) || utensilVolume <= 0) errors.push('Kapasitas/Volume Utensil (Tahap 5) wajib diisi.');
  if (isNaN(frozen) || frozen <= 0) errors.push('Berat Frozen wajib diisi.');
  if (isNaN(thawing) || thawing <= 0) errors.push('Berat Setelah Thawing wajib diisi.');
  if (isNaN(cooked) || cooked <= 0) errors.push('Berat After Masak wajib diisi.');
  if (isNaN(actPorsi) || actPorsi <= 0) errors.push('Sampel Gramasi Serving Aktual wajib diisi.');

  if (auditState.frozen.mandatory && !auditState.frozen.photo) {
    errors.push('Foto Tahap 1 (Frozen di timbangan) wajib diambil.');
  }
  if (auditState.thawing.mandatory && !auditState.thawing.photo) {
    errors.push('Foto Tahap 2 (Setelah Thawing di timbangan) wajib diambil.');
  }
  if (auditState.cook.mandatory && !auditState.cook.photo) {
    errors.push('Foto Tahap 4 (After Masak di timbangan) wajib diambil.');
  }
  if (auditState.utensil.mandatory && !auditState.utensil.photo) {
    errors.push('Foto Tahap 5 (Utensil/Alat Serving) wajib diambil.');
  }
  if (auditState.serving.mandatory && !auditState.serving.photo) {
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
    showToast('Harap lengkapi seluruh checklist audit & foto wajib', 'error');
    return;
  }

  errorBox.classList.add('hidden');

  const record = {
    id: auditState.id,
    type: 'audit_bahan_wip',
    outlet: auditState.outlet,
    inisialOutlet: auditState.inisialOutlet,
    outletFullLabel: auditState.outletFullLabel,
    tanggal: document.getElementById('audit-tanggal').value,
    auditor: document.getElementById('audit-auditor').value,
    saksi: document.getElementById('audit-saksi').value,
    bahanNama: document.getElementById('audit-bahan-nama').value,
    satuan: document.getElementById('audit-satuan').value,
    menuList: JSON.parse(JSON.stringify(auditState.menuList)),
    beratFrozen: parseFloat(document.getElementById('audit-berat-frozen').value) || 0,
    beratThawing: parseFloat(document.getElementById('audit-berat-thawing').value) || 0,
    suhuThawing: parseFloat(document.getElementById('audit-suhu-thawing').value) || 0,
    durasiThawing: parseFloat(document.getElementById('audit-durasi-thawing').value) || 0,
    additives: JSON.parse(JSON.stringify(auditState.additives)),
    beratMasak: parseFloat(document.getElementById('audit-berat-masak').value) || 0,
    suhuMasak: parseFloat(document.getElementById('audit-suhu-masak').value) || 0,
    durasiMasak: parseFloat(document.getElementById('audit-durasi-masak').value) || 0,
    utensil: {
      nama: document.getElementById('audit-utensil-nama').value,
      volume: parseFloat(document.getElementById('audit-utensil-volume').value) || 0,
      satuan: document.getElementById('audit-utensil-satuan').value
    },
    porsiSop: parseFloat(document.getElementById('audit-porsi-sop').value) || 75,
    porsiAktual: parseFloat(document.getElementById('audit-porsi-aktual').value) || 0,
    photos: {
      frozen: auditState.frozen.photo,
      thawing: auditState.thawing.photo,
      cook: auditState.cook.photo,
      utensil: auditState.utensil.photo,
      serving: auditState.serving.photo
    },
    hoNotes: document.getElementById('audit-ho-notes').value,
    timestamp: new Date().toISOString()
  };

  showToast('Menyinkronkan laporan audit ke Supabase Cloud...', 'info');

  let cloudSynced = false;
  if (typeof window.syncAuditReportToSupabase === 'function') {
    try {
      const syncRes = await window.syncAuditReportToSupabase(record);
      cloudSynced = syncRes && syncRes.success;
    } catch (e) {
      console.warn("Supabase audit sync warning:", e);
    }
  }

  record.cloudSynced = cloudSynced;

  const existing = JSON.parse(localStorage.getItem('submitted_audit_reports') || '[]');
  existing.unshift(record);
  localStorage.setItem('submitted_audit_reports', JSON.stringify(existing));
  localStorage.removeItem('draft_audit_report');

  showToast(cloudSynced ? 'Laporan Audit Berhasil Disimpan ke Supabase Cloud!' : 'Laporan Audit Disimpan ke Database Lokal.', 'success');
  
  setTimeout(() => {
    const cloudNote = cloudSynced ? '\n☁️ Sinkronisasi Cloud: BERHASIL (Supabase Database & Storage)' : '';
    alert(`[SUKSES] Laporan Audit Lapangan ${record.id} (${record.bahanNama} - ${record.outletFullLabel}) berhasil disubmit.${cloudNote}\n\nData telah disimpan dan siap diakses tim HO Accounting.`);
    window.location.reload();
  }, 600);
}

function saveAuditDraft(manual = false) {
  auditState.tanggal = document.getElementById('audit-tanggal').value;
  auditState.auditor = document.getElementById('audit-auditor').value;
  auditState.saksi = document.getElementById('audit-saksi').value;
  auditState.bahanNama = document.getElementById('audit-bahan-nama').value;
  auditState.satuan = document.getElementById('audit-satuan').value;
  auditState.frozen.berat = document.getElementById('audit-berat-frozen').value;
  auditState.thawing.berat = document.getElementById('audit-berat-thawing').value;
  auditState.thawing.suhu = document.getElementById('audit-suhu-thawing').value;
  auditState.thawing.durasi = document.getElementById('audit-durasi-thawing').value;
  auditState.cook.berat = document.getElementById('audit-berat-masak').value;
  auditState.cook.suhu = document.getElementById('audit-suhu-masak').value;
  auditState.cook.durasi = document.getElementById('audit-durasi-masak').value;
  
  auditState.utensil.nama = document.getElementById('audit-utensil-nama').value;
  auditState.utensil.volume = document.getElementById('audit-utensil-volume').value;
  auditState.utensil.satuan = document.getElementById('audit-utensil-satuan').value;

  auditState.serving.porsiSop = document.getElementById('audit-porsi-sop').value;
  auditState.serving.porsiAktual = document.getElementById('audit-porsi-aktual').value;
  auditState.hoNotes = document.getElementById('audit-ho-notes').value;

  localStorage.setItem('draft_audit_report', JSON.stringify(auditState));
  
  const ind = document.getElementById('draft-text');
  if (ind) ind.textContent = 'Draft Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (manual) {
    showToast('Draft audit bahan baku berhasil disimpan di perangkat.', 'success');
  }
}

function loadSavedDraft() {
  const draft = localStorage.getItem('draft_audit_report');
  if (draft) {
    try {
      const parsed = JSON.parse(draft);
      auditState = { ...auditState, ...parsed };
      
      const select = document.getElementById('audit-outlet-select');
      if (select && auditState.outletFullLabel) {
        select.value = auditState.outletFullLabel;
        onAuditOutletChange(select.value);
      }
      document.getElementById('audit-tanggal').value = auditState.tanggal || '';
      document.getElementById('audit-auditor').value = auditState.auditor || '';
      document.getElementById('audit-saksi').value = auditState.saksi || '';
      document.getElementById('audit-bahan-nama').value = auditState.bahanNama || '';
      document.getElementById('audit-satuan').value = auditState.satuan || 'gram';
      document.getElementById('audit-berat-frozen').value = auditState.frozen.berat || '';
      document.getElementById('audit-berat-thawing').value = auditState.thawing.berat || '';
      document.getElementById('audit-suhu-thawing').value = auditState.thawing.suhu || '';
      document.getElementById('audit-durasi-thawing').value = auditState.thawing.durasi || '';
      document.getElementById('audit-berat-masak').value = auditState.cook.berat || '';
      document.getElementById('audit-suhu-masak').value = auditState.cook.suhu || '';
      document.getElementById('audit-durasi-masak').value = auditState.cook.durasi || '';
      
      document.getElementById('audit-utensil-nama').value = auditState.utensil.nama || 'Centong Takar Ungu Standar #70';
      document.getElementById('audit-utensil-volume').value = auditState.utensil.volume || 70;
      document.getElementById('audit-utensil-satuan').value = auditState.utensil.satuan || 'gr';

      document.getElementById('audit-porsi-sop').value = auditState.serving.porsiSop || 75;
      document.getElementById('audit-porsi-aktual').value = auditState.serving.porsiAktual || '';
      document.getElementById('audit-ho-notes').value = auditState.hoNotes || '';

      ['frozen', 'thawing', 'cook', 'utensil', 'serving'].forEach(st => {
        if (auditState[st].photo) {
          renderStepPhotoPreview(st, auditState[st].photo);
        }
      });

      renderMenuList();
      renderAdditiveList();
      calculateAuditProcess();
    } catch (e) {
      console.error(e);
    }
  }
}

// ==========================================
// VISUAL GUIDES & UTILITIES
// ==========================================
const AUDIT_GUIDES = {
  'frozen': {
    title: 'Standar Foto Bahan Baku Frozen (Beku)',
    desc: 'Memastikan gramasi awal bahan beku sebelum terkena pencairan air.',
    good: ['Timbangan digital sudah di-TARE / NOL sebelum bahan ditaruh.', 'Layar digital timbangan terbaca tajam tanpa pantulan lampu.', 'Kemasan / label supplier tampak di samping bahan.'],
    bad: ['Timbangan belum di-nolkan (berat wadah ikut tertimbang).', 'Angka timbangan tertutup oleh tangan.', 'Bahan sudah mencair saat ditimbang.']
  },
  'thawing': {
    title: 'Standar Foto & Pencatatan Thawing',
    desc: 'Memantau kehilangan cairan (drip loss) dan suhu keamanan chiller.',
    good: ['Bahan ditiriskan dari air lelehan es sebelum ditimbang.', 'Termometer tusuk (probe) menancap di inti bahan.', 'Suhu terukur berada di 1°C s/d 4°C.'],
    bad: ['Menimbang bersama rendaman air lelehan es.', 'Thawing dipaksa memakai air panas (merusak tekstur).', 'Suhu melebihi 8°C.']
  },
  'cooking': {
    title: 'Standar Foto Hasil Masak (Yield)',
    desc: 'Mengukur rendemen olahan setelah melalui proses pemanasan.',
    good: ['Bahan matang ditimbang di wadah bersih terkalibrasi.', 'Suhu dan durasi masak dicatat akurat.', 'Tingkat kematangan seragam.'],
    bad: ['Minyak sisa gorengan ikut tertimbang tanpa ditiriskan.', 'Wadah panas merusak sensor timbangan digital.']
  },
  'utensil': {
    title: 'Standar Alat Takar / Utensil Serving',
    desc: 'Menjamin porsi seragam dengan alat takar standar bertanda kapasitas resmi.',
    good: ['Menggunakan centong / scoop porsi dengan label kode ukuran kapasitas.', 'Permukaan centong diisi peres rata, bukan menggunung.'],
    bad: ['Menggunakan sendok makan biasa tanpa standar volume.', 'Takaran dikira-kira dengan perasaan tangan.']
  },
  'serving': {
    title: 'Standar Uji Konsistensi Porsi Sajian',
    desc: 'Mengontrol deviasi gramasi aktual terhadap standar resep (SOP).',
    good: ['Piring saji di-tare 0 sebelum diisi bahan.', '1 porsi diciduk dengan utensil dan ditimbang langsung.', 'Deviasi berat maksimal +/- 2 gram.'],
    bad: ['Porsi ditambah atau dikurangi manual dengan tangan di atas timbangan.', 'Foto silau sehingga angka timbangan tidak terbaca.']
  }
};

function showVisualGuide(key) {
  const guide = AUDIT_GUIDES[key] || AUDIT_GUIDES['frozen'];
  document.getElementById('guide-modal-title').textContent = guide.title;
  document.getElementById('guide-modal-body').innerHTML = `
    <p class="text-slate-600">${guide.desc}</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      <div class="guide-card-good space-y-1.5">
        <div class="flex items-center space-x-1.5 text-teal-800 font-bold text-xs">
          <i data-lucide="check-circle" class="w-4 h-4 text-teal-600"></i>
          <span>Contoh Foto BENAR</span>
        </div>
        <ul class="text-slate-700 text-[11px] list-disc list-inside space-y-0.5">
          ${guide.good.map(p => `<li>${p}</li>`).join('')}
        </ul>
      </div>

      <div class="guide-card-bad space-y-1.5">
        <div class="flex items-center space-x-1.5 text-rose-800 font-bold text-xs">
          <i data-lucide="x-circle" class="w-4 h-4 text-rose-600"></i>
          <span>Contoh Foto SALAH</span>
        </div>
        <ul class="text-slate-700 text-[11px] list-disc list-inside space-y-0.5">
          ${guide.bad.map(p => `<li>${p}</li>`).join('')}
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

function viewPhotoModal(src, title) {
  document.getElementById('guide-modal-title').textContent = title;
  document.getElementById('guide-modal-body').innerHTML = `
    <div class="bg-black rounded-xl overflow-hidden flex items-center justify-center p-2">
      <img src="${src}" class="max-h-[60vh] object-contain rounded">
    </div>
    <div class="text-center text-slate-500 text-[11px]">Bukti Foto Audit Tersimpan di Perangkat</div>
  `;
  document.getElementById('modal-visual-guide').classList.remove('hidden');
  lucide.createIcons();
}

function compressImage(file, callback) {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = (event) => {
    const img = new Image();
    img.src = event.target.result;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX_WIDTH = 1000;
      let width = img.width;
      let height = img.height;

      if (width > MAX_WIDTH) {
        height *= MAX_WIDTH / width;
        width = MAX_WIDTH;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      // Watermark
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(10, height - 35, 340, 25);
      ctx.fillStyle = '#14b8a6';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`SEMARANG AUDIT • ${new Date().toLocaleString('id-ID')}`, 20, height - 18);

      callback(canvas.toDataURL('image/jpeg', 0.72));
    };
  };
}

function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');

  toastMsg.textContent = msg;
  toastIcon.innerHTML = type === 'success' 
    ? '<i data-lucide="check-circle" class="w-4 h-4 text-teal-400"></i>' 
    : '<i data-lucide="alert-octagon" class="w-4 h-4 text-rose-400"></i>';

  lucide.createIcons();

  toast.classList.remove('translate-y-20', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  setTimeout(() => {
    toast.classList.add('translate-y-20', 'opacity-0');
    toast.classList.remove('translate-y-0', 'opacity-100');
  }, 3200);
}
