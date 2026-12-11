// Logic for Kasir Closing & Penjualan Harian (kasir.js)
// Updated with Master Outlet Dropdown [Inisial]_[Nama Outlet] from Master Outlet.xlsx

const PAYMENT_METHODS = [
  { id: 'tunai', name: 'CASH (Uang Tunai)', isEdc: false, category: 'Tunai' },
  { id: 'edc_bcam', name: 'EDC (BCA M)', isEdc: true, category: 'EDC' },
  { id: 'edc_bca', name: 'EDC (BCA)', isEdc: true, category: 'EDC' },
  { id: 'edc_bni', name: 'EDC (BNI)', isEdc: true, category: 'EDC' },
  { id: 'edc_bri', name: 'EDC (BRI)', isEdc: true, category: 'EDC' },
  { id: 'edc_cim', name: 'EDC (CIM)', isEdc: true, category: 'EDC' },
  { id: 'edc_cimb', name: 'EDC (CIMB)', isEdc: true, category: 'EDC' },
  { id: 'edc_mandiri', name: 'EDC (MANDIRI)', isEdc: true, category: 'EDC' },
  { id: 'grab', name: 'Grab', isEdc: false, category: 'Online' },
  { id: 'gobiz', name: 'GO-BIZ', isEdc: false, category: 'Online' },
  { id: 'shopeepay', name: 'ShopeePay', isEdc: false, category: 'Online' },
  { id: 'member_deposit', name: 'MEMBER DEPOSIT', isEdc: false, category: 'Member' },
  { id: 'voucher_rmb', name: 'VOUCHER RMB', isEdc: false, category: 'Voucher' },
  { id: 'voucher_mall', name: 'VOUCHER MALL', isEdc: false, category: 'Voucher' },
];

let kasirState = {
  id: '',
  outlet: 'DP Mall Semarang',
  inisialOutlet: 'DPMS',
  outletFullLabel: 'DPMS_DP Mall Semarang',
  tanggal: '',
  isRevision: false,
  revisionOriginalId: null,
  revisionCount: 0,
  namaKasir: '',
  namaKasirShift2: '',
  namaSpv: '',
  payments: {},
  photos: {}, // methodId -> { base64, filename }
  vouchers: [], // array of { tipe, noAwal, noAkhir, totalLembar, notes }
  bapList: [],
  kasirNotes: '',
  spvPin: '',
  spvNotes: '',
  scannedPosReceipt: null,
  detectedPosData: {}
};

let pendingRevisionDate = '';

// Helper date functions (Timezone-safe YYYY-MM-DD)
function getLocalDateString(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayString() {
  return getLocalDateString(new Date());
}

function getYesterdayString() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getLocalDateString(yesterday);
}

// Ensure theme manager functions on window if not already defined in head
window.AVAILABLE_THEMES = window.AVAILABLE_THEMES || ['compact', 'linear-dark', 'split'];
if (typeof window.switchTheme !== 'function') {
  window.switchTheme = function(themeName) {
    if (typeof window.applyTheme === 'function') window.applyTheme(themeName, true);
  };
}

document.addEventListener('DOMContentLoaded', () => {
  initClock();
  initDatesAndId();
  switchActiveRole('kasir', false);
  if (typeof window.initTheme === 'function') window.initTheme();
  renderPaymentTable();
  renderVoucherTable();
  renderBapTable();
  loadSavedDraft();
  updateSampleFilenamePreview();
  lucide.createIcons();

  // Async load fresh authorizations from Supabase
  if (typeof window.fetchAllUsersAndOutletAuthorizations === 'function') {
    window.fetchAllUsersAndOutletAuthorizations().then(res => {
      if (res && res.accesses && res.accesses.length > 0) {
        activeAuthorizations = res.accesses.map(acc => {
          const profile = res.users.find(u => u.email === acc.user_email);
          return {
            user_email: acc.user_email,
            full_name: profile?.full_name || acc.user_email.split('@')[0],
            role: profile?.role || (acc.user_email.includes('spv') ? 'spv' : 'kasir'),
            outlet_code: acc.outlet_code,
            assigned_as: acc.assigned_as,
            notes: acc.notes || '',
            valid_until: acc.valid_until
          };
        });
        updateOutletDropdownForRole();
      }
    }).catch(e => console.warn("Background auth sync notice:", e));
  }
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

function initDatesAndId() {
  const today = getTodayString();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const reportId = `KSR-${today.replace(/-/g, '')}-${rand}`;

  kasirState.id = reportId;
  kasirState.tanggal = today;

  const idEl = document.getElementById('kasir-report-id');
  if (idEl) idEl.textContent = `ID: ${reportId}`;
  
  const dateInput = document.getElementById('kasir-tanggal');
  if (dateInput) {
    dateInput.value = today;
    dateInput.max = today; // Disallow choosing future dates
    dateInput.addEventListener('change', (e) => {
      onClosingDateChange(e.target.value);
    });
  }
}

// =========================================================================
// CLOSING DATE RESTRICTIONS & REVISION WORKFLOW
// Policy: Default is today or max H-1. If < H-1, trigger warning & revision mode
// =========================================================================
function onClosingDateChange(newDate) {
  if (!newDate) {
    resetClosingDateToToday();
    return;
  }

  const today = getTodayString();
  const yesterday = getYesterdayString();

  if (newDate > today) {
    showToast('Tanggal penutupan tidak boleh di masa depan. Direset ke hari ini.', 'error');
    resetClosingDateToToday();
    return;
  }

  if (newDate < yesterday) {
    if (!kasirState.isRevision) {
      pendingRevisionDate = newDate;
      showDateWarningModal(newDate);
      return;
    } else {
      kasirState.tanggal = newDate;
      updateRevisionBannerText(newDate);
    }
  } else {
    if (kasirState.isRevision) {
      cancelRevisionMode(false);
      showToast(`Kembali ke laporan closing normal (${newDate === today ? 'Hari ini' : 'Kemarin H-1'}).`, 'info');
    }
    kasirState.tanggal = newDate;
  }

  updateSampleFilenamePreview();
  refreshAllPhotoFilenames();
  reverifyAllPhotoDates();
  saveKasirDraft(false);
}

function showDateWarningModal(selectedDate) {
  const modal = document.getElementById('modal-date-warning');
  const descEl = document.getElementById('modal-date-warning-desc');
  if (descEl) {
    descEl.textContent = `Tanggal yang Anda pilih (${selectedDate}) lebih lampau dari kemarin (H-1: ${getYesterdayString()}). Pembuatan laporan closing baru hanya diizinkan untuk hari ini atau kemarin (H-1).`;
  }
  if (modal) {
    modal.classList.remove('hidden');
    lucide.createIcons();
  }
}

function closeDateWarningModal() {
  const modal = document.getElementById('modal-date-warning');
  if (modal) modal.classList.add('hidden');
}

function handleRevisionConfirm() {
  closeDateWarningModal();
  const targetDate = pendingRevisionDate || document.getElementById('kasir-tanggal').value;
  enableRevisionMode(targetDate, true);
}

function setClosingDateYesterday() {
  closeDateWarningModal();
  const yesterday = getYesterdayString();
  const dateInput = document.getElementById('kasir-tanggal');
  if (dateInput) dateInput.value = yesterday;
  kasirState.tanggal = yesterday;
  cancelRevisionMode(false);
  updateSampleFilenamePreview();
  refreshAllPhotoFilenames();
  reverifyAllPhotoDates();
  saveKasirDraft(false);
  showToast(`Tanggal closing diatur ke kemarin (H-1: ${yesterday})`, 'info');
}

function resetClosingDateToToday() {
  closeDateWarningModal();
  const today = getTodayString();
  const dateInput = document.getElementById('kasir-tanggal');
  if (dateInput) dateInput.value = today;
  kasirState.tanggal = today;
  cancelRevisionMode(false);
  updateSampleFilenamePreview();
  refreshAllPhotoFilenames();
  reverifyAllPhotoDates();
  saveKasirDraft(false);
  showToast(`Tanggal closing direset ke hari ini (${today})`, 'info');
}

function enableRevisionMode(targetDate, checkExisting = true) {
  kasirState.isRevision = true;
  kasirState.tanggal = targetDate;
  const dateInput = document.getElementById('kasir-tanggal');
  if (dateInput) dateInput.value = targetDate;

  const badge = document.getElementById('date-revision-badge');
  if (badge) badge.classList.remove('hidden');
  const banner = document.getElementById('revision-mode-banner');
  if (banner) banner.classList.remove('hidden');

  let bannerMsg = `Mengedit laporan closing tanggal lampau (${targetDate}). Laporan akan dicatat sebagai REVISI.`;

  if (checkExisting) {
    const existingReport = findExistingSubmittedReport(targetDate, kasirState.inisialOutlet || kasirState.outlet);
    if (existingReport) {
      loadReportDataForRevision(existingReport);
      bannerMsg = `Mode Revisi aktif untuk Laporan ${existingReport.id} (${existingReport.outletFullLabel || existingReport.outlet}) tanggal ${targetDate}. Silakan perbaiki data.`;
      showToast(`Data closing ${existingReport.id} berhasil dimuat untuk revisi.`, 'success');
    } else {
      kasirState.revisionOriginalId = null;
      kasirState.revisionCount = 0;
      bannerMsg = `Mode Revisi aktif: Pembuatan laporan closing susulan untuk tanggal ${targetDate} (${kasirState.outletFullLabel || kasirState.outlet}).`;
      showToast(`Mode Revisi diaktifkan untuk tanggal ${targetDate}.`, 'info');
    }
  }

  updateRevisionBannerText(targetDate, bannerMsg);
  lucide.createIcons();
  updateSampleFilenamePreview();
  refreshAllPhotoFilenames();
  reverifyAllPhotoDates();
  saveKasirDraft(false);
}

function updateRevisionBannerText(targetDate, customMsg) {
  const textEl = document.getElementById('revision-banner-text');
  if (textEl) {
    textEl.textContent = customMsg || `Mengedit laporan closing tanggal lampau (${targetDate}). Laporan akan dicatat sebagai REVISI.`;
  }
}

function cancelRevisionMode(resetDate = true) {
  kasirState.isRevision = false;
  kasirState.revisionOriginalId = null;

  const badge = document.getElementById('date-revision-badge');
  if (badge) badge.classList.add('hidden');
  const banner = document.getElementById('revision-mode-banner');
  if (banner) banner.classList.add('hidden');

  if (resetDate) {
    const today = getTodayString();
    const dateInput = document.getElementById('kasir-tanggal');
    if (dateInput) dateInput.value = today;
    kasirState.tanggal = today;
    updateSampleFilenamePreview();
    refreshAllPhotoFilenames();
    reverifyAllPhotoDates();
    saveKasirDraft(false);
  }
}

function cancelRevisionModeAndResetToday() {
  cancelRevisionMode(true);
  showToast('Mode Revisi dibatalkan. Tanggal closing dikembalikan ke hari ini.', 'info');
}

function findExistingSubmittedReport(targetDate, outletIdentifier) {
  try {
    const submitted = JSON.parse(localStorage.getItem('submitted_kasir_reports') || '[]');
    return submitted.find(r => 
      r.tanggal === targetDate && 
      (r.inisialOutlet === outletIdentifier || r.outlet === outletIdentifier || r.outletFullLabel === outletIdentifier || (kasirState.outlet && r.outlet === kasirState.outlet))
    );
  } catch (e) {
    console.error(e);
    return null;
  }
}

function loadReportDataForRevision(report) {
  kasirState.revisionOriginalId = report.id;
  kasirState.revisionCount = (report.revisionCount || 0) + 1;
  kasirState.id = `KSR-${report.tanggal.replace(/-/g, '')}-REV${kasirState.revisionCount}`;
  const idEl = document.getElementById('kasir-report-id');
  if (idEl) idEl.textContent = `ID: ${kasirState.id} [REVISI]`;

  if (report.payments) kasirState.payments = JSON.parse(JSON.stringify(report.payments));
  if (report.vouchers) kasirState.vouchers = JSON.parse(JSON.stringify(report.vouchers));
  if (report.bapList) kasirState.bapList = JSON.parse(JSON.stringify(report.bapList));
  if (report.photos) kasirState.photos = JSON.parse(JSON.stringify(report.photos));

  if (report.namaKasir) {
    kasirState.namaKasir = report.namaKasir;
    document.getElementById('kasir-nama').value = report.namaKasir;
  }
  if (report.namaKasirShift2 && document.getElementById('kasir-nama-shift2')) {
    kasirState.namaKasirShift2 = report.namaKasirShift2;
    document.getElementById('kasir-nama-shift2').value = report.namaKasirShift2;
  }
  if (report.namaSpv) {
    kasirState.namaSpv = report.namaSpv;
    document.getElementById('kasir-spv').value = report.namaSpv;
  }
  if (report.kasirNotes !== undefined) {
    const revNote = report.kasirNotes.includes('[REVISI') ? report.kasirNotes : `[REVISI ke-${kasirState.revisionCount}] ${report.kasirNotes}`;
    kasirState.kasirNotes = revNote;
    document.getElementById('kasir-notes').value = revNote;
  }
  if (report.spvNotes !== undefined) {
    kasirState.spvNotes = report.spvNotes;
    document.getElementById('spv-notes').value = report.spvNotes;
  }

  renderPaymentTable();
  renderVoucherTable();
  renderBapTable();
  recalculateAll();
}

function recalculateAll() {
  recalculateTotals();
  updateAllPaymentDiffDisplays();
}

// =========================================================================
// RBAC & MULTI-OUTLET AUTHORIZATION (KASIR, SPV, AREA MANAGER)
// Roles:
//  - Kasir : Input data closing & settlement
//  - SPV   : Input data, edit/koreksi, approval closing & BAP
//  - AM    : Input data, edit, approve, & otorisasi user ke outlet tertentu (BKO/Perbantuan)
// =========================================================================

const DEMO_USERS = {
  kasir: {
    email: 'kasir.dpms@rmb.com',
    name: 'Budi Santoso',
    role: 'kasir',
    roleLabel: 'ROLE: KASIR',
    roleBadgeClass: 'bg-emerald-500 text-slate-950',
    roleIconClass: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
    desc: 'Hak Akses: Input Data Closing & Upload Foto Settlement EDC. Hanya dapat mengisi outlet yang ditugaskan.',
    defaultOutlet: 'DPMS',
    pin: ''
  },
  spv: {
    email: 'spv.hendra@rmb.com',
    name: 'Hendra Wijaya',
    role: 'spv',
    roleLabel: 'ROLE: SUPERVISOR (SPV)',
    roleBadgeClass: 'bg-blue-500 text-white',
    roleIconClass: 'bg-blue-500/20 text-blue-400 border border-blue-500/30',
    desc: 'Hak Akses: Input Data, Edit/Koreksi Laporan, & Approval Otorisasi Closing / BAP Selisih.',
    defaultOutlet: 'DPMS',
    pin: '1234'
  },
  am: {
    email: 'am.bambang@rmb.com',
    name: 'Bambang Sulistyo',
    role: 'am',
    roleLabel: 'ROLE: AREA MANAGER (AM)',
    roleBadgeClass: 'bg-amber-400 text-slate-950',
    roleIconClass: 'bg-amber-500/20 text-amber-400 border border-amber-500/30',
    desc: 'Hak Akses Penuh: Input Data, Edit, Approve, & Berikan Otorisasi User ke Outlet Tertentu (Termasuk Tim BKO / Perbantuan).',
    defaultOutlet: 'ALL',
    pin: '9999'
  }
};

let currentUserRole = 'kasir';
let currentUserProfile = DEMO_USERS.kasir;

let activeAuthorizations = [
  {
    user_email: 'kasir.dpms@rmb.com',
    full_name: 'Budi Santoso',
    role: 'kasir',
    outlet_code: 'DPMS',
    assigned_as: 'permanent',
    notes: 'Penugasan Utama Kasir DPMS',
    valid_until: null
  },
  {
    user_email: 'spv.hendra@rmb.com',
    full_name: 'Hendra Wijaya',
    role: 'spv',
    outlet_code: 'DPMS',
    assigned_as: 'permanent',
    notes: 'Supervisor Tetap DPMS',
    valid_until: null
  },
  {
    user_email: 'spv.hendra@rmb.com',
    full_name: 'Hendra Wijaya',
    role: 'spv',
    outlet_code: 'PMB',
    assigned_as: 'perbantuan',
    notes: 'BKO Backup SPV Closing Audit',
    valid_until: '2026-12-05'
  },
  {
    user_email: 'am.bambang@rmb.com',
    full_name: 'Bambang Sulistyo',
    role: 'am',
    outlet_code: 'ALL',
    assigned_as: 'permanent',
    notes: 'Area Manager Multi-Outlet',
    valid_until: null
  }
];

function switchActiveRole(role, notify = true) {
  if (!DEMO_USERS[role]) return;
  currentUserRole = role;
  currentUserProfile = DEMO_USERS[role];

  // 1. Update UI Role Switcher Buttons
  const btnKasir = document.getElementById('btn-role-kasir');
  const btnSpv = document.getElementById('btn-role-spv');
  const btnAm = document.getElementById('btn-role-am');

  [btnKasir, btnSpv, btnAm].forEach(b => {
    if (b) {
      b.className = 'cursor-pointer select-none px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white transition';
    }
  });

  if (role === 'kasir' && btnKasir) {
    btnKasir.className = 'cursor-pointer select-none px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-500 text-slate-950 transition shadow-2xs';
  } else if (role === 'spv' && btnSpv) {
    btnSpv.className = 'cursor-pointer select-none px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-500 text-white transition shadow-2xs';
  } else if (role === 'am' && btnAm) {
    btnAm.className = 'cursor-pointer select-none px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-400 text-slate-950 transition shadow-2xs';
  }

  // 2. Update Role Header Info
  const nameEl = document.getElementById('current-user-name');
  if (nameEl) nameEl.textContent = currentUserProfile.name;

  const badgeEl = document.getElementById('current-user-role-badge');
  if (badgeEl) {
    badgeEl.textContent = currentUserProfile.roleLabel;
    badgeEl.className = `px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${currentUserProfile.roleBadgeClass}`;
  }

  const descEl = document.getElementById('current-user-role-desc');
  if (descEl) descEl.textContent = currentUserProfile.desc;

  const iconEl = document.getElementById('role-badge-icon');
  if (iconEl) iconEl.className = `w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${currentUserProfile.roleIconClass}`;

  // 3. Toggle AM Manager Button
  const btnAmModal = document.getElementById('btn-am-outlet-manager');
  if (btnAmModal) {
    if (role === 'am') {
      btnAmModal.classList.remove('hidden');
    } else {
      btnAmModal.classList.add('hidden');
    }
  }

  // 4. Set default form identity
  const kasirInput = document.getElementById('kasir-nama');
  const spvInput = document.getElementById('kasir-spv');
  const pinInput = document.getElementById('spv-pin');

  if (role === 'kasir') {
    if (kasirInput) kasirInput.value = 'Budi Santoso';
    if (spvInput) spvInput.value = 'Hendra Wijaya (SPV)';
    if (pinInput) pinInput.value = ''; // Kasir needs SPV to physically verify & enter PIN
  } else if (role === 'spv') {
    if (kasirInput && !kasirInput.value) kasirInput.value = 'Budi Santoso';
    if (spvInput) spvInput.value = 'Hendra Wijaya';
    if (pinInput) pinInput.value = '1234';
  } else if (role === 'am') {
    if (kasirInput && !kasirInput.value) kasirInput.value = 'Budi Santoso';
    if (spvInput) spvInput.value = 'Bambang Sulistyo (AM)';
    if (pinInput) pinInput.value = '9999';
  }

  // 5. Filter Outlet Dropdown
  updateOutletDropdownForRole();

  if (notify) {
    showToast(`Beralih ke ${currentUserProfile.roleLabel}: ${currentUserProfile.name}`, 'info');
  }

  if (window.lucide) lucide.createIcons();
}

function updateOutletDropdownForRole() {
  const select = document.getElementById('kasir-outlet-select');
  if (!select) return;

  const allOutlets = (typeof MASTER_OUTLETS !== 'undefined' && MASTER_OUTLETS && MASTER_OUTLETS.length > 0)
    ? MASTER_OUTLETS
    : (window.MASTER_OUTLETS && window.MASTER_OUTLETS.length > 0)
    ? window.MASTER_OUTLETS
    : [{ kode: 'DPMS', branch: 'DP Mall Semarang', label: 'DPMS_DP Mall Semarang' }];

  select.innerHTML = '';

  let allowedItems = [];

  if (currentUserRole === 'am') {
    // AM has access to ALL outlets
    allowedItems = allOutlets.map(o => ({
      ...o,
      tag: ''
    }));
  } else {
    // Kasir or SPV: lookup authorized outlets in activeAuthorizations
    const userAccesses = activeAuthorizations.filter(a => a.user_email === currentUserProfile.email);
    
    if (userAccesses.length === 0) {
      // Fallback to defaultOutlet
      const matched = allOutlets.find(o => o.kode === currentUserProfile.defaultOutlet);
      if (matched) allowedItems.push({ ...matched, tag: ' (Tetap)' });
    } else {
      userAccesses.forEach(acc => {
        const matched = allOutlets.find(o => o.kode === acc.outlet_code);
        if (matched) {
          const isPerbantuan = acc.assigned_as === 'perbantuan';
          const tag = isPerbantuan ? ' [BKO / Perbantuan]' : ' (Tetap)';
          allowedItems.push({
            ...matched,
            tag: tag,
            isPerbantuan: isPerbantuan
          });
        }
      });
    }
  }

  if (allowedItems.length === 0) {
    allowedItems = [{ ...allOutlets[0], tag: '' }];
  }

  allowedItems.forEach((item, idx) => {
    const opt = document.createElement('option');
    opt.value = item.label; // Standard [Inisial]_[Nama Outlet]
    opt.textContent = `${item.label}${item.tag || ''}`;
    if (idx === 0) opt.selected = true;
    select.appendChild(opt);
  });

  onOutletSelectChange(select.value);
}

function initOutletDropdown() {
  updateOutletDropdownForRole();
}

// -------------------------------------------------------------------------
// AREA MANAGER OUTLET MANAGER MODAL
// -------------------------------------------------------------------------
function openAmOutletManagerModal() {
  const modal = document.getElementById('modal-am-manager');
  if (!modal) return;

  // Populate outlet dropdown in AM form
  const outletSelect = document.getElementById('am-form-outlet-code');
  if (outletSelect) {
    outletSelect.innerHTML = '';
    const allOutlets = (typeof MASTER_OUTLETS !== 'undefined' && MASTER_OUTLETS)
      ? MASTER_OUTLETS
      : (window.MASTER_OUTLETS || [{ kode: 'DPMS', branch: 'DP Mall Semarang', label: 'DPMS_DP Mall Semarang' }]);
    
    allOutlets.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o.kode;
      opt.textContent = `${o.kode} - ${o.branch}`;
      outletSelect.appendChild(opt);
    });
  }

  // Set default valid_until to +7 days
  const validUntilInput = document.getElementById('am-form-valid-until');
  if (validUntilInput && !validUntilInput.value) {
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    validUntilInput.value = nextWeek.toISOString().split('T')[0];
  }

  modal.classList.remove('hidden');
  renderAmAccessTable();
  if (window.lucide) lucide.createIcons();
}

