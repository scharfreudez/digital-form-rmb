// Supabase Client & Cloud Sync Integration (supabase-client.js)
// Project: rmb-ops-portal (Organization: Rmb)
// Region: Singapore (ap-southeast-1)

const SUPABASE_CONFIG = {
  url: "https://qzoasnsjqebjxiuqnqfz.supabase.co",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF6b2FzbnNqcWVianhpdXFucWZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3NTQ2MjMsImV4cCI6MjExMTMzMDYyM30.YDLhIU1NSFTRg-F5colqjnULhlykywpPYf0auNm0NSY"
};

let _supabaseClient = null;

function getSupabaseClient() {
  if (_supabaseClient) return _supabaseClient;
  if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    _supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
    return _supabaseClient;
  }
  return null;
}

// Convert base64 data URL to Blob for cloud storage upload
function base64ToBlob(base64Data) {
  try {
    const parts = base64Data.split(';base64,');
    const contentType = parts[0].split(':')[1] || 'image/jpeg';
    const raw = window.atob(parts[1]);
    const rawLength = raw.length;
    const uInt8Array = new Uint8Array(rawLength);
    for (let i = 0; i < rawLength; ++i) {
      uInt8Array[i] = raw.charCodeAt(i);
    }
    return new Blob([uInt8Array], { type: contentType });
  } catch (err) {
    console.error("Error converting base64 to blob:", err);
    return null;
  }
}

