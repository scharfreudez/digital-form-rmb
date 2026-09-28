var WScript = null;
// Master Outlet Data extracted from Master Outlet.xlsx
window.MASTER_OUTLETS = [
  { kode: "DPMS", branch: "DP Mall Semarang", label: "DPMS_DP Mall Semarang" },
  { kode: "ABSD", branch: "Aeon BSD", label: "ABSD_Aeon BSD" },
  { kode: "BXC", branch: "Bintaro Xchange", label: "BXC_Bintaro Xchange" },
  { kode: "CP", branch: "Central Park", label: "CP_Central Park" },
  { kode: "CTS", branch: "Cilandak Town Square", label: "CTS_Cilandak Town Square" },
  { kode: "GC", branch: "Gandaria City", label: "GC_Gandaria City" },
  { kode: "GI", branch: "Grand Indonesia", label: "GI_Grand Indonesia" },
  { kode: "KK", branch: "Kota Kasablanka", label: "KK_Kota Kasablanka" },
  { kode: "LW", branch: "Living World", label: "LW_Living World" },
  { kode: "LMJ", branch: "Lotte Avenue", label: "LMJ_Lotte Avenue" },
  { kode: "LMJ", branch: "Lotte Mall Jakarta", label: "LMJ_Lotte Mall Jakarta" },
  { kode: "MKG", branch: "Mall Kelapa Gading", label: "MKG_Mall Kelapa Gading" },
  { kode: "MOI", branch: "Mall Of Indonesia", label: "MOI_Mall Of Indonesia" },
  { kode: "MC", branch: "Margo City", label: "MC_Margo City" },
  { kode: "PMB", branch: "Pakuwon Mall Bekasi", label: "PMB_Pakuwon Mall Bekasi" },
  { kode: "PS", branch: "Plaza Senayan", label: "PS_Plaza Senayan" },
  { kode: "PIM", branch: "Pondok Indah Mall", label: "PIM_Pondok Indah Mall" },
  { kode: "MPI", branch: "Puri Indah Mall", label: "MPI_Puri Indah Mall" },
  { kode: "SC", branch: "Senayan City", label: "SC_Senayan City" },
  { kode: "SMB", branch: "Summarecon Bekasi", label: "SMB_Summarecon Bekasi" },
  { kode: "SMS", branch: "Summarecon Mall Serpong", label: "SMS_Summarecon Mall Serpong" },
  { kode: "AD", branch: "Semesta ASHTA", label: "AD_Semesta ASHTA" }
];
var MASTER_OUTLETS = window.MASTER_OUTLETS;