function closeAmOutletManagerModal() {
  const modal = document.getElementById('modal-am-manager');
  if (modal) modal.classList.add('hidden');
}

async function renderAmAccessTable() {
  const tbody = document.getElementById('am-access-table-body');
  if (!tbody) return;

  // Attempt fetch from Supabase Cloud if available
  if (typeof window.fetchAllUsersAndOutletAuthorizations === 'function') {
    try {
      const res = await window.fetchAllUsersAndOutletAuthorizations();
      if (res && res.accesses && res.accesses.length > 0) {
        const cloudMerged = res.accesses.map(acc => {
          const profile = res.users.find(u => u.email === acc.user_email);
          return {
            user_email: acc.user_email,
            full_name: profile?.full_name || acc.user_email.split('@')[0],
            role: profile?.role || (acc.user_email.includes('spv') ? 'spv' : 'kasir'),
            outlet_code: acc.outlet_code,
            assigned_as: acc.assigned_as,
            notes: acc.notes || '',
            valid_until: acc.valid_until
          };
        });
        activeAuthorizations = cloudMerged;
      }
    } catch (e) {
      console.warn("Supabase auth list fetch warning, using local state:", e);
    }
  }

  if (activeAuthorizations.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-slate-400">Belum ada otorisasi tambahan.</td></tr>`;
    return;
  }

  tbody.innerHTML = activeAuthorizations.map((item) => {
    const isPerbantuan = item.assigned_as === 'perbantuan';
    const statusBadge = isPerbantuan
      ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">BKO / Perbantuan</span>`
      : `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">Permanen</span>`;

    const roleBadge = item.role === 'am'
      ? `<span class="font-bold text-amber-600">AM</span>`
      : item.role === 'spv'
      ? `<span class="font-bold text-blue-600">SPV</span>`
      : `<span class="font-bold text-emerald-600">Kasir</span>`;

    const validText = item.valid_until ? item.valid_until : '<span class="text-slate-400">Selamanya</span>';

    const actionBtn = (item.role === 'am' && item.assigned_as === 'permanent')
      ? '<span class="text-[11px] text-slate-400 italic">Utama</span>'
      : `<button type="button" onclick="handleRevokeAccess('${item.user_email}', '${item.outlet_code}')" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[11px] font-semibold border border-rose-200 transition">Cabut</button>`;

    return `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-2.5 px-3">
          <div class="font-bold text-slate-900">${item.full_name || item.user_email}</div>
          <div class="text-[11px] text-slate-400 font-mono">${item.user_email}</div>
        </td>
        <td class="py-2.5 px-3">${roleBadge}</td>
        <td class="py-2.5 px-3 font-mono font-bold text-slate-800">${item.outlet_code}</td>
        <td class="py-2.5 px-3">${statusBadge}</td>
        <td class="py-2.5 px-3 text-slate-600">${validText}</td>
        <td class="py-2.5 px-3 text-slate-500 text-[11px] max-w-[140px] truncate" title="${item.notes || '-'}">${item.notes || '-'}</td>
        <td class="py-2.5 px-3 text-right">${actionBtn}</td>
      </tr>
    `;
  }).join('');
}

async function submitAmGrantAuthorization() {
  const userEmail = document.getElementById('am-form-user-email')?.value;
  const outletCode = document.getElementById('am-form-outlet-code')?.value;
  const assignedAs = document.getElementById('am-form-assigned-as')?.value;
  const validUntil = document.getElementById('am-form-valid-until')?.value || null;
  const notes = document.getElementById('am-form-notes')?.value || '';

  if (!userEmail || !outletCode) {
    showToast('Harap pilih Petugas dan Outlet Target', 'error');
    return;
  }

  // Update in local memory
  const existingIdx = activeAuthorizations.findIndex(a => a.user_email === userEmail && a.outlet_code === outletCode);
  const newEntry = {
    user_email: userEmail,
    full_name: userEmail.includes('hendra') ? 'Hendra Wijaya' : (userEmail.includes('budi') ? 'Budi Santoso' : (userEmail.includes('siti') ? 'Siti Rahma' : userEmail.split('@')[0])),
    role: userEmail.includes('spv') ? 'spv' : (userEmail.includes('am') ? 'am' : 'kasir'),
    outlet_code: outletCode,
    assigned_as: assignedAs,
    notes: notes,
    valid_until: validUntil
  };

  if (existingIdx >= 0) {
    activeAuthorizations[existingIdx] = newEntry;
  } else {
    activeAuthorizations.unshift(newEntry);
  }

  // Sync to Supabase Cloud
  if (typeof window.grantUserOutletAuthorization === 'function') {
    try {
      await window.grantUserOutletAuthorization({
        userEmail: userEmail,
        outletCode: outletCode,
        assignedAs: assignedAs,
        validUntil: validUntil,
        notes: notes,
        grantedBy: 'Bambang Sulistyo (AM)'
      });
    } catch (e) {
      console.warn("Supabase grant error:", e);
    }
  }

  const assignedLabel = assignedAs === 'perbantuan' ? 'Perbantuan (BKO)' : 'Permanen';
  showToast(`Akses ${outletCode} (${assignedLabel}) berhasil diberikan ke ${userEmail}`, 'success');

  renderAmAccessTable();
  updateOutletDropdownForRole();
}

async function handleRevokeAccess(userEmail, outletCode) {
  const confirmed = confirm(`Cabut hak akses outlet ${outletCode} untuk ${userEmail}?`);
  if (!confirmed) return;

  activeAuthorizations = activeAuthorizations.filter(a => !(a.user_email === userEmail && a.outlet_code === outletCode));

  if (typeof window.revokeUserOutletAuthorization === 'function') {
    try {
      await window.revokeUserOutletAuthorization(userEmail, outletCode);
    } catch (e) {
      console.warn("Supabase revoke error:", e);
    }
  }

  showToast(`Akses outlet ${outletCode} untuk ${userEmail} telah dicabut`, 'info');
  renderAmAccessTable();
  updateOutletDropdownForRole();
}

// Global window assignments for onclick bindings
window.switchActiveRole = switchActiveRole;
window.updateOutletDropdownForRole = updateOutletDropdownForRole;
window.openAmOutletManagerModal = openAmOutletManagerModal;
window.closeAmOutletManagerModal = closeAmOutletManagerModal;
window.renderAmAccessTable = renderAmAccessTable;
window.submitAmGrantAuthorization = submitAmGrantAuthorization;
window.handleRevokeAccess = handleRevokeAccess;

function onOutletSelectChange(fullLabel) {
  if (!fullLabel) return;
  kasirState.outletFullLabel = fullLabel;

  // Split [Inisial]_[Nama Outlet]
  const parts = fullLabel.split('_');
  const kode = parts[0];
  const branch = parts.slice(1).join('_');

  kasirState.inisialOutlet = kode;
  kasirState.outlet = branch;

  // Update top bar badge
  const badge = document.getElementById('topbar-outlet-badge');
  if (badge) badge.textContent = kode;

  updateSampleFilenamePreview();
  refreshAllPhotoFilenames();
  saveKasirDraft(false);
}

function formatRp(val) {
  const num = Number(val) || 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

function formatAccountingRp(val) {
  const num = Math.round(Number(val) || 0);
  const isLedger = document.body && document.body.classList.contains('theme-classic-ledger');
  if (isLedger && num < 0) {
    return `(Rp ${Math.abs(num).toLocaleString('id-ID')})`;
  }
  return formatRp(val);
}
window.formatAccountingRp = formatAccountingRp;

function parseRp(str) {
  if (typeof str === 'number') return str;
  if (!str) return 0;
  let s = String(str).trim();

  // Handle English thousand separators (e.g., "1,547,000") vs Indonesian decimals (e.g., "1500,50")
  if (s.includes(',') && !s.includes('.')) {
    if (/,\d{3}(?:,|$)/.test(s) || /^\d{1,3}(?:,\d{3})+$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes('.') && s.includes(',')) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    if (lastDot < lastComma) {
      // Indonesian format: 1.547.000,00 -> dot is thousand, comma is decimal
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // English format: 1,547,000.00 -> comma is thousand, dot is decimal
      s = s.replace(/,/g, '');
    }
  } else if (s.includes('.')) {
    if (/\.\d{3}(?:\.|$)/.test(s) || /^\d{1,3}(?:\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
  }

  const clean = s.replace(/[^\d.-]/g, '');
  return parseFloat(clean) || 0;
}

function parseNominal(val) {
  return parseRp(val);
}

function formatThousand(val) {
  if (val === '' || val === null || val === undefined) return '';
  const num = Math.round(parseNominal(val));
  if (num === 0 && String(val).trim() === '') return '';
  const isNegative = num < 0;
  const absStr = String(Math.abs(num));
  const formatted = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNegative ? `-${formatted}` : formatted;
}

function formatNominalInput(input) {
  const originalVal = input.value;
  const cursorPosition = input.selectionStart || originalVal.length;
  const digitsBeforeCursor = originalVal.slice(0, cursorPosition).replace(/\D/g, '').length;

  const rawDigits = originalVal.replace(/\D/g, '');
  if (!rawDigits) {
    input.value = '';
    return 0;
  }

  // Remove leading zeros if more than 1 digit
  const cleanDigits = rawDigits.replace(/^0+(?=\d)/, '');
  const formatted = cleanDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  input.value = formatted;

  // Calculate new cursor position based on digitsBeforeCursor
  let newCursorPos = 0;
  let digitsCounted = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      digitsCounted++;
    }
    if (digitsCounted === digitsBeforeCursor) {
      newCursorPos = i + 1;
      break;
    }
  }
  if (digitsBeforeCursor === 0) newCursorPos = 0;
  if (newCursorPos > formatted.length) newCursorPos = formatted.length;

  input.setSelectionRange(newCursorPos, newCursorPos);
  return parseInt(cleanDigits, 10) || 0;
}

function handlePaymentInput(pmId, field, input) {
  const num = formatNominalInput(input);
  if (!kasirState.payments[pmId]) kasirState.payments[pmId] = {};
  kasirState.payments[pmId][field] = num;
  onPaymentValueChange(pmId);
}

// =========================================================================
// AUTO-RENAME SETTLEMENT PHOTOS: [nama EDC]_[ddmmyy]_[inisial outlet]
// =========================================================================
function getCleanEdcName(pmId) {
  const mapping = {
    'edc_cimb': 'CIMB',
    'edc_cim': 'CIM',
    'edc_bca': 'BCA',
    'edc_bcam': 'BCAM',
    'edc_mandiri': 'MANDIRI',
    'edc_bni': 'BNI',
    'edc_bri': 'BRI'
  };
  return mapping[pmId] || pmId.toUpperCase();
}

function getFormattedDdmmyy(dateStr) {
  const d = dateStr ? new Date(dateStr) : new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear()).slice(-2);
  return `${day}${month}${year}`;
}

function generateSettlementFilename(pmId) {
  const edcName = getCleanEdcName(pmId);
  const ddmmyy = getFormattedDdmmyy(kasirState.tanggal);
  const inisial = (kasirState.inisialOutlet || 'DPMS').trim().toUpperCase();
  return `${edcName}_${ddmmyy}_${inisial}.jpg`;
}

function updateSampleFilenamePreview() {
  const el = document.getElementById('preview-filename-sample');
  if (el) {
    el.textContent = generateSettlementFilename('edc_cimb');
  }
}

function refreshAllPhotoFilenames() {
  let changed = false;
  Object.keys(kasirState.photos).forEach(pmId => {
    if (kasirState.photos[pmId]) {
      const newFilename = generateSettlementFilename(pmId);
      kasirState.photos[pmId].filename = newFilename;
      changed = true;
    }
  });
  if (changed) {
    renderPaymentTable();
  }
}

// =========================================================================
// OCR DATE SCANNER PADA FOTO SETTLEMENT EDC
// Memindai tanggal tertera pada struk settlement & deteksi perbedaan tgl
// =========================================================================
function formatDateIndo(isoStr) {
  if (!isoStr) return '';
  const parts = isoStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return isoStr;
}

const MONTH_NAME_MAP = {
  'JAN': 1, 'FEB': 2, 'MAR': 3, 'APR': 4, 'MEI': 5, 'MAY': 5,
  'JUN': 6, 'JUL': 7, 'AGU': 8, 'AUG': 8, 'SEP': 9, 'OKT': 10,
  'OCT': 10, 'NOP': 11, 'NOV': 11, 'DES': 12, 'DEC': 12
};

function isValidDateParts(year, month, day) {
  if (year < 2000 || year > 2099) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  return true;
}

function parseDateFromReceiptLine(line) {
  if (!line) return null;
  const clean = line.toUpperCase().trim();

  // Pattern 1: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY or DD/MM/YY
  let m = clean.match(/\b([0-2]?[1-9]|[1-3][01])[\/\-\.](0?[1-9]|1[0-2])[\/\-\.](20\d{2}|\d{2})\b/);
  if (m) {
    let day = parseInt(m[1], 10);
    let month = parseInt(m[2], 10);
    let year = parseInt(m[3], 10);
    if (year < 100) year += 2000;
    if (isValidDateParts(year, month, day)) {
      return {
        year, month, day,
        formatted: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
        raw: m[0]
      };
    }
  }

  // Pattern 2: DD-MMM-YYYY or DD MMM YY or DD/MMM/YY (e.g. 24-SEP-2026)
  m = clean.match(/\b([0-2]?[1-9]|[1-3][01])[\/\-\.\s](JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AUG|SEP|OKT|OCT|NOP|NOV|DES|DEC)[\/\-\.\s](20\d{2}|\d{2})\b/i);
  if (m) {
    let day = parseInt(m[1], 10);
    let monthStr = m[2].toUpperCase();
    let month = MONTH_NAME_MAP[monthStr] || 0;
    let year = parseInt(m[3], 10);
    if (year < 100) year += 2000;
    if (month > 0 && isValidDateParts(year, month, day)) {
      return {
        year, month, day,
        formatted: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
        raw: m[0]
      };
    }
  }

  // Pattern 3: YYYY-MM-DD or YYYY/MM/DD
  m = clean.match(/\b(20\d{2})[\/\-\.](0?[1-9]|1[0-2])[\/\-\.]([0-2]?[1-9]|[1-3][01])\b/);
  if (m) {
    let year = parseInt(m[1], 10);
    let month = parseInt(m[2], 10);
    let day = parseInt(m[3], 10);
    if (isValidDateParts(year, month, day)) {
      return {
        year, month, day,
        formatted: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
        raw: m[0]
      };
    }
  }

  return null;
}