// 1. UPLOAD FOTO SETTLEMENT EDC KE STORAGE BUCKET 'settlement-receipts'
async function uploadSettlementPhotoToSupabase(base64Data, filename) {
  const sb = getSupabaseClient();
  if (!sb || !base64Data || !base64Data.startsWith('data:image')) return base64Data;

  try {
    const blob = base64ToBlob(base64Data);
    if (!blob) return base64Data;

    const cleanFilename = (filename || `SETTLEMENT_${Date.now()}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `receipts/${cleanFilename}`;

    const { data, error } = await sb.storage
      .from('settlement-receipts')
      .upload(filePath, blob, {
        upsert: true,
        contentType: blob.type
      });

    if (error) {
      console.warn("Supabase storage upload warning (fallback to local base64):", error.message);
      return base64Data;
    }

    const { data: pubData } = sb.storage
      .from('settlement-receipts')
      .getPublicUrl(filePath);

    return pubData?.publicUrl || base64Data;
  } catch (e) {
    console.error("Exception uploading settlement photo to Supabase:", e);
    return base64Data;
  }
}

// 2. UPLOAD FOTO AUDIT KE STORAGE BUCKET 'audit-photos'
async function uploadAuditPhotoToSupabase(base64Data, filename) {
  const sb = getSupabaseClient();
  if (!sb || !base64Data || !base64Data.startsWith('data:image')) return base64Data;

  try {
    const blob = base64ToBlob(base64Data);
    if (!blob) return base64Data;

    const cleanFilename = (filename || `AUDIT_${Date.now()}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `steps/${cleanFilename}`;

    const { data, error } = await sb.storage
      .from('audit-photos')
      .upload(filePath, blob, {
        upsert: true,
        contentType: blob.type
      });

    if (error) {
      console.warn("Supabase audit storage upload warning:", error.message);
      return base64Data;
    }

    const { data: pubData } = sb.storage
      .from('audit-photos')
      .getPublicUrl(filePath);

    return pubData?.publicUrl || base64Data;
  } catch (e) {
    console.error("Exception uploading audit photo to Supabase:", e);
    return base64Data;
  }
}

// 3. SIMPAN LAPORAN CLOSING KASIR & BAP KE SUPABASE
async function syncClosingReportToSupabase(record) {
  const sb = getSupabaseClient();
  if (!sb) {
    console.warn("Supabase client not available. Report stored only locally.");
    return { success: false, reason: "no_client" };
  }

  try {
    // A. Upload Settlement Photos to Supabase Storage & Replace Base64 with Cloud URLs
    const uploadedPhotos = {};
    if (record.photos && typeof record.photos === 'object') {
      for (const [pmId, pInfo] of Object.entries(record.photos)) {
        if (pInfo && pInfo.base64) {
          const cloudUrl = await uploadSettlementPhotoToSupabase(pInfo.base64, pInfo.filename || `${pmId}.jpg`);
          uploadedPhotos[pmId] = {
            ...pInfo,
            url: cloudUrl,
            base64: cloudUrl.startsWith('http') ? undefined : pInfo.base64 // Remove heavy base64 if cloud URL obtained
          };
        }
      }
    }

    // B. Insert / Upsert into closing_reports
    const { data: reportInsert, error: reportErr } = await sb
      .from('closing_reports')
      .upsert({
        id: record.id,
        outlet_code: record.inisialOutlet || record.outlet,
        outlet_name: record.outletFullLabel || record.outlet,
        closing_date: record.tanggal,
        is_revision: Boolean(record.isRevision),
        revision_count: Number(record.revisionCount) || 0,
        original_report_id: record.revisionOriginalId || null,
        cashier_shift_1: record.namaKasir,
        cashier_shift_2: record.namaKasirShift2 || null,
        spv_name: record.namaSpv,
        spv_pin_verified: true,
        total_pos: Number(record.totalPos) || 0,
        total_actual: Number(record.totalActual) || 0,
        total_raw_diff: Number(record.totalDiff) || 0,
        total_bap_adjustment: 0,
        total_net_diff: Number(record.totalDiff) || 0,
        is_balanced: Boolean(record.isBalanced),
        payments_data: {
          payments: record.payments || {},
          photos: uploadedPhotos
        },
        vouchers_data: record.vouchers || [],
        kasir_notes: record.kasirNotes || '',
        spv_notes: record.spvNotes || '',
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

    if (reportErr) throw reportErr;

    // C. Insert BAP records if any
    if (record.bapList && Array.isArray(record.bapList) && record.bapList.length > 0) {
      const bapInserts = record.bapList.map(b => ({
        report_id: record.id,
        kategori: b.kategori || 'lain_lain',
        pm_salah: b.tipeSalah || b.paymentMethod || null,
        pm_benar: b.tipeBenar || null,
        nominal_salah: Number(b.nominalSalah) || Number(b.nominalTerinput) || 0,
        nominal_benar: Number(b.nominalBenar) || Number(b.nominalSeharusnya) || 0,
        alasan: b.alasan || b.keterangan || b.noBill || ''
      }));

      const { error: bapErr } = await sb.from('bap_records').insert(bapInserts);
      if (bapErr) console.warn("Supabase BAP insert warning:", bapErr.message);
    }

    console.log("Successfully synced closing report to Supabase:", record.id);
    return { success: true };
  } catch (err) {
    console.error("Failed to sync closing report to Supabase:", err);
    return { success: false, error: err.message };
  }
}

// 4. SIMPAN LAPORAN AUDIT KE SUPABASE
async function syncAuditReportToSupabase(auditRecord) {
  const sb = getSupabaseClient();
  if (!sb) return { success: false, reason: "no_client" };

  try {
    const uploadedPhotos = {};
    if (auditRecord.steps && typeof auditRecord.steps === 'object') {
      for (const [stepKey, sData] of Object.entries(auditRecord.steps)) {
        if (sData && sData.photo && sData.photo.startsWith('data:image')) {
          const fn = `${auditRecord.id}_${stepKey}.jpg`;
          const url = await uploadAuditPhotoToSupabase(sData.photo, fn);
          uploadedPhotos[stepKey] = url;
        }
      }
    }

    const { error } = await sb
      .from('audit_reports')
      .upsert({
        id: auditRecord.id,
        outlet_code: auditRecord.outletCode || 'DPMS',
        outlet_name: auditRecord.outletFullLabel || auditRecord.outlet,
        audit_date: auditRecord.tanggal,
        auditor_name: auditRecord.auditor,
        witness_name: auditRecord.saksi,
        material_name: auditRecord.bahanNama,
        unit: auditRecord.satuan || 'gram',
        menus_data: auditRecord.menus || [],
        weight_frozen: auditRecord.steps?.frozen?.berat || null,
        weight_thawing: auditRecord.steps?.thawing?.berat || null,
        thawing_loss_pct: auditRecord.steps?.thawing?.susutPct || null,
        weight_pre_cook: auditRecord.summary?.preCookWeight || null,
        weight_cooked: auditRecord.steps?.cook?.berat || null,
        cooking_yield_pct: auditRecord.summary?.finalYieldPct || null,
        utensil_name: auditRecord.steps?.utensil?.nama || null,
        utensil_capacity: auditRecord.steps?.utensil?.volume || null,
        portion_sop: auditRecord.steps?.serving?.sop || null,
        portion_actual: auditRecord.steps?.serving?.aktual || null,
        portion_deviation_pct: auditRecord.steps?.serving?.deviasiPct || null,
        steps_photos: uploadedPhotos,
        ho_notes: auditRecord.hoNotes || ''
      }, { onConflict: 'id' });

    if (error) throw error;
    return { success: true };
  } catch (err) {
    console.error("Failed to sync audit report to Supabase:", err);
    return { success: false, error: err.message };
  }
}

// 5. FETCH REPORTS DARI SUPABASE (UNTUK HO PORTAL)
async function fetchClosingReportsFromSupabase() {
  const sb = getSupabaseClient();
  if (!sb) return null;

  try {
    const { data, error } = await sb
      .from('closing_reports')
      .select('*, bap_records(*)')
      .order('closing_date', { ascending: false });

    if (error) throw error;
    return data;
  } catch (err) {
    console.error("Error fetching closing reports from Supabase:", err);
    return null;
  }
}

async function fetchAuditReportsFromSupabase() {
  const sb = getSupabaseClient();
  if (!sb) return null;

  try {
    const { data, error } = await sb
      .from('audit_reports')
      .select('*')
      .order('audit_date', { ascending: false });

    if (error) throw error;
    return data;
  } catch (err) {
    console.error("Error fetching audit reports from Supabase:", err);
    return null;
  }
}

// 6. REALTIME SUBSCRIPTION FOR HO PORTAL
function subscribeToRealtimeReports(onKasirChange, onAuditChange) {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const channel = sb.channel('portal_realtime_changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'closing_reports' }, payload => {
      console.log('Realtime Closing Report change received:', payload);
      if (typeof onKasirChange === 'function') onKasirChange(payload);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'audit_reports' }, payload => {
      console.log('Realtime Audit Report change received:', payload);
      if (typeof onAuditChange === 'function') onAuditChange(payload);
    })
    .subscribe();

  return channel;
}

// =========================================================================
// 7. ROLE-BASED ACCESS CONTROL (RBAC) & OUTLET AUTHORIZATION
// Roles: 
//   - 'kasir': input data
//   - 'spv': input data, edit, approve
//   - 'am': input data, edit, approve, berikan otorisasi user ke outlet tertentu
// =========================================================================

async function fetchUserRoleAndOutlets(email) {
  const sb = getSupabaseClient();
  if (!sb || !email) return null;

  try {
    const cleanEmail = email.toLowerCase().trim();
    const { data: profile, error: pErr } = await sb
      .from('user_profiles')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (pErr) console.warn("Fetch profile warning:", pErr.message);

    const { data: accesses, error: aErr } = await sb
      .from('user_outlet_access')
      .select('*')
      .eq('user_email', cleanEmail);

    if (aErr) console.warn("Fetch accesses warning:", aErr.message);

    return {
      profile: profile || null,
      accesses: accesses || []
    };
  } catch (err) {
    console.error("Error fetching user role & outlets:", err);
    return null;
  }
}

async function fetchAllUsersAndOutletAuthorizations() {
  const sb = getSupabaseClient();
  if (!sb) return { users: [], accesses: [] };

  try {
    const { data: users, error: uErr } = await sb
      .from('user_profiles')
      .select('*')
      .order('role', { ascending: true });

    const { data: accesses, error: aErr } = await sb
      .from('user_outlet_access')
      .select('*')
      .order('created_at', { ascending: false });

    if (uErr) throw uErr;
    return { users: users || [], accesses: accesses || [] };
  } catch (err) {
    console.error("Error fetching all users & accesses:", err);
    return { users: [], accesses: [] };
  }
}

async function grantUserOutletAuthorization(params) {
  const sb = getSupabaseClient();
  if (!sb) return { success: false, error: "No client" };

  try {
    const { data, error } = await sb
      .from('user_outlet_access')
      .upsert({
        user_email: params.userEmail.toLowerCase().trim(),
        outlet_code: params.outletCode.toUpperCase().trim(),
        assigned_as: params.assignedAs || 'permanent',
        granted_by: params.grantedBy || 'Area Manager',
        notes: params.notes || '',
        valid_until: params.validUntil || null
      }, { onConflict: 'user_email,outlet_code' });

    if (error) throw error;
    return { success: true, data };
  } catch (err) {
    console.error("Error granting outlet authorization:", err);
    return { success: false, error: err.message };
  }
}

async function revokeUserOutletAuthorization(userEmail, outletCode) {
  const sb = getSupabaseClient();
  if (!sb) return { success: false, error: "No client" };

  try {
    const { error } = await sb
      .from('user_outlet_access')
      .delete()
      .eq('user_email', userEmail.toLowerCase().trim())
      .eq('outlet_code', outletCode.toUpperCase().trim());

    if (error) throw error;
    return { success: true };
  } catch (err) {
    console.error("Error revoking outlet authorization:", err);
    return { success: false, error: err.message };
  }
}

async function createOrUpdateUserProfile(profileData) {
  const sb = getSupabaseClient();
  if (!sb) return { success: false, error: "No client" };

  try {
    const { data, error } = await sb
      .from('user_profiles')
      .upsert({
        email: profileData.email.toLowerCase().trim(),
        full_name: profileData.fullName.trim(),
        role: profileData.role,
        default_outlet: profileData.defaultOutlet || null,
        phone: profileData.phone || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'email' });

    if (error) throw error;
    return { success: true, data };
  } catch (err) {
    console.error("Error creating/updating user profile:", err);
    return { success: false, error: err.message };
  }
}

// =========================================================================
// 8. DIGITAL OPERATIONAL FORMS (DSP, BRK, SPL, SJN, DPY)
// =========================================================================

async function generateNextFormNumber(formType, outletCode, periodYm) {
  const sb = getSupabaseClient();
  const cleanType = (formType || 'DSP').toUpperCase();
  const cleanOutlet = (outletCode || 'HO').toUpperCase();
  const cleanPeriod = periodYm || new Date().toISOString().slice(0, 7).replace('-', '');

  if (sb) {
    try {
      const { data, error } = await sb.rpc('next_digital_form_number', {
        p_form_type: cleanType,
        p_outlet_code: cleanOutlet,
        p_period_ym: cleanPeriod
      });
      if (!error && data) return { docNumber: data, source: 'supabase' };
      console.warn('Sequence RPC warning, using local fallback:', error?.message);
    } catch (err) {
      console.warn('Sequence RPC exception, using local fallback:', err);
    }
  }

  // Fallback sequence in localStorage if offline
  const key = `rmb_seq_${cleanType}_${cleanOutlet}_${cleanPeriod}`;
  const next = (Number(localStorage.getItem(key)) || 0) + 1;
  localStorage.setItem(key, String(next));
  const padded = String(next).padStart(4, '0');
  return { docNumber: `${cleanType}/${cleanOutlet}/${cleanPeriod}/${padded}`, source: 'local' };
}

async function fetchDigitalFormsFromSupabase(filters = {}) {
  const sb = getSupabaseClient();
  if (!sb) return null;

  try {
    let query = sb
      .from('digital_forms')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (filters.outletCode && filters.outletCode !== 'ALL') {
      query = query.or(`outlet_code.eq.${filters.outletCode},metadata->>destination_outlet.eq.${filters.outletCode}`);
    }
    if (filters.formType && filters.formType !== 'ALL') {
      query = query.eq('form_type', filters.formType);
    }
    if (filters.status && filters.status !== 'ALL') {
      query = query.eq('status', filters.status);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error fetching digital forms:', err);
    return null;
  }
}

async function fetchDigitalFormLogsFromSupabase(formId) {
  const sb = getSupabaseClient();
  if (!sb || !formId) return [];

  try {
    const { data, error } = await sb
      .from('digital_form_logs')
      .select('*')
      .eq('form_id', formId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (err) {
    console.error('Error fetching digital form logs:', err);
    return [];
  }
}

async function createDigitalFormInSupabase(formPayload, initialLog) {
  const sb = getSupabaseClient();
  if (!sb) return { success: false, reason: 'no_client' };

  try {
    const { data, error } = await sb
      .from('digital_forms')
      .insert(formPayload)
      .select()
      .single();

    if (error) throw error;

    if (initialLog && data?.id) {
      const { error: logErr } = await sb.from('digital_form_logs').insert({
        form_id: data.id,
        doc_number: data.doc_number,
        ...initialLog
      });
      if (logErr) console.warn('Initial form log warning:', logErr.message);
    }

    return { success: true, data };
  } catch (err) {
    console.error('Error creating digital form:', err);
    return { success: false, error: err.message };
  }
}

async function updateDigitalFormInSupabase(formId, updates, auditLog) {
  const sb = getSupabaseClient();
  if (!sb || !formId) return { success: false, reason: 'no_client' };

  try {
    const { data, error } = await sb
      .from('digital_forms')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', formId)
      .select()
      .single();

    if (error) throw error;

    if (auditLog) {
      const { error: logErr } = await sb.from('digital_form_logs').insert({
        form_id: formId,
        doc_number: data.doc_number,
        ...auditLog
      });
      if (logErr) console.warn('Form audit log warning:', logErr.message);
    }

    return { success: true, data };
  } catch (err) {
    console.error('Error updating digital form:', err);
    return { success: false, error: err.message };
  }
}

function subscribeToDigitalFormsRealtime(onChange) {
  const sb = getSupabaseClient();
  if (!sb) return null;

  return sb.channel('digital_forms_realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'digital_forms' }, payload => {
      if (typeof onChange === 'function') onChange(payload);
    })
    .subscribe();
}

// Global exports
window.SUPABASE_CONFIG = SUPABASE_CONFIG;
window.getSupabaseClient = getSupabaseClient;
window.uploadSettlementPhotoToSupabase = uploadSettlementPhotoToSupabase;
window.uploadAuditPhotoToSupabase = uploadAuditPhotoToSupabase;
window.syncClosingReportToSupabase = syncClosingReportToSupabase;
window.syncAuditReportToSupabase = syncAuditReportToSupabase;
window.fetchClosingReportsFromSupabase = fetchClosingReportsFromSupabase;
window.fetchAuditReportsFromSupabase = fetchAuditReportsFromSupabase;
window.subscribeToRealtimeReports = subscribeToRealtimeReports;
window.fetchUserRoleAndOutlets = fetchUserRoleAndOutlets;
window.fetchAllUsersAndOutletAuthorizations = fetchAllUsersAndOutletAuthorizations;
window.grantUserOutletAuthorization = grantUserOutletAuthorization;
window.revokeUserOutletAuthorization = revokeUserOutletAuthorization;
window.createOrUpdateUserProfile = createOrUpdateUserProfile;
window.generateNextFormNumber = generateNextFormNumber;
window.fetchDigitalFormsFromSupabase = fetchDigitalFormsFromSupabase;
window.fetchDigitalFormLogsFromSupabase = fetchDigitalFormLogsFromSupabase;
window.createDigitalFormInSupabase = createDigitalFormInSupabase;
window.updateDigitalFormInSupabase = updateDigitalFormInSupabase;
window.subscribeToDigitalFormsRealtime = subscribeToDigitalFormsRealtime;