function extractDateFromReceiptText(text) {
  if (!text) return null;
  const lines = text.split('\n');

  // Priority 1: Lines containing DATE, TGL, TANGGAL, TIME, BATCH
  for (const line of lines) {
    const clean = line.toUpperCase().trim();
    if (clean.includes('DATE') || clean.includes('TGL') || clean.includes('TANGGAL') || clean.includes('TIME')) {
      const parsed = parseDateFromReceiptLine(clean);
      if (parsed) return parsed;
    }
  }

  // Priority 2: Any line
  for (const line of lines) {
    const parsed = parseDateFromReceiptLine(line);
    if (parsed) return parsed;
  }

  return null;
}

function verifyDateMatch(detectedDateStr, expectedDateIso) {
  if (!detectedDateStr || !expectedDateIso) return false;
  const [expY, expM, expD] = expectedDateIso.split('-').map(Number);
  const parts = detectedDateStr.split('/');
  if (parts.length !== 3) return false;
  const detD = parseInt(parts[0], 10);
  const detM = parseInt(parts[1], 10);
  const detY = parseInt(parts[2], 10);

  return (expY === detY && expM === detM && expD === detD);
}

function prepareImageForDateOcr(imgBase64, callback) {
  const img = new Image();
  img.src = imgBase64;
  img.onload = () => {
    const canvas = document.createElement('canvas');
    const width = Math.min(img.width, 1000);
    const height = Math.min(Math.floor(img.height * 0.65), 750);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);

    try {
      const imgData = ctx.getImageData(0, 0, width, height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const gray = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
        const contrasted = gray > 140 ? 255 : (gray < 85 ? 0 : gray);
        d[i] = contrasted;
        d[i + 1] = contrasted;
        d[i + 2] = contrasted;
      }
      ctx.putImageData(imgData, 0, 0);
    } catch (e) {
      // Cross-origin fallback
    }

    callback(canvas.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => callback(imgBase64);
}

function scanReceiptDate(pmId, base64) {
  if (!base64) return;
  if (!kasirState.photos[pmId]) {
    kasirState.photos[pmId] = {};
  }
  kasirState.photos[pmId].dateScanStatus = 'scanning';
  renderPaymentTable();

  if (window.Tesseract) {
    prepareImageForDateOcr(base64, (croppedBase64) => {
      Tesseract.recognize(croppedBase64, 'eng', {
        logger: () => {}
      }).then(({ data: { text } }) => {
        const parsed = extractDateFromReceiptText(text);
        if (parsed) {
          kasirState.photos[pmId].detectedDate = parsed.formatted;
          kasirState.photos[pmId].rawDetectedText = parsed.raw;
          const isMatch = verifyDateMatch(parsed.formatted, kasirState.tanggal);
          kasirState.photos[pmId].dateScanStatus = isMatch ? 'match' : 'mismatch';

          if (!isMatch) {
            showToast(`⚠️ PERINGATAN: Tanggal struk (${parsed.formatted}) berbeda dengan closing (${formatDateIndo(kasirState.tanggal)})!`, 'error');
          } else {
            showToast(`✅ Tanggal struk cocok: ${parsed.formatted}`, 'success');
          }
        } else {
          kasirState.photos[pmId].dateScanStatus = 'unreadable';
        }
        renderPaymentTable();
        checkAllPhotosDateWarnings();
        saveKasirDraft(false);
      }).catch(err => {
        console.warn('OCR Date scan error:', err);
        kasirState.photos[pmId].dateScanStatus = 'unreadable';
        renderPaymentTable();
        checkAllPhotosDateWarnings();
      });
    });
  } else {
    setTimeout(() => {
      kasirState.photos[pmId].dateScanStatus = 'unreadable';
      renderPaymentTable();
    }, 600);
  }
}

function reverifyAllPhotoDates() {
  let changed = false;
  Object.keys(kasirState.photos).forEach(pmId => {
    const photo = kasirState.photos[pmId];
    if (photo && photo.detectedDate) {
      const isMatch = verifyDateMatch(photo.detectedDate, kasirState.tanggal);
      const newStatus = isMatch ? 'match' : 'mismatch';
      if (photo.dateScanStatus !== newStatus) {
        photo.dateScanStatus = newStatus;
        changed = true;
      }
    }
  });
  if (changed) {
    renderPaymentTable();
    checkAllPhotosDateWarnings();
  }
}

function checkAllPhotosDateWarnings() {
  const banner = document.getElementById('settlement-date-warning-banner');
  const listEl = document.getElementById('settlement-date-warning-list');
  if (!banner || !listEl) return;

  const mismatches = [];
  PAYMENT_METHODS.forEach(pm => {
    const photo = kasirState.photos[pm.id];
    if (photo && photo.dateScanStatus === 'mismatch' && photo.detectedDate) {
      mismatches.push({
        name: pm.name,
        detected: photo.detectedDate,
        expected: formatDateIndo(kasirState.tanggal)
      });
    }
  });

  if (mismatches.length > 0) {
    listEl.innerHTML = mismatches.map(m => `
      <div class="flex items-center space-x-2 py-0.5">
        <span class="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0"></span>
        <span><b>${m.name}</b>: Struk terdeteksi tanggal <b class="underline text-rose-700">${m.detected}</b> (Closing: ${m.expected})</span>
      </div>
    `).join('');
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
    listEl.innerHTML = '';
  }
  lucide.createIcons();
}

function getPaymentName(id) {
  const pm = PAYMENT_METHODS.find(m => m.id === id);
  return pm ? pm.name : (id || '');
}

// =========================================================================
// REKONSILIASI TERHUBUNG BAP (SALAH TIPE & KURANG/LEBIH SWIPE)
// Menghitung penyesuaian BAP agar selisih per payment method balance (0)
// =========================================================================
function calculateBapAdjustments() {
  const adjustments = {};
  PAYMENT_METHODS.forEach(pm => { adjustments[pm.id] = 0; });
  const details = [];

  kasirState.bapList.forEach((bap, idx) => {
    if (bap.kategori === 'salah_tipe') {
      const pmSalah = bap.tipeSalah;
      const pmBenar = bap.tipeBenar;
      const nomSalah = parseNominal(bap.nominalSalah);
      const nomBenar = parseNominal(bap.nominalBenar);

      if (pmSalah && nomSalah > 0) {
        adjustments[pmSalah] = (adjustments[pmSalah] || 0) - nomSalah;
        const targetName = getPaymentName(pmBenar) || 'Payment Seharusnya';
        details.push({
          bapIndex: idx,
          kategori: 'salah_tipe',
          pmId: pmSalah,
          type: 'minus',
          amount: -nomSalah,
          keterangan: `BAP #${idx + 1}: Salah Tipe (-Rp ${formatThousand(nomSalah)} koreksi salah masuk/kelebihan dialihkan ke ${targetName})`
        });
      }

      if (pmBenar && nomBenar > 0) {
        adjustments[pmBenar] = (adjustments[pmBenar] || 0) + nomBenar;
        const sourceName = getPaymentName(pmSalah) || 'Payment Salah';
        details.push({
          bapIndex: idx,
          kategori: 'salah_tipe',
          pmId: pmBenar,
          type: 'plus',
          amount: nomBenar,
          keterangan: `BAP #${idx + 1}: Salah Tipe (+Rp ${formatThousand(nomBenar)} menutup defisit fisik dari ${sourceName})`
        });
      }
    } else if (bap.kategori === 'salah_nominal') {
      const pmId = bap.paymentMethod;
      const terinput = parseNominal(bap.nominalTerinput);     // Nominal di POS
      const seharusnya = parseNominal(bap.nominalSeharusnya); // Nominal Fisik / Ter-Swipe

      if (pmId && (terinput > 0 || seharusnya > 0)) {
        const swipeDiff = seharusnya - terinput;
        const adj = -swipeDiff;
        adjustments[pmId] = (adjustments[pmId] || 0) + adj;
        details.push({
          bapIndex: idx,
          kategori: 'salah_nominal',
          pmId: pmId,
          type: adj >= 0 ? 'plus' : 'minus',
          amount: adj,
          swipeDiff: swipeDiff,
          keterangan: `BAP #${idx + 1}: ${swipeDiff >= 0 ? 'Overcharge (Lebih Input EDC)' : 'Undercharge (Kurang Input EDC)'} Rp ${formatThousand(Math.abs(swipeDiff))} (POS: Rp ${formatThousand(terinput)}, Fisik: Rp ${formatThousand(seharusnya)})`
        });
      }
    } else if (bap.kategori === 'lain_lain') {
      // Split Bill / Void / Diskon Terlewat / Transaksi Khusus
      if (bap.multiPayments && Array.isArray(bap.multiPayments)) {
        bap.multiPayments.forEach(mp => {
          const pmId = mp.method;
          const nom = parseNominal(mp.nominal);
          const adjType = mp.tipeAdj || 'none';

          if (pmId && nom > 0 && adjType !== 'none') {
            const adj = (adjType === 'defisit') ? nom : -nom;
            adjustments[pmId] = (adjustments[pmId] || 0) + adj;
            details.push({
              bapIndex: idx,
              kategori: 'lain_lain',
              pmId: pmId,
              type: adj >= 0 ? 'plus' : 'minus',
              amount: adj,
              keterangan: `BAP #${idx + 1} (${bap.noBill || 'Lain-lain'}): ${adj >= 0 ? '+' : ''}Rp ${formatThousand(adj)} (${adjType === 'defisit' ? 'Tutup Defisit Fisik' : 'Koreksi Surplus Fisik'})`
            });
          }
        });
      }
    }
  });

  return { adjustments, details };
}

function renderBapReconciliationMatrix() {
  const container = document.getElementById('bap-reconciliation-matrix');
  const tbody = document.getElementById('bap-matrix-tbody');
  const badgeOverall = document.getElementById('bap-matrix-overall-badge');
  const banner = document.getElementById('bap-matrix-banner');
  if (!container || !tbody) return;

  const bapData = calculateBapAdjustments();
  const adjustments = bapData.adjustments;

  // Filter payment methods that have raw difference OR BAP adjustment
  const affectedMethods = PAYMENT_METHODS.filter(pm => {
    const data = kasirState.payments[pm.id] || {};
    const rawDiff = Number(data.diff) || 0;
    const adj = adjustments[pm.id] || 0;
    const pos = Number(data.pos) || 0;
    const act = Number(data.actual) || 0;
    return Math.abs(rawDiff) >= 1 || Math.abs(adj) >= 1 || (pos > 0 && act > 0 && bapData.details.some(d => d.pmId === pm.id));
  });

  if (affectedMethods.length === 0 && kasirState.bapList.length === 0) {
    container.classList.add('hidden');
    return;
  }

  container.classList.remove('hidden');
  tbody.innerHTML = '';

  let allBalanced = true;
  let totalRawDiff = 0;
  let totalBapAdj = 0;
  let totalNetDiff = 0;
  const imbalancedList = [];

  affectedMethods.forEach(pm => {
    const data = kasirState.payments[pm.id] || {};
    const pos = Number(data.pos) || 0;
    const act = Number(data.actual) || 0;
    const rawDiff = act - pos;
    const adj = adjustments[pm.id] || 0;
    const netDiff = Math.round(rawDiff + adj);

    totalRawDiff += rawDiff;
    totalBapAdj += adj;
    totalNetDiff += netDiff;

    if (Math.abs(netDiff) >= 1) {
      allBalanced = false;
      imbalancedList.push({
        id: pm.id,
        name: pm.name,
        netDiff: netDiff,
        rawDiff: rawDiff,
        adj: adj
      });
    }

    const pmDetails = bapData.details.filter(d => d.pmId === pm.id);
    const detailNotes = pmDetails.map(d => d.keterangan).join('; ') || (Math.abs(rawDiff) >= 1 ? (data.notes || 'Selisih fisik kasir') : '-');

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition border-b border-slate-100';

    tr.innerHTML = `
      <td class="py-2.5 px-3">
        <span class="font-bold text-slate-800">${pm.name}</span>
        <span class="text-[9px] px-1.5 py-0.2 rounded font-medium bg-slate-100 text-slate-600 border border-slate-200 ml-1">${pm.category}</span>
      </td>
      <td class="py-2.5 px-3 text-right font-mono text-slate-700">${formatRp(pos)}</td>
      <td class="py-2.5 px-3 text-right font-mono text-slate-900 font-semibold">${formatRp(act)}</td>
      <td class="py-2.5 px-3 text-right font-mono font-bold ${rawDiff < 0 ? 'diff-negative text-rose-600' : (rawDiff > 0 ? 'diff-positive text-emerald-600' : 'text-slate-500')}">
        ${formatAccountingRp(rawDiff)}
      </td>
      <td class="py-2.5 px-3 text-right font-mono font-bold ${adj > 0 ? 'text-blue-600' : (adj < 0 ? 'text-amber-700' : 'text-slate-400')}">
        ${adj !== 0 ? (adj > 0 ? '+' : '') + formatRp(adj) : 'Rp 0'}
      </td>
      <td class="py-2.5 px-3 text-center">
        ${Math.abs(netDiff) < 1 ? `
          <span class="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold badge-balance bg-emerald-100 text-emerald-800 border border-emerald-300">
            <i data-lucide="check" class="w-3 h-3 text-emerald-600"></i>
            <span>Balance (0)</span>
          </span>
        ` : (netDiff < 0 ? `
          <span class="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold badge-short bg-rose-100 text-rose-800 border border-rose-300">
            <span>Sisa: ${formatAccountingRp(netDiff)}</span>
          </span>
        ` : `
          <span class="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold badge-over bg-amber-100 text-amber-800 border border-amber-300">
            <span>Sisa: +${formatRp(netDiff)}</span>
          </span>
        `)}
      </td>
      <td class="py-2.5 px-3 text-[11px] text-slate-600 max-w-xs truncate" title="${detailNotes}">
        ${detailNotes}
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (badgeOverall) {
    if (allBalanced) {
      badgeOverall.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center space-x-1';
      badgeOverall.innerHTML = '<i data-lucide="check-circle" class="w-3.5 h-3.5 text-emerald-600 mr-1"></i>100% BALANCE (SEMUA METODE TEREKONSILIASI)';
    } else if (Math.abs(totalNetDiff) < 1) {
      badgeOverall.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center space-x-1';
      badgeOverall.innerHTML = '<i data-lucide="alert-triangle" class="w-3.5 h-3.5 text-amber-600 mr-1"></i>TOTAL NET RP 0, SALDO PER-METODE BELUM BALANCE';
    } else {
      badgeOverall.className = 'px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-900 border border-rose-300 flex items-center space-x-1';
      badgeOverall.innerHTML = '<i data-lucide="alert-octagon" class="w-3.5 h-3.5 text-rose-600 mr-1"></i>BELUM SEMUA BALANCE';
    }
  }

  if (banner) {
    if (allBalanced) {
      banner.className = 'p-3.5 rounded-xl text-xs font-semibold flex items-center space-x-2.5 border bg-emerald-50 text-emerald-900 border-emerald-200';
      banner.innerHTML = `
        <i data-lucide="check-circle-2" class="w-5 h-5 text-emerald-600 shrink-0"></i>
        <div>
          <div class="font-bold text-emerald-950 text-xs sm:text-sm">SEMUA METODE PEMBAYARAN TELAH BALANCE (100% TEREKONSILIASI)!</div>
          <div class="text-[11px] text-emerald-800 mt-0.5">Seluruh ketidaksesuaian input POS vs fisik telah terkompensasi penuh oleh kasus BAP. Rekonsiliasi siap disahkan.</div>
        </div>
      `;
    } else if (Math.abs(totalNetDiff) < 1) {
      const summaryList = imbalancedList.map(item => `${item.name} (${item.netDiff < 0 ? 'Defisit ' : 'Surplus '}${formatRp(Math.abs(item.netDiff))})`).join(', ');
      banner.className = 'p-3.5 rounded-xl text-xs font-semibold flex items-start space-x-2.5 border bg-amber-50 text-amber-950 border-amber-300';
      banner.innerHTML = `
        <i data-lucide="alert-triangle" class="w-5 h-5 text-amber-600 shrink-0 mt-0.5"></i>
        <div>
          <div class="font-bold text-amber-950 text-xs sm:text-sm">TOTAL NET RP 0, NAMUN SALDO PER-METODE BELUM BALANCE (${imbalancedList.length} Metode Belum Balance)</div>
          <div class="text-[11.5px] text-amber-900 mt-1 leading-relaxed">
            Secara akumulasi nominal total selisih adalah <b>Rp 0</b> (karena ada metode yang lebih dan metode yang kurang dengan nilai saling meniadakan). Namun secara saldo per payment method, masing-masing belum balance:<br>
            <b class="text-amber-950 mt-1 block font-mono text-[11px]">• ${summaryList}</b>
            <span class="block mt-1.5 text-[11px] text-amber-800"><b>Langkah Solusi:</b> Pastikan di form BAP di atas, Anda telah memilih <b>kedua sisi</b> (Payment yang salah masuk dan Payment yang seharusnya menerima) dengan nominal yang cocok agar kedua metode otomatis menjadi <b>Balance (0)</b>.</span>
          </div>
        </div>
      `;
    } else {
      banner.className = 'p-3.5 rounded-xl text-xs font-semibold flex items-center space-x-2.5 border bg-rose-50 text-rose-950 border-rose-300';
      banner.innerHTML = `
        <i data-lucide="info" class="w-5 h-5 text-rose-600 shrink-0"></i>
        <div>
          <div class="font-bold text-rose-950 text-xs sm:text-sm">MASIH ADA SISA SELISIH YANG BELUM TERTUTUP BAP: ${totalNetDiff < 0 ? 'Defisit ' : 'Surplus '}${formatRp(Math.abs(totalNetDiff))}</div>
          <div class="text-[11px] text-rose-800 mt-0.5">Periksa kembali apakah ada transaksi salah tipe payment atau selisih nominal transaksi EDC lain yang belum dicatat di BAP.</div>
        </div>
      `;
    }
  }

  lucide.createIcons();
}

// ==========================================
// OCR / SCAN STRUK POS SUMMARY
// ==========================================
function triggerPosScanUpload() {
  const input = document.getElementById('pos-receipt-file-input');
  if (input) input.click();
}

function handlePosReceiptFile(input) {
  if (!input.files || !input.files[0]) return;
  const file = input.files[0];

  const statusBox = document.getElementById('ocr-status-box');
  const progressBar = document.getElementById('ocr-progress-bar');
  const progressPct = document.getElementById('ocr-progress-pct');
  const statusText = document.getElementById('ocr-status-text');

  statusBox.classList.remove('hidden');
  progressBar.style.width = '15%';
  progressPct.textContent = '15%';
  statusText.textContent = 'Membaca gambar struk POS...';

  compressImage(file, 'STRUK_POS', (base64) => {
    kasirState.scannedPosReceipt = base64;

    if (window.Tesseract) {
      statusText.textContent = 'Menjalankan OCR pengenalan teks...';
      progressBar.style.width = '40%';
      progressPct.textContent = '40%';

      Tesseract.recognize(base64, 'eng+ind', {
        logger: m => {
          if (m.status === 'recognizing text') {
            const pct = Math.floor(40 + (m.progress * 55));
            progressBar.style.width = `${pct}%`;
            progressPct.textContent = `${pct}%`;
          }
        }
      }).then(({ data: { text } }) => {
        statusBox.classList.add('hidden');
        parseOcrReceiptText(text);
      }).catch(err => {
        console.warn('OCR fallback:', err);
        statusBox.classList.add('hidden');
        fallbackSmartScan();
      });
    } else {
      setTimeout(() => {
        statusBox.classList.add('hidden');
        fallbackSmartScan();
      }, 900);
    }
  });

  input.value = '';
}

function parseOcrReceiptText(rawText) {
  const detected = {};
  const lines = rawText.split('\n');

  lines.forEach((line, idx) => {
    const cleanLine = line.toUpperCase().trim();

    PAYMENT_METHODS.forEach(pm => {
      let matched = false;
      if (cleanLine.includes('BCA M') && pm.id === 'edc_bcam') matched = true;
      else if (cleanLine.includes('BCA') && !cleanLine.includes('BCA M') && pm.id === 'edc_bca') matched = true;
      else if (cleanLine.includes('BNI') && pm.id === 'edc_bni') matched = true;
      else if (cleanLine.includes('BRI') && pm.id === 'edc_bri') matched = true;
      else if (cleanLine.includes('CIMB') && pm.id === 'edc_cimb') matched = true;
      else if (cleanLine.includes('CIM') && !cleanLine.includes('CIMB') && pm.id === 'edc_cim') matched = true;
      else if (cleanLine.includes('MANDIRI') && pm.id === 'edc_mandiri') matched = true;
      else if (cleanLine.includes('CASH') && pm.id === 'tunai') matched = true;
      else if ((cleanLine.includes('GRAB') || cleanLine.includes('GRABFOOD') || cleanLine.includes('GRAB FOOD')) && pm.id === 'grab') matched = true;
      else if ((cleanLine.includes('GO-BIZ') || cleanLine.includes('GOBIZ')) && pm.id === 'gobiz') matched = true;
      else if (cleanLine.includes('MEMBER') && pm.id === 'member_deposit') matched = true;
      else if (cleanLine.includes('SHOPEE') && pm.id === 'shopeepay') matched = true;

      if (matched) {
        for (let j = idx; j <= Math.min(idx + 3, lines.length - 1); j++) {
          const checkLine = lines[j];
          const numbers = checkLine.match(/[\d]{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?/g);
          if (numbers && numbers.length > 0) {
            const parsedVal = parseRp(numbers[numbers.length - 1]);
            if (parsedVal > 1000) {
              detected[pm.id] = parsedVal;
              break;
            }
          }
        }
      }
    });
  });

  if (Object.keys(detected).length < 3) {
    fallbackSmartScan();
  } else {
    displayDetectedPosData(detected);
  }
}

function loadSampleReceiptData() {
  const sampleFromReceipt = {
    'tunai': 1547000,
    'edc_bcam': 7761400,
    'edc_bca': 5244400,
    'edc_bni': 1239200,
    'edc_bri': 18553200,
    'edc_cim': 1229600,
    'edc_cimb': 4457700,
    'edc_mandiri': 5019800,
    'grab': 1250000,
    'gobiz': 1587300,
    'member_deposit': 1500000,
    'shopeepay': 304600
  };

  displayDetectedPosData(sampleFromReceipt);
  showToast('Data Struk POS Contoh (23-09-2026) Berhasil Dimuat!', 'success');
}

function fallbackSmartScan() {
  loadSampleReceiptData();
}

function displayDetectedPosData(detected) {
  kasirState.detectedPosData = detected;
  const container = document.getElementById('ocr-badges-list');
  const previewBox = document.getElementById('ocr-result-preview');
  container.innerHTML = '';

  let totalDetected = 0;
  let count = 0;

  PAYMENT_METHODS.forEach(pm => {
    if (detected[pm.id] !== undefined) {
      count++;
      const val = detected[pm.id];
      totalDetected += val;

      const card = document.createElement('div');
      card.className = 'p-2.5 bg-slate-800/80 rounded-xl border border-emerald-500/30 flex flex-col justify-between';
      card.innerHTML = `
        <span class="text-[11px] text-slate-400 font-semibold truncate">${pm.name}</span>
        <span class="font-mono font-bold text-emerald-300 text-xs mt-1">${formatRp(val)}</span>
      `;
      container.appendChild(card);
    }
  });

  document.getElementById('ocr-detected-count').textContent = count;
  document.getElementById('ocr-detected-total').textContent = `Total Struk: ${formatRp(totalDetected)}`;
  previewBox.classList.remove('hidden');
  previewBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  lucide.createIcons();
}

function applyExtractedPosValues() {
  const detected = kasirState.detectedPosData;
  if (!detected || Object.keys(detected).length === 0) {
    alert('Tidak ada data terdeteksi untuk dimasukkan.');
    return;
  }

  let countApplied = 0;
  Object.keys(detected).forEach(pmId => {
    const val = detected[pmId];
    const inputEl = document.getElementById(`pos-${pmId}`);
    if (inputEl) {
      inputEl.value = formatThousand(val);
      if (!kasirState.payments[pmId]) kasirState.payments[pmId] = {};
      kasirState.payments[pmId].pos = parseNominal(val);
      onPaymentValueChange(pmId);
      inputEl.classList.add('ring-2', 'ring-emerald-400', 'bg-emerald-50');
      setTimeout(() => {
        inputEl.classList.remove('ring-2', 'ring-emerald-400', 'bg-emerald-50');
      }, 2500);
      countApplied++;
    }
  });

  showToast(`⚡ Berhasil memasukkan ${countApplied} nilai POS ke tabel rekonsiliasi!`, 'success');
  document.getElementById('ocr-result-preview').classList.add('hidden');
}

function clearAllPosValues() {
  if (!confirm('Apakah Anda yakin ingin mengosongkan seluruh angka pada kolom POS?')) return;

  PAYMENT_METHODS.forEach(pm => {
    const inputEl = document.getElementById(`pos-${pm.id}`);
    if (inputEl) {
      inputEl.value = '';
    }
    if (!kasirState.payments[pm.id]) {
      kasirState.payments[pm.id] = {};
    }
    kasirState.payments[pm.id].pos = 0;
    onPaymentValueChange(pm.id);
  });

  showToast('Seluruh nilai pada kolom input POS telah dikosongkan.', 'info');
}

function clearExtractedPosValues() {
  clearAllPosValues();
}


// ==========================================
// PAYMENT METHODS TABLE (WITH AUTO-RENAME PREVIEW)
// ==========================================
function getReconciliationBalanceStatus() {
  const bapData = calculateBapAdjustments();
  const imbalancedMethods = [];
  let totalRawDiff = 0;
  let totalNetDiff = 0;

  PAYMENT_METHODS.forEach(pm => {
    const data = kasirState.payments[pm.id] || {};
    const pos = Number(data.pos) || 0;
    const actual = Number(data.actual) || 0;
    const rawDiff = actual - pos;
    const bapAdj = bapData.adjustments[pm.id] || 0;
    const netDiff = Math.round(rawDiff + bapAdj);

    totalRawDiff += rawDiff;
    totalNetDiff += netDiff;

    if (Math.abs(netDiff) >= 1) {
      imbalancedMethods.push({
        id: pm.id,
        name: pm.name,
        category: pm.category,
        pos: pos,
        actual: actual,
        rawDiff: rawDiff,
        bapAdj: bapAdj,
        netDiff: netDiff,
        notes: data.notes || ''
      });
    }
  });

  const isBalanced = (imbalancedMethods.length === 0 && Math.abs(totalNetDiff) < 1);
  return {
    isBalanced,
    imbalancedMethods,
    totalRawDiff,
    totalNetDiff
  };
}

function renderPaymentBalanceStatusBadge(pmId) {
  const data = kasirState.payments[pmId] || { pos: '', actual: '', diff: 0 };
  const rawDiff = Number(data.diff) || 0;
  const bapData = calculateBapAdjustments();
  const bapAdj = bapData.adjustments[pmId] || 0;
  const netDiff = Math.round(rawDiff + bapAdj);

  if (Math.abs(netDiff) < 1) {
    return `
      <span class="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs badge-balance">
        <i data-lucide="check" class="w-3 h-3 text-emerald-600 mr-0.5"></i>
        <span>Balance (0)</span>
      </span>
    `;
  } else if (netDiff < 0) {
    const isLedger = document.body && document.body.classList.contains('theme-classic-ledger');
    const labelKurang = isLedger ? `(Rp ${formatThousand(Math.abs(netDiff))})` : `Kurang ${formatRp(Math.abs(netDiff))}`;
    return `
      <span class="inline-flex items-center space-x-1 px-2 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs badge-short" title="Defisit Fisik: Kurang Rp ${formatThousand(Math.abs(netDiff))}">
        <i data-lucide="alert-circle" class="w-3 h-3 text-rose-600 mr-0.5"></i>
        <span>${labelKurang}</span>
      </span>
    `;
  } else {
    return `
      <span class="inline-flex items-center space-x-1 px-2 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs badge-over" title="Surplus Fisik: Lebih Rp ${formatThousand(netDiff)}">
        <i data-lucide="alert-triangle" class="w-3 h-3 text-amber-600 mr-0.5"></i>
        <span>Lebih ${formatRp(netDiff)}</span>
      </span>
    `;
  }
}

function renderPaymentDiffContent(pmId) {
  const data = kasirState.payments[pmId] || { pos: '', actual: '', diff: 0 };
  const rawDiff = Number(data.diff) || 0;
  const bapData = calculateBapAdjustments();
  const bapAdj = bapData.adjustments[pmId] || 0;
  const netDiff = Math.round(rawDiff + bapAdj);

  const displayRaw = formatAccountingRp(rawDiff);
  const displayNet = formatAccountingRp(netDiff);

  if (bapAdj !== 0) {
    return `
      <div class="flex flex-col items-end space-y-1">
        <span class="font-bold ${rawDiff < 0 ? 'text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 inline-block diff-negative' : (rawDiff > 0 ? 'text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 inline-block diff-positive' : 'text-slate-500')}">${displayRaw}</span>
        <span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded ${bapAdj > 0 ? 'bg-blue-50 text-blue-800 border border-blue-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}" title="Penyesuaian dari BAP">
          BAP: ${bapAdj > 0 ? '+' : ''}${formatRp(bapAdj)}
        </span>
        <span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded ${Math.abs(netDiff) < 1 ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 badge-balance' : (netDiff < 0 ? 'bg-rose-100 text-rose-800 badge-short' : 'bg-amber-100 text-amber-800 badge-over')}">
          ${Math.abs(netDiff) < 1 ? '✓ Balance (0)' : 'Sisa: ' + displayNet}
        </span>
      </div>
    `;
  } else {
    return `
      <span id="diff-${pmId}" class="font-bold ${rawDiff < 0 ? 'text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200 inline-block diff-negative' : (rawDiff > 0 ? 'text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 inline-block diff-positive' : 'text-slate-500 font-medium')}">${displayRaw}</span>
    `;
  }
}

function renderReconciliationImbalanceNotes() {
  const container = document.getElementById('reconciliation-imbalance-notes');
  if (!container) return;

  const status = getReconciliationBalanceStatus();

  let hasAnyTransaction = false;
  PAYMENT_METHODS.forEach(pm => {
    const data = kasirState.payments[pm.id] || {};
    if (Number(data.pos) > 0 || Number(data.actual) > 0) {
      hasAnyTransaction = true;
    }
  });

  if (!hasAnyTransaction && kasirState.bapList.length === 0) {
    container.innerHTML = '';
    return;
  }

  if (status.isBalanced) {
    container.innerHTML = `
      <div class="mt-4 p-3.5 bg-emerald-50/90 border border-emerald-300 rounded-xl text-xs text-emerald-950 flex items-start space-x-3 shadow-2xs">
        <i data-lucide="check-circle-2" class="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"></i>
        <div class="flex-1">
          <div class="flex items-center justify-between">
            <span class="font-bold text-emerald-950 text-xs sm:text-sm">✓ STATUS REKONSILIASI: 100% BALANCE (TEREKONSILIASI PENUH)</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-900">Net Selisih: Rp 0</span>
          </div>
          <p class="text-[11px] text-emerald-800 mt-1 leading-relaxed">
            Seluruh saldo transaksi input POS dan fisik aktual telah balance dan terekonsiliasi. Selisih fisik yang ada telah terkompensasi penuh oleh Berita Acara Peristiwa (BAP). Laporan siap disahkan dan disubmit.
          </p>
        </div>
      </div>
    `;
  } else {
    const isAlgebraicallyZero = Math.abs(status.totalNetDiff) < 1;
    container.innerHTML = `
      <div class="mt-4 p-4 bg-rose-50/95 border-2 border-rose-300 rounded-xl text-xs text-rose-950 space-y-3 shadow-2xs">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-2 border-b border-rose-200">
          <div class="flex items-center space-x-2">
            <i data-lucide="alert-triangle" class="w-5 h-5 text-rose-600 shrink-0"></i>
            <div>
              <span class="font-bold text-rose-950 text-xs sm:text-sm">CATATAN SELISIH BELUM BALANCE:</span>
              <span class="text-[11px] text-rose-800 ml-1">(${status.imbalancedMethods.length} Metode Pembayaran Belum Balance)</span>
            </div>
          </div>
          <span class="text-[11px] font-bold px-2.5 py-1 rounded-full ${isAlgebraicallyZero ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-rose-200 text-rose-900'} self-start sm:self-auto font-mono">
            ${isAlgebraicallyZero ? 'Total Akumulasi: Rp 0 (Silang Antar Metode)' : `Total Net Selisih: ${status.totalNetDiff >= 0 ? '+' : ''}${formatRp(status.totalNetDiff)}`}
          </span>
        </div>

        <p class="text-[11.5px] text-rose-900 leading-relaxed">
          ${isAlgebraicallyZero 
            ? 'Meskipun total akumulasi seluruh metode bernilai <b>Rp 0</b> (karena selisih lebih dan selisih kurang saling meniadakan secara nominal), sistem mendeteksi ada metode pembayaran yang <b>belum balance secara individu</b> (silang antar metode):'
            : 'Berikut adalah rincian metode pembayaran yang <b>belum balance</b> beserta rincian selisihnya:'}
        </p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${status.imbalancedMethods.map(item => `
            <div class="p-3 bg-white rounded-xl border border-rose-200 shadow-2xs space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="font-bold text-slate-900 text-xs">${item.name}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${item.netDiff < 0 ? 'bg-rose-100 text-rose-800 border border-rose-200' : 'bg-amber-100 text-amber-800 border border-amber-200'}">
                  ${item.netDiff < 0 ? 'Kurang (Defisit)' : 'Lebih (Surplus)'} ${formatRp(Math.abs(item.netDiff))}
                </span>
              </div>
              <div class="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2 rounded-lg font-mono">
                <div><span class="text-slate-500">POS:</span> <span class="font-bold text-slate-800">${formatRp(item.pos)}</span></div>
                <div><span class="text-slate-500">Fisik:</span> <span class="font-bold text-slate-900">${formatRp(item.actual)}</span></div>
                <div><span class="text-slate-500">Selisih Fisik:</span> <span class="font-bold ${item.rawDiff < 0 ? 'text-rose-600' : (item.rawDiff > 0 ? 'text-emerald-600' : 'text-slate-600')}">${formatRp(item.rawDiff)}</span></div>
                <div><span class="text-slate-500">Kompensasi BAP:</span> <span class="font-bold ${item.bapAdj !== 0 ? (item.bapAdj > 0 ? 'text-blue-600' : 'text-amber-800') : 'text-slate-400'}">${item.bapAdj !== 0 ? (item.bapAdj > 0 ? '+' : '') + formatRp(item.bapAdj) : 'Rp 0'}</span></div>
              </div>
              ${item.notes ? `
                <div class="text-[10.5px] text-slate-600 bg-amber-50/70 p-1.5 rounded border border-amber-200/80">
                  <span class="font-semibold text-amber-900">Catatan Kasir:</span> "${item.notes}"
                </div>
              ` : `
                <div class="text-[10px] text-slate-400 italic">Belum ada catatan alasan selisih pada baris tabel.</div>
              `}
            </div>
          `).join('')}
        </div>

        <div class="p-2.5 bg-amber-50 rounded-lg border border-amber-300 text-[11px] text-amber-950 flex items-start space-x-2">
          <i data-lucide="info" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5"></i>
          <div>
            <b>Panduan Penyelesaian:</b> Jika selisih disebabkan customer salah bayar / kasir salah tekan tipe pembayaran di POS (Cross-payment) atau salah nominal transaksi di mesin EDC, tambahkan kasus pada <b>Berita Acara Peristiwa (BAP)</b> di bawah agar saldo otomatis dikompensasikan menjadi Balance (0).
          </div>
        </div>
      </div>
    `;
  }

  lucide.createIcons();
}

function updateAllPaymentDiffDisplays() {
  PAYMENT_METHODS.forEach(pm => {
    const cell = document.getElementById(`diff-cell-${pm.id}`);
    if (cell) {
      cell.innerHTML = renderPaymentDiffContent(pm.id);
    }
    const balanceCell = document.getElementById(`balance-cell-${pm.id}`);
    if (balanceCell) {
      balanceCell.innerHTML = renderPaymentBalanceStatusBadge(pm.id);
    }
  });
  renderReconciliationImbalanceNotes();
  lucide.createIcons();
}

function handleTableKeyNavigation(e, pmId, col, rowIdx) {
  if (e.key === 'Enter') {
    e.preventDefault();
    if (col === 'pos') {
      const actInput = document.getElementById(`act-${pmId}`);
      if (actInput) {
        actInput.focus();
        actInput.select();
      }
    } else if (col === 'actual') {
      const nextIdx = rowIdx + 1;
      if (nextIdx < PAYMENT_METHODS.length) {
        const nextPm = PAYMENT_METHODS[nextIdx];
        const nextPos = document.getElementById(`pos-${nextPm.id}`);
        if (nextPos) {
          nextPos.focus();
          nextPos.select();
        }
      } else {
        const noteInput = document.getElementById(`note-${pmId}`);
        if (noteInput) noteInput.focus();
      }
    }
  } else if (e.key === 'ArrowDown') {
    const nextIdx = rowIdx + 1;
    if (nextIdx < PAYMENT_METHODS.length) {
      e.preventDefault();
      const nextPm = PAYMENT_METHODS[nextIdx];
      const target = document.getElementById(`${col === 'pos' ? 'pos' : 'act'}-${nextPm.id}`);
      if (target) {
        target.focus();
        target.select();
      }
    }
  } else if (e.key === 'ArrowUp') {
    const prevIdx = rowIdx - 1;
    if (prevIdx >= 0) {
      e.preventDefault();
      const prevPm = PAYMENT_METHODS[prevIdx];
      const target = document.getElementById(`${col === 'pos' ? 'pos' : 'act'}-${prevPm.id}`);
      if (target) {
        target.focus();
        target.select();
      }
    }
  }
}
window.handleTableKeyNavigation = handleTableKeyNavigation;

function renderPaymentTable() {
  const tbody = document.getElementById('payment-table-body');
  tbody.innerHTML = '';

  PAYMENT_METHODS.forEach((pm, idx) => {
    const data = kasirState.payments[pm.id] || { pos: '', actual: '', diff: 0, notes: '' };
    const photoData = kasirState.photos[pm.id];
    const hasPhoto = !!photoData;
    const photoSrc = photoData?.base64 || (typeof photoData === 'string' ? photoData : null);
    const filename = photoData?.filename || generateSettlementFilename(pm.id);

    let badgeClass = 'bg-slate-100 text-slate-700';
    if (pm.category === 'EDC') badgeClass = 'bg-blue-100 text-blue-800 border-blue-200';
    else if (pm.category === 'Tunai') badgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
    else if (pm.category === 'Online') badgeClass = 'bg-purple-100 text-purple-800 border-purple-200';
    else if (pm.category === 'E-Wallet') badgeClass = 'bg-amber-100 text-amber-800 border-amber-200';
    else if (pm.category === 'Member') badgeClass = 'bg-teal-100 text-teal-800 border-teal-200';
    else if (pm.category === 'Voucher') badgeClass = 'bg-rose-100 text-rose-800 border-rose-200';

    const dateScanStatus = photoData?.dateScanStatus;
    const detectedDate = photoData?.detectedDate;

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-200/50 bg-slate-100/60 transition-colors payment-row border-b border-slate-200';
    tr.id = `row-${pm.id}`;

    tr.innerHTML = `
      <td class="py-3 px-3.5">
        <span class="font-bold text-slate-800 text-xs sm:text-sm">${pm.name}</span>
      </td>
      <td class="py-3 px-3 text-center">
        <span class="text-[10px] px-2.5 py-0.5 rounded-md font-semibold border inline-block whitespace-nowrap ${badgeClass}">${pm.category}</span>
      </td>
      <td class="py-3 px-3.5">
        <div class="relative rounded-lg shadow-2xs group">
          <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-slate-400 font-mono font-medium select-none">Rp</span>
          <input type="text" inputmode="numeric" id="pos-${pm.id}" tabindex="${10 + (idx * 3)}" value="${data.pos ? formatThousand(data.pos) : ''}" placeholder="0" 
            oninput="handlePaymentInput('${pm.id}', 'pos', this)"
            onkeydown="handleTableKeyNavigation(event, '${pm.id}', 'pos', ${idx})"
            class="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 hover:border-slate-400 rounded-lg text-xs font-mono text-right font-medium text-slate-800 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition shadow-2xs">
        </div>
      </td>
      <td class="py-3 px-3.5">
        <div class="relative rounded-lg shadow-2xs group">
          <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-slate-400 font-mono font-medium select-none">Rp</span>
          <input type="text" inputmode="numeric" id="act-${pm.id}" tabindex="${10 + (idx * 3) + 1}" value="${data.actual ? formatThousand(data.actual) : ''}" placeholder="0" 
            oninput="handlePaymentInput('${pm.id}', 'actual', this)"
            onkeydown="handleTableKeyNavigation(event, '${pm.id}', 'actual', ${idx})"
            class="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 hover:border-slate-400 rounded-lg text-xs font-mono text-right font-bold text-slate-900 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition shadow-2xs">
        </div>
      </td>
      <td class="py-3 px-3.5 text-right font-mono text-xs" id="diff-cell-${pm.id}">
        ${renderPaymentDiffContent(pm.id)}
      </td>
      <td class="py-3 px-3 text-center" id="balance-cell-${pm.id}">
        ${renderPaymentBalanceStatusBadge(pm.id)}
      </td>
      <td class="py-3 px-3.5">
        <input type="text" id="note-${pm.id}" tabindex="${10 + (idx * 3) + 2}" value="${data.notes || ''}" placeholder="Alasan jika ada selisih..." 
          oninput="onPaymentNotesChange('${pm.id}')"
          class="w-full px-2.5 py-1.5 bg-white border border-slate-300 hover:border-slate-400 rounded-lg text-xs text-slate-700 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition shadow-2xs">
      </td>
      <td class="py-3 px-3.5 text-center">
        ${pm.isEdc ? `
          <div class="flex flex-col items-center space-y-1.5" id="photo-box-${pm.id}">
            ${hasPhoto ? `
              <div class="flex items-center space-x-2">
                <div class="relative group cursor-pointer shrink-0" onclick="viewPhotoModal('${photoSrc}', '${filename}')" title="Klik untuk lihat foto settlement">
                  <img src="${photoSrc}" class="w-10 h-10 rounded-lg object-cover border border-emerald-500 shadow-2xs group-hover:opacity-90 transition">
                  <span class="absolute -top-1 -right-1 bg-emerald-600 text-white rounded-full p-0.5 shadow-2xs"><i data-lucide="check" class="w-2.5 h-2.5"></i></span>
                </div>
                <div class="flex-1 min-w-0 text-left">
                  <span class="font-mono text-[10px] text-emerald-800 bg-emerald-50 font-bold px-1.5 py-0.5 rounded border border-emerald-200 block truncate max-w-[140px]" title="Auto-Rename: ${filename}">
                    ${filename}
                  </span>
                  <div class="flex items-center space-x-2.5 mt-0.5 text-[10px]">
                    <button type="button" onclick="downloadSettlementPhoto('${pm.id}')" class="text-emerald-700 hover:text-emerald-800 font-semibold flex items-center transition">
                      <i data-lucide="download" class="w-2.5 h-2.5 mr-0.5"></i>Unduh
                    </button>
                    <button type="button" onclick="removeEdcPhoto('${pm.id}')" class="text-rose-500 hover:text-rose-700 font-semibold flex items-center transition">
                      <i data-lucide="trash-2" class="w-2.5 h-2.5 mr-0.5"></i>Hapus
                    </button>
                  </div>
                </div>
              </div>

              <!-- OCR Date Scanning Status Badge & Warning -->
              ${dateScanStatus === 'scanning' ? `
                <div class="flex items-center space-x-1 text-[9px] text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded mt-1 animate-pulse">
                  <i data-lucide="loader-2" class="w-2.5 h-2.5 animate-spin"></i>
                  <span>Scan tgl...</span>
                </div>
              ` : (dateScanStatus === 'match' ? `
                <div class="flex items-center space-x-1 text-[9px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-1.5 py-0.5 rounded mt-1 shadow-2xs">
                  <i data-lucide="check-circle-2" class="w-3 h-3 text-emerald-600 shrink-0"></i>
                  <span>Tgl: ${detectedDate} ✓</span>
                </div>
              ` : (dateScanStatus === 'mismatch' ? `
                <div class="p-1.5 bg-rose-50 border-2 border-rose-400 rounded-lg text-rose-900 text-[10px] leading-tight text-left mt-1 shadow-2xs max-w-[170px]">
                  <div class="font-bold text-rose-900 flex items-center space-x-1">
                    <i data-lucide="alert-triangle" class="w-3 h-3 text-rose-600 shrink-0"></i>
                    <span>TGL STRUK BEDA!</span>
                  </div>
                  <div class="mt-0.5 font-mono text-[9px]">Struk: <b class="text-rose-700 underline">${detectedDate}</b></div>
                  <div class="font-mono text-[9px]">Closing: <b class="text-slate-800">${formatDateIndo(kasirState.tanggal)}</b></div>
                  <div class="text-[9px] text-rose-600 mt-0.5 font-sans font-medium">⚠️ Periksa struk hari ini</div>
                </div>
              ` : (dateScanStatus === 'unreadable' ? `
                <div class="text-[9px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded mt-1 text-center" title="Tanggal tidak terdeteksi otomatis, pastikan tanggal struk fisik sudah sesuai">
                  <span>Tgl tdk terbaca</span>
                </div>
              ` : '')))}
            ` : `
              <div>
                <button type="button" onclick="triggerEdcPhotoUpload('${pm.id}')" class="inline-flex items-center space-x-1.5 px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-lg text-[11px] font-bold transition shadow-2xs active:scale-[0.98]">
                  <i data-lucide="camera" class="w-3.5 h-3.5 text-emerald-600"></i>
                  <span>Foto Settlement</span>
                </button>
                <input type="file" id="photo-input-${pm.id}" accept="image/*" capture="environment" class="hidden" onchange="handleEdcPhotoUpload('${pm.id}', this)">
                <span class="text-[9px] text-slate-400 block font-mono mt-0.5 truncate max-w-[130px] text-center">${filename}</span>
              </div>
            `}
          </div>
        ` : `
          <span class="text-[11px] text-slate-400 italic">Non-EDC</span>
        `}
      </td>
    `;
    tbody.appendChild(tr);
  });

  recalculateTotals();
  lucide.createIcons();
}

function onPaymentValueChange(pmId) {
  const posEl = document.getElementById(`pos-${pmId}`);
  const actEl = document.getElementById(`act-${pmId}`);
  const posVal = posEl ? parseNominal(posEl.value) : (kasirState.payments[pmId]?.pos || 0);
  const actVal = actEl ? parseNominal(actEl.value) : (kasirState.payments[pmId]?.actual || 0);
  const diffVal = actVal - posVal;

  if (!kasirState.payments[pmId]) kasirState.payments[pmId] = {};
  kasirState.payments[pmId].pos = posVal;
  kasirState.payments[pmId].actual = actVal;
  kasirState.payments[pmId].diff = diffVal;

  const diffCell = document.getElementById(`diff-cell-${pmId}`);
  if (diffCell) {
    diffCell.innerHTML = renderPaymentDiffContent(pmId);
  }
  const balanceCell = document.getElementById(`balance-cell-${pmId}`);
  if (balanceCell) {
    balanceCell.innerHTML = renderPaymentBalanceStatusBadge(pmId);
  }

  highlightRequiredNote(pmId, diffVal !== 0);
  recalculateTotals();
  renderReconciliationImbalanceNotes();
  lucide.createIcons();
  saveKasirDraft(false);
}

function onPaymentNotesChange(pmId) {
  const note = document.getElementById(`note-${pmId}`).value;
  if (!kasirState.payments[pmId]) kasirState.payments[pmId] = {};
  kasirState.payments[pmId].notes = note;
  renderReconciliationImbalanceNotes();
  saveKasirDraft(false);
}

function highlightRequiredNote(pmId, isRequired) {
  const noteEl = document.getElementById(`note-${pmId}`);
  if (!noteEl) return;
  if (isRequired && !noteEl.value.trim()) {
    noteEl.classList.add('border-amber-400', 'bg-amber-50/70', 'ring-2', 'ring-amber-400/20');
  } else {
    noteEl.classList.remove('border-amber-400', 'bg-amber-50/70', 'ring-2', 'ring-amber-400/20');
  }
}

function recalculateTotals() {
  let totalPos = 0;
  let totalAct = 0;

  PAYMENT_METHODS.forEach(pm => {
    const data = kasirState.payments[pm.id] || {};
    totalPos += Number(data.pos) || 0;
    totalAct += Number(data.actual) || 0;
  });

  const totalDiff = totalAct - totalPos;
  const bapData = calculateBapAdjustments();
  const totalBapAdj = Object.values(bapData.adjustments).reduce((a, b) => a + b, 0);
  const totalNetDiff = totalDiff + totalBapAdj;

  // Update Table Footer Values
  document.getElementById('total-pos-val').textContent = formatRp(totalPos);
  document.getElementById('total-actual-val').textContent = formatRp(totalAct);
  
  const diffEl = document.getElementById('total-diff-val');
  if (totalBapAdj !== 0) {
    diffEl.innerHTML = `
      <div>${formatAccountingRp(totalDiff)}</div>
      <div class="text-[10px] ${totalNetDiff === 0 ? 'text-emerald-700 font-bold' : (totalNetDiff < 0 ? 'text-rose-600 font-bold' : 'text-amber-700 font-bold')}">
        Setelah BAP: ${formatAccountingRp(totalNetDiff)} ${totalNetDiff === 0 ? '(✓ Balance)' : ''}
      </div>
    `;
  } else {
    diffEl.textContent = formatAccountingRp(totalDiff);
  }

  if (totalDiff < 0) {
    diffEl.className = 'py-3.5 px-3.5 text-right font-mono text-xs text-rose-600 font-bold';
  } else if (totalDiff > 0) {
    diffEl.className = 'py-3.5 px-3.5 text-right font-mono text-xs text-emerald-600 font-bold';
  } else {
    diffEl.className = 'py-3.5 px-3.5 text-right font-mono text-xs text-slate-700 font-semibold';
  }

  // Update Table Footer: Status Balance Overall Cell
  const totalBalanceCell = document.getElementById('total-balance-status-val');
  const balanceStatus = getReconciliationBalanceStatus();
  if (totalBalanceCell) {
    if (balanceStatus.isBalanced) {
      totalBalanceCell.innerHTML = `
        <span class="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">
          <i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-600 mr-1"></i>
          <span>100% BALANCE</span>
        </span>
      `;
    } else {
      totalBalanceCell.innerHTML = `
        <span class="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs animate-pulse">
          <i data-lucide="alert-triangle" class="w-3.5 h-3.5 text-rose-600 mr-1"></i>
          <span>TIDAK BALANCE</span>
        </span>
      `;
    }
  }

  // Update Top KPI Metric Balance Card (Raw Diff)
  const kpiPos = document.getElementById('kpi-pos-val');
  if (kpiPos) kpiPos.textContent = formatRp(totalPos);

  const kpiAct = document.getElementById('kpi-actual-val');
  if (kpiAct) kpiAct.textContent = formatRp(totalAct);

  const miniDiff = document.getElementById('kasir-total-selisih');
  if (miniDiff) miniDiff.textContent = formatAccountingRp(totalDiff);

  const kpiCard = document.getElementById('selisih-kpi-card');
  const kpiBadge = document.getElementById('selisih-status-badge');
  if (kpiCard && kpiBadge) {
    if (totalDiff === 0) {
      kpiCard.className = 'p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200/80 shadow-2xs transition-all duration-200';
      kpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-sans';
      kpiBadge.textContent = '✓ Balance';
      if (miniDiff) miniDiff.className = 'font-mono text-base sm:text-lg font-bold text-emerald-800 tracking-tight';
    } else if (totalDiff < 0) {
      kpiCard.className = 'p-3.5 bg-rose-50/70 rounded-xl border border-rose-300 shadow-2xs shadow-rose-500/5 transition-all duration-200';
      kpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 font-sans';
      kpiBadge.textContent = '⚠️ Minus (Kurang)';
      if (miniDiff) miniDiff.className = 'font-mono text-base sm:text-lg font-bold text-rose-600 tracking-tight';
    } else {
      kpiCard.className = 'p-3.5 bg-amber-50/70 rounded-xl border border-amber-300 shadow-2xs shadow-amber-500/5 transition-all duration-200';
      kpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 font-sans';
      kpiBadge.textContent = 'ℹ️ Plus (Lebih)';
      if (miniDiff) miniDiff.className = 'font-mono text-base sm:text-lg font-bold text-amber-700 tracking-tight';
    }
  }

  // Update 4th KPI Card: Status Setelah BAP
  const bapKpiCard = document.getElementById('bap-adjusted-kpi-card');
  const bapKpiBadge = document.getElementById('bap-adjusted-badge');
  const bapKpiVal = document.getElementById('bap-adjusted-val');
  const bapKpiSub = document.getElementById('bap-adjusted-sub');

  if (bapKpiCard && bapKpiBadge && bapKpiVal) {
    bapKpiVal.textContent = formatAccountingRp(totalNetDiff);

    if (kasirState.bapList.length === 0) {
      bapKpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-sans';
      bapKpiBadge.textContent = 'Belum ada BAP';
      bapKpiCard.className = 'p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 shadow-2xs transition-all duration-200';
      if (bapKpiSub) bapKpiSub.textContent = '(Net Selisih)';
    } else {
      if (totalNetDiff === 0) {
        bapKpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-sans';
        bapKpiBadge.textContent = '✓ 100% Balance';
        bapKpiCard.className = 'p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-300 shadow-sm shadow-emerald-500/10 transition-all duration-200';
        if (bapKpiSub) bapKpiSub.textContent = '(Selesai via BAP)';
      } else if (totalNetDiff < 0) {
        bapKpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-sans';
        bapKpiBadge.textContent = '⚠️ Ada Sisa Minus';
        bapKpiCard.className = 'p-3.5 bg-rose-50/80 rounded-xl border border-rose-300 shadow-2xs transition-all duration-200';
        if (bapKpiSub) bapKpiSub.textContent = '(Belum Tertutup)';
      } else {
        bapKpiBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-sans';
        bapKpiBadge.textContent = 'ℹ️ Ada Sisa Plus';
        bapKpiCard.className = 'p-3.5 bg-amber-50/80 rounded-xl border border-amber-300 shadow-2xs transition-all duration-200';
        if (bapKpiSub) bapKpiSub.textContent = '(Belum Tertutup)';
      }
    }
  }

  renderBapReconciliationMatrix();
  renderReconciliationImbalanceNotes();
  checkAllPhotosDateWarnings();
}

function triggerEdcPhotoUpload(pmId) {
  const input = document.getElementById(`photo-input-${pmId}`);
  if (input) input.click();
}

function handleEdcPhotoUpload(pmId, input) {
  if (input.files && input.files[0]) {
    const autoFilename = generateSettlementFilename(pmId);
    compressImage(input.files[0], autoFilename, (base64) => {
      kasirState.photos[pmId] = {
        base64: base64,
        filename: autoFilename,
        dateScanStatus: 'scanning',
        detectedDate: null,
        rawDetectedText: ''
      };
      renderPaymentTable();
      saveKasirDraft(false);
      showToast(`Foto settlement disimpan: ${autoFilename}. Memindai tanggal struk...`, 'info');
      scanReceiptDate(pmId, base64);
    });
  }
}

function removeEdcPhoto(pmId) {
  delete kasirState.photos[pmId];
  renderPaymentTable();
  checkAllPhotosDateWarnings();
  saveKasirDraft(false);
}

function downloadSettlementPhoto(pmId) {
  const photo = kasirState.photos[pmId];
  if (!photo) return;
  const src = photo.base64 || photo;
  const filename = photo.filename || generateSettlementFilename(pmId);

  const a = document.createElement('a');
  a.href = src;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast(`File diunduh sebagai: ${filename}`, 'info');
}

// =========================================================================
// DATA FISIK VOUCHER (AUTO HITUNG TOTAL LEMBAR + NOTES)
// Formula: (No. Akhir - No. Awal) + 1
// =========================================================================
function calculateVoucherFormula(noAwal, noAkhir) {
  const awalStr = noAwal ? String(noAwal).trim() : '';
  const akhirStr = noAkhir ? String(noAkhir).trim() : '';

  // Single voucher cases: only one number provided or both identical
  if (awalStr && !akhirStr) return 1;
  if (!awalStr && akhirStr) return 1;
  if (awalStr && akhirStr && awalStr.toUpperCase() === akhirStr.toUpperCase()) return 1;

  if (!awalStr || !akhirStr) return 0;

  // Kasus 1: Angka murni (misal: "001" dan "020", atau "100" dan "115")
  if (/^\d+$/.test(awalStr) && /^\d+$/.test(akhirStr)) {
    const intAwal = parseInt(awalStr, 10);
    const intAkhir = parseInt(akhirStr, 10);
    if (!isNaN(intAwal) && !isNaN(intAkhir) && intAkhir >= intAwal) {
      return (intAkhir - intAwal) + 1;
    }
    return 0;
  }

  // Kasus 2: Alfanumerik dengan akhiran nomor seri (misal: "RMB-001" dan "RMB-020")
  const matchAwal = awalStr.match(/\d+$/);
  const matchAkhir = akhirStr.match(/\d+$/);
  if (matchAwal && matchAkhir) {
    // Validate that non-numeric prefixes match exactly (e.g. RMB- vs RMB-)
    const prefixA = awalStr.slice(0, awalStr.length - matchAwal[0].length).toUpperCase();
    const prefixB = akhirStr.slice(0, akhirStr.length - matchAkhir[0].length).toUpperCase();
    if (prefixA !== prefixB) {
      return 0; // Prefixes differ: invalid series range!
    }

    const numA = parseInt(matchAwal[0], 10);
    const numB = parseInt(matchAkhir[0], 10);
    if (!isNaN(numA) && !isNaN(numB) && numB >= numA) {
      return (numB - numA) + 1;
    }
  }

  return 0;
}

function calculateGrandTotalVoucher() {
  if (!kasirState.vouchers || kasirState.vouchers.length === 0) return 0;
  return kasirState.vouchers.reduce((acc, v) => acc + (Number(v.totalLembar) || 0), 0);
}

function renderVoucherTable() {
  const container = document.getElementById('voucher-rows-container');
  const emptyState = document.getElementById('voucher-empty-state');
  const summaryBox = document.getElementById('voucher-summary-box');
  const grandTotalEl = document.getElementById('voucher-grand-total');

  if (!container) return;
  container.innerHTML = '';

  if (!kasirState.vouchers || kasirState.vouchers.length === 0) {
    if (emptyState) emptyState.classList.remove('hidden');
    if (summaryBox) summaryBox.classList.add('hidden');
    return;
  }

  if (emptyState) emptyState.classList.add('hidden');
  if (summaryBox) summaryBox.classList.remove('hidden');

  kasirState.vouchers.forEach((v, idx) => {
    const totalLembar = calculateVoucherFormula(v.noAwal, v.noAkhir);
    v.totalLembar = totalLembar;

    const row = document.createElement('div');
    row.id = `voucher-row-${idx}`;
    row.className = 'p-3.5 bg-slate-50/90 rounded-xl border border-slate-200 space-y-3 hover:border-emerald-300 transition shadow-xs';
    row.innerHTML = `
      <div class="flex items-center justify-between text-xs pb-2 border-b border-slate-200/70">
        <div class="flex items-center space-x-2">
          <span class="w-5 h-5 rounded-md bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-[11px]">#${idx + 1}</span>
          <span class="font-bold text-slate-800">Seri Voucher Fisik</span>
        </div>
        <button type="button" onclick="removeVoucherRow(${idx})" class="text-rose-600 hover:text-rose-800 text-xs font-semibold flex items-center space-x-1">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          <span>Hapus Baris</span>
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
        <!-- Jenis Voucher -->
        <div class="sm:col-span-3">
          <label class="block font-semibold text-slate-700 mb-1">Tipe Voucher</label>
          <select onchange="updateVoucherField(${idx}, 'tipe', this.value)" class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none">
            <option value="VOUCHER RMB" ${v.tipe === 'VOUCHER RMB' ? 'selected' : ''}>VOUCHER RMB</option>
            <option value="VOUCHER MALL" ${v.tipe === 'VOUCHER MALL' ? 'selected' : ''}>VOUCHER MALL</option>
            <option value="VOUCHER SODEXO" ${v.tipe === 'VOUCHER SODEXO' ? 'selected' : ''}>VOUCHER SODEXO</option>
            <option value="VOUCHER DISKON INTERNAL" ${v.tipe === 'VOUCHER DISKON INTERNAL' ? 'selected' : ''}>VOUCHER DISKON INTERNAL</option>
            <option value="LAINNYA" ${v.tipe === 'LAINNYA' ? 'selected' : ''}>LAINNYA</option>
          </select>
        </div>

        <!-- No. Awal -->
        <div class="sm:col-span-2">
          <label class="block font-semibold text-slate-700 mb-1">No. Awal</label>
          <input type="text" inputmode="numeric" value="${v.noAwal || ''}" placeholder="Cth: 001" 
            oninput="updateVoucherField(${idx}, 'noAwal', this.value)"
            class="w-full px-2.5 py-1.5 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none shadow-2xs transition">
        </div>

        <!-- No. Akhir -->
        <div class="sm:col-span-2">
          <label class="block font-semibold text-slate-700 mb-1">No. Akhir</label>
          <input type="text" inputmode="numeric" value="${v.noAkhir || ''}" placeholder="Cth: 020" 
            oninput="updateVoucherField(${idx}, 'noAkhir', this.value)"
            class="w-full px-2.5 py-1.5 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-800 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none shadow-2xs transition">
        </div>

        <!-- Total Lembar Box (Auto formula: Akhir - Awal + 1) -->
        <div class="sm:col-span-2">
          <label class="block font-semibold text-emerald-800 mb-1">
            <span>Total Lembar</span>
            <span class="text-[9px] text-slate-400 font-normal block leading-none">(Akhir - Awal + 1)</span>
          </label>
          <div id="voucher-total-display-${idx}" class="px-2.5 py-1.5 bg-emerald-50 border border-emerald-300 rounded-lg text-xs font-mono font-bold text-emerald-900 flex items-center justify-between">
            <span id="voucher-total-num-${idx}">${totalLembar}</span>
            <span class="text-[10px] font-normal text-emerald-700">Lembar</span>
          </div>
        </div>

        <!-- Notes / Catatan Samping -->
        <div class="sm:col-span-3">
          <label class="block font-semibold text-slate-700 mb-1">Notes / Catatan</label>
          <input type="text" value="${v.notes || ''}" placeholder="Catatan voucher / promo..." 
            oninput="updateVoucherField(${idx}, 'notes', this.value)"
            class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none">
        </div>
      </div>
    `;
    container.appendChild(row);
  });

  if (grandTotalEl) {
    grandTotalEl.textContent = `${calculateGrandTotalVoucher()} Lembar`;
  }

  lucide.createIcons();
}

function addVoucherRow() {
  if (!kasirState.vouchers) kasirState.vouchers = [];
  kasirState.vouchers.push({
    tipe: 'VOUCHER RMB',
    noAwal: '',
    noAkhir: '',
    totalLembar: 0,
    notes: ''
  });
  renderVoucherTable();
  saveKasirDraft(false);
}

function removeVoucherRow(idx) {
  if (kasirState.vouchers && kasirState.vouchers[idx]) {
    kasirState.vouchers.splice(idx, 1);
    renderVoucherTable();
    saveKasirDraft(false);
  }
}

function updateVoucherField(idx, field, val) {
  if (!kasirState.vouchers || !kasirState.vouchers[idx]) return;
  kasirState.vouchers[idx][field] = val;

  if (field === 'noAwal' || field === 'noAkhir') {
    const awal = kasirState.vouchers[idx].noAwal;
    const akhir = kasirState.vouchers[idx].noAkhir;
    const total = calculateVoucherFormula(awal, akhir);
    kasirState.vouchers[idx].totalLembar = total;

    // Update realtime tanpa me-render ulang seluruh list agar cursor input tidak loncat
    const numEl = document.getElementById(`voucher-total-num-${idx}`);
    if (numEl) numEl.textContent = total;

    const grandTotalEl = document.getElementById('voucher-grand-total');
    if (grandTotalEl) grandTotalEl.textContent = `${calculateGrandTotalVoucher()} Lembar`;
  }

  saveKasirDraft(false);
}

// ==========================================
// BAP (BERITA ACARA PERISTIWA)
// ==========================================
function swapBapSalahTipe(idx) {
  if (!kasirState.bapList[idx]) return;
  const bap = kasirState.bapList[idx];
  const tempTipe = bap.tipeSalah;
  const tempNom = bap.nominalSalah;
  bap.tipeSalah = bap.tipeBenar;
  bap.nominalSalah = bap.nominalBenar;
  bap.tipeBenar = tempTipe;
  bap.nominalBenar = tempNom;
  renderBapTable();
  recalculateTotals();
  updateAllPaymentDiffDisplays();
  saveKasirDraft(false);
  showToast('Posisi Yang Salah & Yang Seharusnya berhasil ditukar!', 'info');
}

function renderSalahTipeFeedbackText(bap, idx) {
  const pmSalah = bap.tipeSalah;
  const pmBenar = bap.tipeBenar;
  const nomSalah = parseNominal(bap.nominalSalah);
  const nomBenar = parseNominal(bap.nominalBenar);
  const nameSalah = getPaymentName(pmSalah);
  const nameBenar = getPaymentName(pmBenar);

  if (!pmSalah && !pmBenar && nomSalah === 0 && nomBenar === 0) {
    return `
      <div class="flex items-center space-x-2 text-slate-500 text-xs">
        <i data-lucide="info" class="w-4 h-4 text-amber-600 shrink-0"></i>
        <span>Pilih metode pembayaran yang salah menerima pembayaran (-) dan metode yang seharusnya menerima (+) untuk melihat perhitungan otomatis.</span>
      </div>
    `;
  }

  const isBalanced = (pmSalah && pmBenar && nomSalah > 0 && nomBenar > 0 && nomSalah === nomBenar);

  // Check reconciliation raw differences for smart guidance
  const rawDiffSalah = (kasirState.payments[pmSalah] && Number(kasirState.payments[pmSalah].diff)) || 0;
  const rawDiffBenar = (kasirState.payments[pmBenar] && Number(kasirState.payments[pmBenar].diff)) || 0;
  const isPossiblyInverted = (pmSalah && pmBenar && rawDiffSalah < 0 && rawDiffBenar > 0);

  return `
    <div class="space-y-2.5 text-xs">
      <div class="flex items-center justify-between pb-1.5 border-b border-amber-200/80">
        <span class="font-bold text-slate-800 flex items-center space-x-1.5">
          <i data-lucide="scale" class="w-4 h-4 text-amber-600"></i>
          <span>Perhitungan Rekonsiliasi Setelah BAP (Cross-Adjustment):</span>
        </span>
        ${isBalanced ? `
          <span class="px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px]">
            ✓ BALANCE (TEREKONSILIASI)
          </span>
        ` : `
          <span class="px-2 py-0.5 rounded-full font-bold bg-amber-100 text-amber-900 border border-amber-300 text-[10px]">
            BELUM LENGKAP / SELISIH NOMINAL
          </span>
        `}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div class="p-2.5 bg-rose-50/90 rounded-lg border border-rose-200">
          <div class="font-bold text-rose-900 flex items-center justify-between">
            <span>1. Sisi Yang Salah: ${nameSalah || '-'}</span>
            <span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-rose-200 text-rose-900 font-mono">KOREKSI MINUS (-)</span>
          </div>
          <div class="text-slate-600 mt-1">Salah terima pembayaran / surplus fisik: Rp ${formatThousand(nomSalah)}.</div>
          <div class="font-bold text-rose-700 mt-1 font-mono">Kompensasi BAP: -Rp ${formatThousand(nomSalah)} → Mengurangi yang salah jadi Balance!</div>
        </div>

        <div class="p-2.5 bg-emerald-50/90 rounded-lg border border-emerald-200">
          <div class="font-bold text-emerald-900 flex items-center justify-between">
            <span>2. Sisi Yang Seharusnya: ${nameBenar || '-'}</span>
            <span class="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900 font-mono">MENUTUP DEFISIT (+)</span>
          </div>
          <div class="text-slate-600 mt-1">Metode yang semestinya terima uang (defisit fisik): Rp ${formatThousand(nomBenar)}.</div>
          <div class="font-bold text-emerald-700 mt-1 font-mono">Kompensasi BAP: +Rp ${formatThousand(nomBenar)} → Menutup kekurangan jadi Balance!</div>
        </div>
      </div>

      ${isPossiblyInverted ? `
        <div class="p-2.5 bg-amber-50 rounded-lg border-2 border-amber-400 text-amber-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] shadow-2xs">
          <div class="flex items-start space-x-2">
            <i data-lucide="alert-triangle" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5"></i>
            <div>
              <span class="font-bold text-amber-900">Perhatian: Apakah Posisi Input Terbalik?</span>
              <p class="text-amber-800 text-[10.5px] mt-0.5 leading-tight">
                Di tabel rekonsiliasi, <b>${nameSalah}</b> mengalami defisit fisik (${formatRp(rawDiffSalah)}), sedangkan <b>${nameBenar}</b> surplus fisik (+${formatRp(rawDiffBenar)}). 
                Agar saldo langsung Balance (0), tukar posisi agar metode yang defisit menjadi Sisi Yang Seharusnya (+).
              </p>
            </div>
          </div>
          <button type="button" onclick="swapBapSalahTipe(${idx})" class="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shrink-0 inline-flex items-center space-x-1.5 shadow-2xs transition self-end sm:self-auto">
            <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>
            <span>Tukar Posisi Sekarang</span>
          </button>
        </div>
      ` : ''}

      ${isBalanced && !isPossiblyInverted ? `
        <div class="text-[11px] text-emerald-800 font-semibold bg-emerald-50 p-2 rounded-lg border border-emerald-200 flex items-center space-x-1.5">
          <i data-lucide="check-circle" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i>
          <span>Kedua metode pembayaran (${nameSalah} & ${nameBenar}) otomatis <b>Balance (Selisih Net = 0)</b> di tabel rekonsiliasi.</span>
        </div>
      ` : ''}
    </div>
  `;
}

function renderSalahNominalFeedbackText(bap) {
  const pmId = bap.paymentMethod;
  const pmName = getPaymentName(pmId);
  const terinput = parseNominal(bap.nominalTerinput);
  const seharusnya = parseNominal(bap.nominalSeharusnya);
  const swipeDiff = seharusnya - terinput;
  const adj = -swipeDiff;

  if (!pmId && terinput === 0 && seharusnya === 0) {
    return `
      <div class="flex items-center space-x-2 text-slate-500 text-xs">
        <i data-lucide="info" class="w-4 h-4 text-amber-600 shrink-0"></i>
        <span>Pilih metode pembayaran dan masukkan nominal POS vs nominal ter-swipe di EDC fisik untuk melihat perhitungan selisih dan penyesuaian otomatis.</span>
      </div>
    `;
  }

  const isOver = swipeDiff > 0;
  const isUnder = swipeDiff < 0;

  return `
    <div class="space-y-2 text-xs">
      <div class="flex items-center justify-between pb-1.5 border-b border-amber-200/80">
        <span class="font-bold text-slate-800 flex items-center space-x-1.5">
          <i data-lucide="calculator" class="w-4 h-4 text-amber-600"></i>
          <span>Perhitungan Selisih Transaksi EDC (${pmName || 'Pilih Metode'}):</span>
        </span>
        <span class="px-2 py-0.5 rounded-full font-bold text-[10px] ${isOver ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : isUnder ? 'bg-rose-100 text-rose-800 border border-rose-300' : 'bg-slate-100 text-slate-700 border border-slate-200'}">
          ${isOver ? 'OVERCHARGE EDC (SURPLUS FISIK)' : isUnder ? 'UNDERCHARGE EDC (DEFISIT FISIK)' : 'NOMINAL SESUAI'}
        </span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
        <div class="p-2 bg-slate-50 rounded-lg border border-slate-200">
          <span class="text-slate-500 block">Tercatat di POS:</span>
          <span class="font-bold font-mono text-slate-800 text-xs">Rp ${formatThousand(terinput)}</span>
        </div>
        <div class="p-2 bg-slate-50 rounded-lg border border-slate-200">
          <span class="text-slate-500 block">Nominal Settlement EDC (Fisik):</span>
          <span class="font-bold font-mono text-slate-900 text-xs">Rp ${formatThousand(seharusnya)}</span>
        </div>
        <div class="p-2 ${isOver ? 'bg-emerald-50 border-emerald-200' : isUnder ? 'bg-rose-50 border-rose-200' : 'bg-slate-50 border-slate-200'} rounded-lg border">
          <span class="text-slate-500 block">Selisih Transaksi EDC:</span>
          <span class="font-bold font-mono text-xs ${isOver ? 'text-emerald-700' : isUnder ? 'text-rose-600' : 'text-slate-700'}">
            ${isOver ? '+' : ''}Rp ${formatThousand(swipeDiff)}
          </span>
        </div>
      </div>

      <div class="p-2 bg-white rounded-lg border border-amber-300 text-[11px] space-y-1">
        <div class="font-bold text-amber-950 flex items-center space-x-1">
          <i data-lucide="sparkles" class="w-3.5 h-3.5 text-amber-600"></i>
          <span>Dampak Penyesuaian ke Tabel Rekonsiliasi:</span>
        </div>
        <p class="text-slate-700 leading-relaxed">
          Struk EDC fisik tercatat <b>Rp ${formatThousand(seharusnya)}</b> sedangkan POS tercatat <b>Rp ${formatThousand(terinput)}</b> 
          (selisih fisik awal: <b>${swipeDiff >= 0 ? '+' : ''}Rp ${formatThousand(swipeDiff)}</b>).
          BAP ini menambahkan penyesuaian <b class="font-mono ${adj >= 0 ? 'text-blue-700' : 'text-amber-800'}">${adj >= 0 ? '+' : ''}Rp ${formatThousand(adj)}</b> sehingga selisih net pada <b>${pmName || 'metode ini'}</b> menjadi <b class="text-emerald-700">Rp 0 (100% BALANCE) ✓</b>.
        </p>
      </div>
    </div>
  `;
}

function updateBapLiveFeedback(idx) {
  const container = document.getElementById(`bap-live-feedback-${idx}`);
  if (!container || !kasirState.bapList[idx]) return;
  const bap = kasirState.bapList[idx];
  if (bap.kategori === 'salah_tipe') {
    container.innerHTML = renderSalahTipeFeedbackText(bap, idx);
  } else if (bap.kategori === 'salah_nominal') {
    container.innerHTML = renderSalahNominalFeedbackText(bap);
  } else {
    container.innerHTML = '';
  }
  lucide.createIcons();
}

function renderBapTable() {
  const container = document.getElementById('bap-container');
  const emptyState = document.getElementById('bap-empty-state');
  const summary = document.getElementById('bap-summary');

  container.innerHTML = '';

  if (kasirState.bapList.length === 0) {
    emptyState.classList.remove('hidden');
    summary.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  summary.classList.remove('hidden');
  document.getElementById('bap-total-count').textContent = `${kasirState.bapList.length} Kasus`;

  kasirState.bapList.forEach((bap, idx) => {
    const item = document.createElement('div');
    item.className = 'p-4 bg-amber-50/60 rounded-xl border border-amber-200 space-y-3';

    item.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-amber-200/70 text-xs">
        <div class="flex items-center space-x-2">
          <span class="w-6 h-6 rounded-md bg-amber-200 text-amber-900 font-bold flex items-center justify-center text-[11px]">#${idx + 1}</span>
          <label class="font-bold text-amber-900">Jenis Kesalahan / Peristiwa:</label>
          <select onchange="changeBapType(${idx}, this.value)" class="px-2.5 py-1 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-amber-500 focus:outline-none">
            <option value="salah_tipe" ${bap.kategori === 'salah_tipe' ? 'selected' : ''}>1. Salah Tipe Payment (Cross-Payment)</option>
            <option value="salah_nominal" ${bap.kategori === 'salah_nominal' ? 'selected' : ''}>2. Selisih Nominal Transaksi EDC / POS (Under/Overcharge)</option>
            <option value="lain_lain" ${bap.kategori === 'lain_lain' ? 'selected' : ''}>3. Lain-Lain (Split Bill / Void / Diskon Terlewat)</option>
          </select>
        </div>
        <button type="button" onclick="removeBapRow(${idx})" class="text-rose-600 hover:text-rose-800 text-xs font-semibold flex items-center space-x-1 self-end sm:self-auto">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          <span>Hapus Kasus</span>
        </button>
      </div>

      <div id="bap-body-${idx}">
        ${renderBapBody(bap, idx)}
      </div>
    `;
    container.appendChild(item);
  });

  lucide.createIcons();
}

function renderBapBody(bap, idx) {
  if (bap.kategori === 'salah_tipe') {
    return `
      <div class="space-y-3.5 text-xs">
        <!-- Top Guidance & Swap Action Banner -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-amber-100/70 p-2.5 rounded-xl border border-amber-200 text-amber-900 text-xs">
          <div class="flex items-center space-x-2">
            <i data-lucide="scale" class="w-4 h-4 text-amber-700 shrink-0"></i>
            <span><b>Formula Rekonsiliasi BAP:</b> Sisi <b>Yang Salah</b> dikurangi (<b>-</b>), dan Sisi <b>Yang Seharusnya</b> ditambahkan (<b>+</b>) untuk menutup defisit fisik di rekonsiliasi.</span>
          </div>
          <button type="button" onclick="swapBapSalahTipe(${idx})" class="px-2.5 py-1 bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 rounded-lg font-bold text-xs inline-flex items-center space-x-1.5 shadow-2xs transition shrink-0 self-end sm:self-auto" title="Tukar posisi metode Yang Salah dan Yang Seharusnya">
            <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>
            <span>Tukar Posisi (Swap)</span>
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- SISI YANG SALAH -->
          <div class="p-3.5 bg-rose-50/80 rounded-xl border border-rose-200 space-y-3">
            <div class="flex items-center justify-between pb-2 border-b border-rose-200/80 text-rose-900">
              <div class="flex items-center space-x-2">
                <span class="w-5 h-5 rounded-full bg-rose-200 text-rose-800 flex items-center justify-center font-bold text-[11px]">✕</span>
                <span class="font-bold uppercase tracking-wider text-xs">Yang Salah (Salah Input / Salah Masuk)</span>
              </div>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-200 text-rose-900 font-mono">Dampak: -Rp (Kurang)</span>
            </div>

            <div class="space-y-2.5">
              <!-- 1) Payment Method apa -->
              <div>
                <label class="block text-[11px] font-bold text-rose-900 mb-1 flex items-center space-x-1.5">
                  <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px]">1)</span>
                  <span>Payment Method apa yang SALAH menerima pembayaran?</span>
                </label>
                <select onchange="updateBapField(${idx}, 'tipeSalah', this.value)" class="w-full px-2.5 py-2 bg-white border border-rose-300 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-rose-500 focus:outline-none">
                  <option value="">-- Pilih Payment Method yang Salah --</option>
                  ${PAYMENT_METHODS.map(m => `<option value="${m.id}" ${bap.tipeSalah === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
                </select>
              </div>

              <!-- 2) Nominal berapa -->
              <div>
                <label class="block text-[11px] font-bold text-rose-900 mb-1 flex items-center space-x-1.5">
                  <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono text-[10px]">2)</span>
                  <span>Nominal yang salah masuk:</span>
                </label>
                <div class="relative rounded-lg shadow-2xs">
                  <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-rose-500 font-mono font-medium select-none">Rp</span>
                  <input type="text" inputmode="numeric" value="${bap.nominalSalah ? formatThousand(bap.nominalSalah) : ''}" placeholder="0" 
                    oninput="handleBapNominalInput(${idx}, 'nominalSalah', this)"
                    class="w-full pl-8 pr-3 py-2 bg-white border border-rose-300 rounded-lg text-xs font-mono font-bold text-rose-950 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 focus:outline-none transition">
                </div>
              </div>
            </div>
          </div>

          <!-- SISI YANG SEHARUSNYA -->
          <div class="p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-200 space-y-3">
            <div class="flex items-center justify-between pb-2 border-b border-emerald-200/80 text-emerald-900">
              <div class="flex items-center space-x-2">
                <span class="w-5 h-5 rounded-full bg-emerald-200 text-emerald-800 flex items-center justify-center font-bold text-[11px]">✓</span>
                <span class="font-bold uppercase tracking-wider text-xs">Yang Seharusnya (Defisit / Fisik Kurang)</span>
              </div>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-200 text-emerald-900 font-mono">Dampak: +Rp (Tambah)</span>
            </div>

            <div class="space-y-2.5">
              <!-- 1) Payment Method apa -->
              <div>
                <label class="block text-[11px] font-bold text-emerald-900 mb-1 flex items-center space-x-1.5">
                  <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px]">1)</span>
                  <span>Payment Method apa yang SEHARUSNYA menerima pembayaran?</span>
                </label>
                <select onchange="updateBapField(${idx}, 'tipeBenar', this.value)" class="w-full px-2.5 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none">
                  <option value="">-- Pilih Payment Method Seharusnya --</option>
                  ${PAYMENT_METHODS.map(m => `<option value="${m.id}" ${bap.tipeBenar === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
                </select>
              </div>

              <!-- 2) Nominal berapa -->
              <div>
                <label class="block text-[11px] font-bold text-emerald-900 mb-1 flex items-center space-x-1.5">
                  <span class="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px]">2)</span>
                  <span>Nominal yang seharusnya masuk:</span>
                </label>
                <div class="relative rounded-lg shadow-2xs">
                  <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-emerald-600 font-mono font-medium select-none">Rp</span>
                  <input type="text" inputmode="numeric" value="${bap.nominalBenar ? formatThousand(bap.nominalBenar) : ''}" placeholder="0" 
                    oninput="handleBapNominalInput(${idx}, 'nominalBenar', this)"
                    class="w-full pl-8 pr-3 py-2 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold text-emerald-950 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition">
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Live Reconciliation Balancing Feedback -->
        <div id="bap-live-feedback-${idx}" class="p-3 bg-white rounded-xl border border-amber-300 shadow-2xs">
          ${renderSalahTipeFeedbackText(bap, idx)}
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">Kronologi / Penjelasan Kejadian:</label>
          <input type="text" value="${bap.keterangan || ''}" placeholder="Contoh: Customer membayar Tunai Rp 150.000 tapi kasir salah pilih EDC BCA di mesin POS" 
            oninput="updateBapField(${idx}, 'keterangan', this.value)"
            class="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none">
        </div>
      </div>
    `;
  } else if (bap.kategori === 'salah_nominal') {
    const terinput = parseFloat(bap.nominalTerinput) || 0;
    const seharusnya = parseFloat(bap.nominalSeharusnya) || 0;
    const diff = seharusnya - terinput;
    const badgeText = diff < 0 ? 'Undercharge (Kurang)' : diff > 0 ? 'Overcharge (Lebih)' : 'Sesuai';
    const badgeClass = diff < 0 
      ? 'bg-rose-100 text-rose-800' 
      : diff > 0 
      ? 'bg-emerald-100 text-emerald-800' 
      : 'bg-slate-200 text-slate-600';
    const boxClass = diff < 0 
      ? 'bg-rose-50 text-rose-700 border-rose-300' 
      : diff > 0 
      ? 'bg-emerald-50 text-emerald-700 border-emerald-300' 
      : 'bg-slate-100 text-slate-700 border-slate-200';

    return `
      <div class="space-y-3 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Metode Pembayaran (EDC / Lainnya)</label>
            <select onchange="updateBapField(${idx}, 'paymentMethod', this.value)" class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none">
              <option value="">Pilih Metode</option>
              ${PAYMENT_METHODS.map(m => `<option value="${m.id}" ${bap.paymentMethod === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block font-semibold text-rose-700 mb-1">Nominal Terinput di POS</label>
            <div class="relative rounded-lg shadow-2xs">
              <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-rose-500 font-mono font-medium select-none">Rp</span>
              <input type="text" inputmode="numeric" value="${bap.nominalTerinput ? formatThousand(bap.nominalTerinput) : ''}" placeholder="0" 
                oninput="handleBapNominalInput(${idx}, 'nominalTerinput', this)"
                class="w-full pl-8 pr-2.5 py-1.5 bg-white border border-rose-300 rounded-lg text-xs font-mono font-bold text-rose-900 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 focus:outline-none transition">
            </div>
          </div>
          <div>
            <label class="block font-semibold text-emerald-700 mb-1">Nominal Settlement EDC (Fisik)</label>
            <div class="relative rounded-lg shadow-2xs">
              <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-emerald-600 font-mono font-medium select-none">Rp</span>
              <input type="text" inputmode="numeric" value="${bap.nominalSeharusnya ? formatThousand(bap.nominalSeharusnya) : ''}" placeholder="0" 
                oninput="handleBapNominalInput(${idx}, 'nominalSeharusnya', this)"
                class="w-full pl-8 pr-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold text-emerald-900 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none transition">
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-600 mb-1 flex items-center justify-between">
              <span>Selisih Transaksi EDC (+/-)</span>
              <span id="bap-diff-badge-${idx}" class="text-[10px] px-1.5 py-0.5 rounded font-sans font-bold ${badgeClass}">
                ${badgeText}
              </span>
            </label>
            <div id="bap-diff-box-${idx}" class="px-2.5 py-1.5 rounded-lg font-mono font-bold text-xs border shadow-2xs flex items-center justify-between transition-colors ${boxClass}">
              <span id="bap-diff-text-${idx}">${formatRp(diff)}</span>
            </div>
          </div>
        </div>

        <!-- Live Reconciliation Balancing Feedback -->
        <div id="bap-live-feedback-${idx}" class="p-3 bg-white rounded-xl border border-amber-300 shadow-2xs">
          ${renderSalahNominalFeedbackText(bap)}
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">Keterangan / Alasan Selisih Transaksi EDC:</label>
          <input type="text" value="${bap.keterangan || ''}" placeholder="Contoh: Customer beli Rp 400.000, kasir salah input nominal di EDC Rp 450.000" 
            oninput="updateBapField(${idx}, 'keterangan', this.value)"
            class="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs">
        </div>
      </div>
    `;
  } else {
    const multiPayments = bap.multiPayments || [{ method: '', nominal: '' }];

    return `
      <div class="space-y-3 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nomor Bill / Receipt</label>
            <input type="text" value="${bap.noBill || ''}" placeholder="Contoh: #SMG-002341" 
              oninput="updateBapField(${idx}, 'noBill', this.value)"
              class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono">
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Nomor Meja (Table No.)</label>
            <input type="text" value="${bap.noTable || ''}" placeholder="Contoh: Meja 12 / Takeaway" 
              oninput="updateBapField(${idx}, 'noTable', this.value)"
              class="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs">
          </div>
        </div>

        <div class="p-3 bg-white rounded-lg border border-slate-200 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-bold text-slate-700 text-xs">Rincian Pembayaran Terkait (Bisa Split Payment):</span>
            <button type="button" onclick="addBapMultiPayment(${idx})" class="text-[11px] text-emerald-700 font-bold hover:underline flex items-center space-x-1">
              <i data-lucide="plus" class="w-3 h-3"></i>
              <span>+ Tambah Payment Method</span>
            </button>
          </div>

          <div class="space-y-2" id="bap-multi-list-${idx}">
            ${multiPayments.map((mp, mpIdx) => `
              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-50/80 p-2 rounded-lg border border-slate-200">
                <select onchange="updateBapMultiPayment(${idx}, ${mpIdx}, 'method', this.value)" class="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold">
                  <option value="">Pilih Payment Method ${mpIdx + 1}</option>
                  ${PAYMENT_METHODS.map(m => `<option value="${m.id}" ${mp.method === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
                </select>
                <div class="relative w-full sm:w-40 rounded-lg shadow-2xs">
                  <span class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs text-slate-400 font-mono font-medium select-none">Rp</span>
                  <input type="text" inputmode="numeric" value="${mp.nominal ? formatThousand(mp.nominal) : ''}" placeholder="0" 
                    oninput="handleBapMultiPaymentNominal(${idx}, ${mpIdx}, this)"
                    class="w-full pl-8 pr-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 text-right focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition">
                </div>
                <select onchange="updateBapMultiPayment(${idx}, ${mpIdx}, 'tipeAdj', this.value)" class="w-full sm:w-52 px-2 py-1.5 bg-white border border-amber-300 rounded-lg text-[11px] font-semibold text-slate-700" title="Pilih dampak rekonsiliasi ke tabel">
                  <option value="none" ${(!mp.tipeAdj || mp.tipeAdj === 'none') ? 'selected' : ''}>Hanya Catatan (Tanpa Efek Math)</option>
                  <option value="defisit" ${mp.tipeAdj === 'defisit' ? 'selected' : ''}>+ Tutup Defisit Fisik (Void/Belum Bayar)</option>
                  <option value="surplus" ${mp.tipeAdj === 'surplus' ? 'selected' : ''}>- Koreksi Surplus Fisik (Kelebihan Masuk)</option>
                </select>
                ${multiPayments.length > 1 ? `
                  <button type="button" onclick="removeBapMultiPayment(${idx}, ${mpIdx})" class="text-rose-500 hover:text-rose-700 p-1 shrink-0 self-end sm:self-auto" title="Hapus baris ini">
                    <i data-lucide="x" class="w-4 h-4"></i>
                  </button>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>

        <div>
          <label class="block font-semibold text-slate-700 mb-1">Penjelasan Kasus Lain-lain / Notes:</label>
          <textarea rows="2" placeholder="Tuliskan kronologi lengkap, penyebab, dan langkah penyelesaian..." 
            oninput="updateBapField(${idx}, 'keterangan', this.value)"
            class="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none">${bap.keterangan || ''}</textarea>
        </div>
      </div>
    `;
  }
}

function addBapRow() {
  kasirState.bapList.push({
    kategori: 'salah_tipe',
    tipeSalah: '',
    nominalSalah: '',
    tipeBenar: '',
    nominalBenar: '',
    paymentMethod: '',
    nominalTerinput: '',
    nominalSeharusnya: '',
    noBill: '',
    noTable: '',
    multiPayments: [{ method: '', nominal: '' }],
    keterangan: ''
  });
  renderBapTable();
  recalculateTotals();
  updateAllPaymentDiffDisplays();
  saveKasirDraft(false);
}

function removeBapRow(idx) {
  kasirState.bapList.splice(idx, 1);
  renderBapTable();
  recalculateTotals();
  updateAllPaymentDiffDisplays();
  saveKasirDraft(false);
}

function changeBapType(idx, newType) {
  if (kasirState.bapList[idx]) {
    kasirState.bapList[idx].kategori = newType;
    renderBapTable();
    recalculateTotals();
    updateAllPaymentDiffDisplays();
    saveKasirDraft(false);
  }
}

function updateBapField(idx, field, val) {
  if (kasirState.bapList[idx]) {
    kasirState.bapList[idx][field] = val;

    // Real-time auto-calculation of Selisih for category salah_nominal
    if (field === 'nominalTerinput' || field === 'nominalSeharusnya') {
      const terinput = parseNominal(kasirState.bapList[idx].nominalTerinput);
      const seharusnya = parseNominal(kasirState.bapList[idx].nominalSeharusnya);
      const diff = seharusnya - terinput;

      const diffText = document.getElementById(`bap-diff-text-${idx}`);
      const diffBadge = document.getElementById(`bap-diff-badge-${idx}`);
      const diffBox = document.getElementById(`bap-diff-box-${idx}`);

      if (diffText) diffText.textContent = formatRp(diff);
      if (diffBadge) {
        if (diff < 0) {
          diffBadge.className = 'text-[10px] px-1.5 py-0.5 rounded font-sans font-bold bg-rose-100 text-rose-800';
          diffBadge.textContent = 'Undercharge (Kurang)';
        } else if (diff > 0) {
          diffBadge.className = 'text-[10px] px-1.5 py-0.5 rounded font-sans font-bold bg-emerald-100 text-emerald-800';
          diffBadge.textContent = 'Overcharge (Lebih)';
        } else {
          diffBadge.className = 'text-[10px] px-1.5 py-0.5 rounded font-sans font-medium bg-slate-200 text-slate-600';
          diffBadge.textContent = 'Sesuai';
        }
      }
      if (diffBox) {
        if (diff < 0) {
          diffBox.className = 'px-2.5 py-1.5 rounded-lg font-mono font-bold text-xs border shadow-2xs flex items-center justify-between transition-colors bg-rose-50 text-rose-700 border-rose-300';
        } else if (diff > 0) {
          diffBox.className = 'px-2.5 py-1.5 rounded-lg font-mono font-bold text-xs border shadow-2xs flex items-center justify-between transition-colors bg-emerald-50 text-emerald-700 border-emerald-300';
        } else {
          diffBox.className = 'px-2.5 py-1.5 rounded-lg font-mono font-bold text-xs border shadow-2xs flex items-center justify-between transition-colors bg-slate-100 text-slate-700 border-slate-200';
        }
      }
    }

    updateBapLiveFeedback(idx);
    recalculateTotals();
    updateAllPaymentDiffDisplays();
    saveKasirDraft(false);
  }
}

function handleBapNominalInput(idx, field, input) {
  const num = formatNominalInput(input);
  updateBapField(idx, field, num);
}

function handleBapMultiPaymentNominal(idx, mpIdx, input) {
  const num = formatNominalInput(input);
  updateBapMultiPayment(idx, mpIdx, 'nominal', num);
}

function addBapMultiPayment(idx) {
  if (!kasirState.bapList[idx].multiPayments) kasirState.bapList[idx].multiPayments = [];
  kasirState.bapList[idx].multiPayments.push({ method: '', nominal: '' });
  renderBapTable();
  saveKasirDraft(false);
}

function removeBapMultiPayment(idx, mpIdx) {
  kasirState.bapList[idx].multiPayments.splice(mpIdx, 1);
  renderBapTable();
  recalculateTotals();
  updateAllPaymentDiffDisplays();
  saveKasirDraft(false);
}

function updateBapMultiPayment(idx, mpIdx, field, val) {
  if (kasirState.bapList[idx] && kasirState.bapList[idx].multiPayments[mpIdx]) {
    kasirState.bapList[idx].multiPayments[mpIdx][field] = val;
    recalculateTotals();
    updateAllPaymentDiffDisplays();
    saveKasirDraft(false);
  }
}

// ==========================================
// VALIDATION & SUBMIT
// ==========================================
function validateKasirForm() {
  const errors = [];
  const namaKasir = document.getElementById('kasir-nama').value.trim();
  const namaSpv = document.getElementById('kasir-spv').value.trim();
  const spvPin = document.getElementById('spv-pin').value.trim();

  // Validate closing date restrictions
  const selectedDate = document.getElementById('kasir-tanggal')?.value;
  const yesterday = getYesterdayString();
  if (selectedDate && selectedDate < yesterday && !kasirState.isRevision) {
    errors.push('Pembuatan laporan sebelum hari kemarin tidak diizinkan. Silakan aktifkan Mode Revisi jika ingin membuat revisi laporan tanggal lampau.');
  }

  if (!namaKasir) errors.push('Nama Kasir (Shift 1) wajib diisi.');
  if (!namaSpv) errors.push('Nama Supervisor Outlet wajib diisi.');
  
  if (currentUserRole === 'kasir') {
    if (!spvPin || spvPin.length < 4) {
      errors.push('Role Kasir: Memerlukan Otorisasi Supervisor. Harap panggil SPV Outlet untuk memverifikasi fisik & memasukkan PIN Otorisasi sebelum menyerahkan laporan.');
    }
  } else {
    if (!spvPin || spvPin.length < 4) {
      errors.push('PIN Otorisasi Supervisor (minimal 4 digit) wajib diisi.');
    }
  }

  PAYMENT_METHODS.forEach(pm => {
    const data = kasirState.payments[pm.id] || {};
    const diff = Number(data.diff) || 0;
    const note = (data.notes || '').trim();

    if (diff !== 0 && !note) {
      errors.push(`Keterangan selisih untuk ${pm.name} wajib diisi karena ada selisih (${formatRp(diff)}).`);
    }

    if (pm.isEdc) {
      const posVal = Number(data.pos) || 0;
      const actVal = Number(data.actual) || 0;
      const hasValue = posVal > 0 || actVal > 0;
      const hasPhoto = !!kasirState.photos[pm.id];

      if (hasValue && !hasPhoto) {
        errors.push(`Foto settlement wajib diupload untuk ${pm.name} karena ada transaksi EDC.`);
      }
    }
  });

  return errors;
}

function submitKasirReport() {
  // If date is before yesterday and not in revision mode, pop warning modal
  const selectedDate = document.getElementById('kasir-tanggal')?.value;
  const yesterday = getYesterdayString();
  if (selectedDate && selectedDate < yesterday && !kasirState.isRevision) {
    pendingRevisionDate = selectedDate;
    showDateWarningModal(selectedDate);
    return;
  }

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

  // Check reconciliation balance status
  const balanceStatus = getReconciliationBalanceStatus();
  if (!balanceStatus.isBalanced) {
    showImbalanceWarningModal(balanceStatus);
    return;
  }

  executeFinalSubmit(true, []);
}

function showImbalanceWarningModal(balanceStatus) {
  const modal = document.getElementById('modal-imbalance-confirm');
  const listEl = document.getElementById('imbalance-modal-list');
  if (!modal || !listEl) {
    const proceed = confirm("Closing belum balance. Apakah tetap ingin di-submit?");
    if (proceed) {
      executeFinalSubmit(false, balanceStatus.imbalancedMethods);
    }
    return;
  }

  listEl.innerHTML = balanceStatus.imbalancedMethods.map(item => `
    <div class="flex items-center justify-between py-1.5 px-2.5 bg-white rounded-lg border border-rose-200 text-xs">
      <div>
        <span class="font-bold text-slate-800">${item.name}</span>
        <span class="text-[10px] text-slate-500 ml-1">(POS: ${formatRp(item.pos)} vs Fisik: ${formatRp(item.actual)})</span>
      </div>
      <span class="font-mono font-bold ${item.netDiff < 0 ? 'text-rose-600' : 'text-amber-800'}">
        ${item.netDiff < 0 ? 'Kurang' : 'Lebih'} ${formatRp(Math.abs(item.netDiff))}
      </span>
    </div>
  `).join('');

  modal.classList.remove('hidden');
  lucide.createIcons();
}

function closeImbalanceModal() {
  const modal = document.getElementById('modal-imbalance-confirm');
  if (modal) modal.classList.add('hidden');
}

function confirmSubmitImbalancedReport() {
  closeImbalanceModal();
  const balanceStatus = getReconciliationBalanceStatus();
  executeFinalSubmit(false, balanceStatus.imbalancedMethods);
}

async function executeFinalSubmit(isBalanced, imbalancedMethods) {
  const formattedPhotos = {};
  Object.keys(kasirState.photos).forEach(pmId => {
    if (kasirState.photos[pmId]) {
      formattedPhotos[pmId] = {
        base64: kasirState.photos[pmId].base64 || kasirState.photos[pmId],
        filename: kasirState.photos[pmId].filename || generateSettlementFilename(pmId)
      };
    }
  });

  const record = {
    id: kasirState.id,
    type: 'kasir_closing',
    outlet: kasirState.outlet,
    inisialOutlet: kasirState.inisialOutlet,
    outletFullLabel: kasirState.outletFullLabel,
    tanggal: document.getElementById('kasir-tanggal').value,
    isRevision: kasirState.isRevision || false,
    revisionOriginalId: kasirState.revisionOriginalId || null,
    revisionCount: kasirState.revisionCount || 0,
    namaKasir: document.getElementById('kasir-nama').value,
    namaKasirShift2: document.getElementById('kasir-nama-shift2')?.value || '',
    namaSpv: document.getElementById('kasir-spv').value,
    kasirNotes: document.getElementById('kasir-notes').value,
    spvNotes: document.getElementById('spv-notes').value,
    payments: JSON.parse(JSON.stringify(kasirState.payments)),
    photos: formattedPhotos,
    vouchers: JSON.parse(JSON.stringify(kasirState.vouchers || [])),
    totalLembarVoucher: calculateGrandTotalVoucher(),
    bapList: JSON.parse(JSON.stringify(kasirState.bapList)),
    totalPos: parseRp(document.getElementById('total-pos-val').textContent),
    totalActual: parseRp(document.getElementById('total-actual-val').textContent),
    totalDiff: parseRp(document.getElementById('total-diff-val').textContent),
    scannedPosReceipt: kasirState.scannedPosReceipt,
    isBalanced: isBalanced,
    imbalancedDetails: imbalancedMethods,
    submittedByRole: currentUserRole,
    submittedByEmail: currentUserProfile?.email || 'unknown',
    timestamp: new Date().toISOString()
  };

  showToast('Menyinkronkan laporan ke Supabase Cloud...', 'info');

  let cloudSynced = false;
  if (typeof window.syncClosingReportToSupabase === 'function') {
    try {
      const syncRes = await window.syncClosingReportToSupabase(record);
      cloudSynced = syncRes && syncRes.success;
    } catch (e) {
      console.warn("Supabase sync attempt error:", e);
    }
  }

  record.cloudSynced = cloudSynced;

  const existing = JSON.parse(localStorage.getItem('submitted_kasir_reports') || '[]');
  existing.unshift(record);
  localStorage.setItem('submitted_kasir_reports', JSON.stringify(existing));
  localStorage.removeItem('draft_kasir_report');

  showToast(cloudSynced ? 'Laporan Berhasil Disimpan ke Supabase Cloud!' : 'Laporan Disimpan di Perangkat Lokal.', 'success');
  
  setTimeout(() => {
    const statusNote = isBalanced ? '✓ Status: 100% BALANCE (TEREKONSILIASI PENUH)' : '⚠️ Status: DISUBMIT DENGAN SELISIH (TIDAK BALANCE)';
    const revNote = record.isRevision ? `\n📝 Tipe: REVISI LAPORAN (${record.revisionOriginalId ? 'Revisi dari ' + record.revisionOriginalId : 'Laporan Susulan'})` : '';
    const cloudNote = cloudSynced ? '\n☁️ Sinkronisasi Cloud: BERHASIL (Supabase Database & Storage)' : '\n💾 Sinkronisasi Cloud: Tersimpan Lokal';
    alert(`[SUKSES] Laporan Closing Kasir ${record.id} (${record.outletFullLabel}) telah diserahkan & terkunci.${revNote}\n\n${statusNote}${cloudNote}\n\nSemua foto settlement EDC telah tersimpan dengan penamaan otomatis format: [nama EDC]_[ddmmyy]_[inisial outlet].`);
    window.location.reload();
  }, 600);
}

function saveKasirDraft(manual = false) {
  kasirState.tanggal = document.getElementById('kasir-tanggal').value;
  kasirState.namaKasir = document.getElementById('kasir-nama').value;
  kasirState.namaKasirShift2 = document.getElementById('kasir-nama-shift2')?.value || '';
  kasirState.namaSpv = document.getElementById('kasir-spv').value;
  kasirState.kasirNotes = document.getElementById('kasir-notes').value;
  kasirState.spvNotes = document.getElementById('spv-notes').value;

  localStorage.setItem('draft_kasir_report', JSON.stringify(kasirState));
  
  const ind = document.getElementById('draft-text');
  if (ind) ind.textContent = 'Draft Tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (manual) {
    showToast('Draft laporan closing kasir berhasil disimpan di perangkat.', 'success');
  }
}

function loadSavedDraft() {
  const draft = localStorage.getItem('draft_kasir_report');
  if (draft) {
    try {
      const parsed = JSON.parse(draft);
      kasirState = { ...kasirState, ...parsed };
      
      const select = document.getElementById('kasir-outlet-select');
      if (select && kasirState.outletFullLabel) {
        select.value = kasirState.outletFullLabel;
        onOutletSelectChange(select.value);
      }

      // Enforce policy: default is today or max H-1 unless isRevision
      const yesterday = getYesterdayString();
      const today = getTodayString();
      if (kasirState.tanggal && kasirState.tanggal < yesterday && !kasirState.isRevision) {
        kasirState.tanggal = today;
      }

      if (kasirState.isRevision) {
        enableRevisionMode(kasirState.tanggal, false);
      } else {
        cancelRevisionMode(false);
      }

      document.getElementById('kasir-tanggal').value = kasirState.tanggal || today;
      document.getElementById('kasir-nama').value = kasirState.namaKasir || '';
      if (document.getElementById('kasir-nama-shift2')) {
        document.getElementById('kasir-nama-shift2').value = kasirState.namaKasirShift2 || '';
      }
      document.getElementById('kasir-spv').value = kasirState.namaSpv || '';
      document.getElementById('kasir-notes').value = kasirState.kasirNotes || '';
      document.getElementById('spv-notes').value = kasirState.spvNotes || '';
      renderPaymentTable();
      renderVoucherTable();
      renderBapTable();
      updateSampleFilenamePreview();
    } catch (e) {
      console.error(e);
    }
  }
}

// Visual Guide & Utilities
function showVisualGuide(type) {
  document.getElementById('guide-modal-title').textContent = 'Standar Foto Settlement EDC';
  document.getElementById('guide-modal-body').innerHTML = `
    <p class="text-slate-600">Struk settlement adalah bukti fisik mutlak pencairan EDC hari ini.</p>
    <div class="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 font-mono">
      <b>Format Penamaan File Otomatis:</b><br>
      [nama EDC]_[ddmmyy]_[inisial outlet]<br>
      <i>Contoh: CIMB_240926_${kasirState.inisialOutlet}.jpg</i>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
      <div class="guide-card-good space-y-1.5">
        <div class="flex items-center space-x-1.5 text-emerald-800 font-bold text-xs">
          <i data-lucide="check-circle" class="w-4 h-4 text-emerald-600"></i>
          <span>Contoh Foto BENAR (Diterima HO)</span>
        </div>
        <ul class="text-slate-700 text-[11px] list-disc list-inside space-y-0.5">
          <li>Struk settlement difoto tegak lurus dengan cahaya jelas.</li>
          <li>Nama Merchant & Terminal ID terlihat.</li>
          <li>Batch Number & Tanggal Closing sesuai hari ini.</li>
          <li>Total Settlement Amount terbaca tajam.</li>
        </ul>
      </div>

      <div class="guide-card-bad space-y-1.5">
        <div class="flex items-center space-x-1.5 text-rose-800 font-bold text-xs">
          <i data-lucide="x-circle" class="w-4 h-4 text-rose-600"></i>
          <span>Contoh Foto SALAH (Ditolak HO)</span>
        </div>
        <ul class="text-slate-700 text-[11px] list-disc list-inside space-y-0.5">
          <li>Foto blur akibat tangan goyang.</li>
          <li>Struk terpotong (hanya foto nominal tanpa tanggal).</li>
          <li>Salah struk (mengambil struk transaksi pelanggan).</li>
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
    <div class="text-center text-slate-500 font-mono text-[11px] mt-1">
      Nama Berkas: <b class="text-emerald-700">${title}</b>
    </div>
  `;
  document.getElementById('modal-visual-guide').classList.remove('hidden');
  lucide.createIcons();
}

function compressImage(file, autoFilenameLabel, callback) {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = (event) => {
    const img = new Image();
    img.src = event.target.result;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const MAX_WIDTH = 1200;
      const MAX_HEIGHT = 1200;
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

      // Watermark with auto-renamed standard
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(10, height - 36, 420, 26);
      ctx.fillStyle = '#10b981';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`FILE: ${autoFilenameLabel}`, 20, height - 19);

      callback(canvas.toDataURL('image/jpeg', 0.8));
    };
  };
}

function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');

  toastMsg.textContent = msg;
  toastIcon.innerHTML = type === 'success' 
    ? '<i data-lucide="check-circle" class="w-4 h-4 text-emerald-400"></i>' 
    : '<i data-lucide="alert-octagon" class="w-4 h-4 text-rose-400"></i>';

  lucide.createIcons();

  toast.classList.remove('translate-y-20', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  setTimeout(() => {
    toast.classList.add('translate-y-20', 'opacity-0');
    toast.classList.remove('translate-y-0', 'opacity-100');
  }, 3200);
}
