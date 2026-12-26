/* ===== Pantau: modul Administrasi Honor Kader (hanya admin kecamatan) =====
 * Data di server (Code.gs, aksi "honor"). Dokumen PDF dibuat di peramban dengan pdf-lib, Excel dengan SheetJS.
 * Nomor rekening dan NIK hanya diambil setelah login admin kecamatan dan disamarkan di layar. */
(function () {
'use strict';
var JENIS = ['Balita', 'Lansia', 'Poskesdes'];
var JN_PANJANG = { Balita: 'Posyandu Balita', Lansia: 'Posyandu Lansia', Poskesdes: 'Poskesdes' };
var KEL_H = ['Mamboro', 'Mamboro Barat', 'Taipa', 'Kayumalue Pajeko', 'Kayumalue Ngapa'];
var BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
var TABS = [['r', 'Ringkasan'], ['db', 'Daftar Bayar'], ['rk', 'Rekap'], ['kw', 'Kwitansi'], ['bk', 'Berkas Pengajuan'], ['pt', 'Potongan'], ['tf', 'Daftar Transfer'], ['sp', 'Setelah Payroll'], ['rek', 'Rekening Kader'], ['rw', 'Riwayat'], ['rt', 'Rekap Tahunan']];
var IK = {
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', plus: '<path d="M12 5v14M5 12h14"/>', dl: '<path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>', edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', sync: '<path d="M21 12a9 9 0 0 1-15.5 6.3M3 12A9 9 0 0 1 18.5 5.7M19 2v4h-4M5 22v-4h4"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'
};
function ic(n, c) { return '<svg class="i' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (IK[n] || '') + '</svg>'; }
function e(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function rp(n) { return 'Rp' + (Math.round(+n || 0)).toLocaleString('id-ID'); }
function ang(n) { return (Math.round(+n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function samar(no) { no = String(no || ''); return no ? no.slice(0, 4) + ' •••• ' + no.slice(-4) : ''; }
function tglId(d) { d = d || new Date(); return d.getDate() + ' ' + BLN[d.getMonth()] + ' ' + d.getFullYear(); }
function blnLabel(ym) { var p = String(ym).split('-'); return BLN[(+p[1]) - 1] + ' ' + p[0]; }
function $(i) { return document.getElementById(i); }
function px() { return window.PX; }
function toast(t) { if (px()) PX.toast(t); }

/* ---------- terbilang ---------- */
var SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
function tb(n) {
  n = Math.floor(n);
  if (n < 12) return SATUAN[n];
  if (n < 20) return tb(n - 10) + ' belas';
  if (n < 100) return tb(Math.floor(n / 10)) + ' puluh' + (n % 10 ? ' ' + tb(n % 10) : '');
  if (n < 200) return 'seratus' + (n - 100 ? ' ' + tb(n - 100) : '');
  if (n < 1000) return tb(Math.floor(n / 100)) + ' ratus' + (n % 100 ? ' ' + tb(n % 100) : '');
  if (n < 2000) return 'seribu' + (n - 1000 ? ' ' + tb(n - 1000) : '');
  if (n < 1e6) return tb(Math.floor(n / 1000)) + ' ribu' + (n % 1000 ? ' ' + tb(n % 1000) : '');
  if (n < 1e9) return tb(Math.floor(n / 1e6)) + ' juta' + (n % 1e6 ? ' ' + tb(n % 1e6) : '');
  if (n < 1e12) return tb(Math.floor(n / 1e9)) + ' miliar' + (n % 1e9 ? ' ' + tb(n % 1e9) : '');
  return tb(Math.floor(n / 1e12)) + ' triliun' + (n % 1e12 ? ' ' + tb(n % 1e12) : '');
}
function terbilang(n) { n = Math.round(+n || 0); var s = n === 0 ? 'nol' : tb(n); return (s + ' rupiah').replace(/\s+/g, ' ').replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }
window.HONOR_TERBILANG = terbilang;

/* ---------- keadaan ---------- */
var H = { d: null, per: null, tab: 'r', jn: 'Balita', q: '', rq: '', rf: 'semua', rw: null, rwPer: null, view: '', muat: false, err: '', ct: null, lihat: {} };
function utama() { return px() && PX.utama(); }
function st() { return (H.per && H.per.st) || {}; }
function kunci() { return !!st().selesai; }
function calon() { return (H.d && H.d.calon) || []; }
function db() { return (H.d && H.d.rek) || {}; }
function bayar() { return H.per ? H.per.penerima.filter(function (r) { return r.bayar !== false; }) : []; }
function bruto(r) { return r.bayar === false ? 0 : r.nominal * r.bulan; }
function potOf(k) { return ((H.per && H.per.potongan) || []).filter(function (p) { return p.k === k; }); }
function potSum(k) { return potOf(k).reduce(function (s, p) { return s + p.nom; }, 0); }
function rekOf(r) { if (st().ttd && r && Object.prototype.hasOwnProperty.call(r, 'rek')) return r.rek || null; var x = db()[r.k]; return x || null; }
function total() {
  var t = { n: 0, bruto: 0, pot: 0, j: {} }; JENIS.forEach(function (j) { t.j[j] = { n: 0, bruto: 0, pot: 0 }; });
  bayar().forEach(function (r) { var b = bruto(r), p = potSum(r.k), g = t.j[r.jenis]; t.n++; t.bruto += b; t.pot += p; g.n++; g.bruto += b; g.pot += p; });
  return t;
}
function kurangRek() { return bayar().filter(function (r) { var x = rekOf(r); return !x || !x.no || !x.nik; }); }

/* ---------- server ---------- */
function ambil(op, extra) {
  var q = { aksi: 'honor', op: op, u: CRED.u, p: CRED.p }; for (var k in extra) if (extra[k] != null) q[k] = extra[k];
  return jsonp(q, 60000).then(function (r) { if (!r || r.ok === false) throw new Error((r && r.pesan) || 'Gagal memuat'); return r; });
}
function muat(perId) {
  H.muat = true; H.err = ''; gambar();
  return ambil('muat', { per: perId }).then(function (r) { if (!r.cfg) throw new Error('Server belum diperbarui untuk modul honor. Tempel Code.gs terbaru di Apps Script lalu Terapkan versi baru.'); H.d = r; H.per = r.per || null; H.muat = false; gambar(); })
    .catch(function (er) { H.muat = false; H.err = er.message; gambar(); });
}
/* Data honor diambil lebih dulu di latar (dipanggil Pantau sesudah masuk). Bila menu Honor dibuka saat masih berjalan, tampilan menunggu hasil yang sama (tidak minta dua kali). */
function pra() {
  if (!utama() || H.d || H.muat || H.err || H.praJalan) return;
  H.praJalan = true; H.muat = true;
  ambil('muat', {}).then(function (r) {
    H.praJalan = false; H.muat = false;
    if (r.cfg) { if (!H.d) { H.d = r; H.per = r.per || null; H.praT = Date.now(); } gambar(); }
    else if (H.ct && document.body.contains(H.ct)) muat();
  }).catch(function () { H.praJalan = false; H.muat = false; if (H.ct && document.body.contains(H.ct)) muat(); });
}
/* Data hasil pengambilan awal sudah lebih dari 30 detik: tampil dulu, diperbarui di latar (tombol redup sampai selesai). */
function segarkan() {
  H.segar = true; tandaSibuk();
  ambil('muat', { per: H.per && H.per.id }).then(function (r) {
    H.segar = false;
    if (r.cfg && !adaAntre()) { H.d = r; H.per = r.per || H.per; H.praT = Date.now(); H.rw = null; }
    tandaSibuk(); gambar();
  }).catch(function () { H.segar = false; tandaSibuk(); });
}
var SIBUK = false;
/* Tandai langkah: tampilan langsung berubah, simpan berjalan di latar (antrean berurutan). Gagal = dikembalikan ke data server terakhir. */
var LATAR_L = { dbt: '"Daftar bayar dibuat"', cetak: '"Daftar bayar dicetak"', ttd: '"Sudah ditandatangani"', rekap: '"Rekap selesai"', kw: 'kwitansi', berkas: '"Berkas lengkap"',
  setor: '"Sudah disetor"', dana: '"Dana masuk"', pot: '"Potongan selesai"', serah: '"Diserahkan ke bendahara"' };
var ANTRE = [], ANTRE_JALAN = false, PER_SERVER = null;
function adaAntre() { return ANTRE_JALAN || ANTRE.length > 0; }
function tandaSibuk() { if (H.ct) H.ct.classList.toggle('h-tunggu', adaAntre() || !!H.segar); }
function terapLokal(per, f) {
  var s = per.st = per.st || {}, l = f.l;
  if (l === 'cetak') s.cetakN = (s.cetakN || 0) + 1;
  if (l === 'kw' && f.kw) per.kw = f.kw;
  if (l === 'berkas' && f.cek) per.cek = f.cek;
  if (l === 'setor') s.setorTgl = f.tgl;
  if (l === 'dana') { s.danaJml = f.jumlah; s.danaTgl = f.tgl; }
  if (l === 'serah') s.serahTgl = f.tgl;
  if (l === 'ttd') per.ulang = [];
  s[l] = Date.now();
}
function kirimLatar(f) {
  f.aksi = 'honor'; f.per = H.per.id;
  if (!adaAntre()) PER_SERVER = JSON.parse(JSON.stringify(H.per));
  terapLokal(H.per, f); ANTRE.push(f); tandaSibuk(); gambar();
  jalankanAntre();
  return Promise.resolve({ ok: true, per: H.per });
}
async function jalankanAntre() {
  if (ANTRE_JALAN) return; ANTRE_JALAN = true;
  var pt = null;
  while (ANTRE.length) {
    var f = ANTRE[0]; pt = window.Dlg && Dlg.simpan ? Dlg.simpan(LATAR_L[f.l]) : null;
    try {
      var r = await kirimAtur(f, { latar: true }); ANTRE.shift();
      if (r.daftar && H.d) H.d.daftar = r.daftar;
      if (r.per) PER_SERVER = r.per;
    } catch (er) {
      var fg = ANTRE[0]; ANTRE = []; ANTRE_JALAN = false;
      if (H.per && PER_SERVER && H.per.id === PER_SERVER.id) { H.per = PER_SERVER; var tb = { dbt: 'db', cetak: 'db', ttd: 'db', rekap: 'rk', kw: 'kw', berkas: 'bk', setor: 'bk', dana: 'bk', pot: 'pt', serah: 'tf' }[fg.l]; if (tb && !terbuka(H.tab)) H.tab = tb; }
      tandaSibuk(); H.rw = null; gambar();
      var msg = 'Gagal menyimpan ' + LATAR_L[fg.l] + '. Status dikembalikan.' + (er && er.message ? ' (' + er.message + ')' : '');
      if (pt) pt.gagal(msg, function () { if (H.per && H.per.id === fg.per) kirim(fg); }); else alert(msg);
      return;
    }
  }
  ANTRE_JALAN = false;
  if (H.per && PER_SERVER && H.per.id === PER_SERVER.id) H.per = PER_SERVER;
  tandaSibuk(); H.rw = null; gambar(); if (pt) pt.ok();
}
window.addEventListener('beforeunload', function (ev) { if (adaAntre()) { ev.preventDefault(); ev.returnValue = ''; } });
function kirim(f, ok) {
  if (f.op === 'langkah' && LATAR_L[f.l] && H.per && !kunci() && !SIBUK) return kirimLatar(f);
  if (adaAntre()) return Promise.reject(new Error('Tunggu sampai perubahan sebelumnya tersimpan'));
  if (SIBUK) return Promise.reject(new Error('Masih menyimpan, tunggu sebentar'));
  SIBUK = true;
  f.aksi = 'honor'; if (H.per && !f.per && f.op !== 'buat' && f.op !== 'pengaturan' && f.op !== 'rek' && f.op !== 'rekimpor') f.per = H.per.id;
  return kirimAtur(f).then(function (r) {
    SIBUK = false;
    if (r.per) H.per = r.per;
    if (r.daftar && H.d) H.d.daftar = r.daftar;
    if (r.cfg && H.d) H.d.cfg = r.cfg;
    if (r.rek1 && H.d) H.d.rek[r.k] = r.rek1;
    if (ok) toast(ok);
    H.rw = null; gambar(); return r;
  }).catch(function (er) { SIBUK = false; throw er; });
}
function gagal(er) { alert(er.message || er); gambar(); }

/* ---------- tahapan ---------- */
function langkah13() {
  var s = st();
  return [
    { g: 0, t: 'Persiapan data honor', ok: !!H.per },
    { g: 0, t: 'Daftar bayar dibuat', ok: !!s.dbt },
    { g: 0, t: 'Daftar bayar dicetak', ok: !!s.cetak },
    { g: 0, t: 'Menunggu tanda tangan kader', ok: !!s.ttd },
    { g: 0, t: 'Daftar bayar sudah ditandatangani', ok: !!s.ttd },
    { g: 1, t: 'Rekapitulasi dibuat', ok: !!s.rekap },
    { g: 1, t: 'Kwitansi dibuat', ok: !!s.kw },
    { g: 1, t: 'Berkas pengajuan lengkap', ok: !!s.berkas },
    { g: 1, t: 'Disetor ke DPPKAD', ok: !!s.setor },
    { g: 2, t: 'Dana masuk rekening kantor', ok: !!s.dana },
    { g: 3, t: 'Potongan dicatat', ok: !!s.pot },
    { g: 3, t: 'Daftar transfer diserahkan ke bendahara', ok: !!s.serah },
    { g: 3, t: 'Administrasi honor selesai', ok: !!s.selesai }
  ];
}
function terbuka(tab) {
  var s = st();
  if (tab === 'rk') return !!s.ttd; if (tab === 'kw') return !!s.rekap; if (tab === 'bk') return !!s.kw;
  if (tab === 'pt' || tab === 'tf' || tab === 'sp') return !!s.dana; return true;
}
function syaratTab(tab) {
  return { rk: 'Rekap terbuka setelah daftar bayar ditandai sudah ditandatangani.', kw: 'Kwitansi terbuka setelah rekap ditandai selesai.', bk: 'Berkas pengajuan terbuka setelah kwitansi disimpan.',
    pt: 'Potongan terbuka setelah dana masuk ke rekening kantor dicatat.', tf: 'Daftar transfer terbuka setelah dana masuk ke rekening kantor dicatat.' }[tab] || '';
}

/* ---------- kerangka modul ---------- */
function render(ct) {
  H.ct = ct;
  if (!utama()) { ct.innerHTML = '<div class="info w">' + ic('alert') + 'Modul honor hanya untuk admin kecamatan.</div>'; return; }
  if (!H.d && !H.muat && !H.err) { muat(); }
  else if (H.d && H.praT && !H.segar && !H.muat && !adaAntre() && Date.now() - H.praT > 30000) segarkan();
  gambar();
  tandaSibuk();
}
/* Kerangka abu-abu selama data honor dimuat. Baru tampak setelah 0,3 detik (lihat .skh di pantau-v2.css), jadi tidak berkedip bila datanya cepat. */
function skb(h, w) { return '<div class="skb" style="height:' + h + 'px' + (w ? ';width:' + w : '') + '"></div>'; }
function skBaris(n, h) { var o = ''; for (var i = 0; i < n; i++) o += skb(h); return o; }
function skHonor() {
  return '<div class="hn"><div class="skh" role="status" aria-label="Memuat data honor">' + skb(40, '60%') + '<div class="skt">' + skb(24) + skb(24) + skb(24) + skb(24) + '</div><div class="g2">' + skb(96) + skb(96) + '</div>' + skb(20, '40%') + skBaris(5, 52) + '</div></div>';
}
function skRiwayat() { return '<section class="cd"><div class="skh" role="status" aria-label="Memuat riwayat">' + skb(24, '45%') + skBaris(6, 44) + '</div></section>'; }
function skRekap() { return '<div class="skh" role="status" aria-label="Memuat rekap"><div class="g4">' + skb(76) + skb(76) + skb(76) + skb(76) + '</div>' + skBaris(5, 48) + '</div>'; }
function gambar() {
  var ct = H.ct; if (!ct || !document.body.contains(ct)) return;
  if (H.muat && !H.d) { ct.innerHTML = skHonor(); return; }
  if (H.err && !H.d) { ct.innerHTML = '<div class="hn"><div class="info w">' + ic('alert') + e(H.err) + '</div><div><button class="bt pri" type="button" data-hx="muatulang">Coba lagi</button></div></div>'; pasang(ct); return; }
  if (!H.d) return;
  var h = '<div class="hn">' + bar();
  if (H.view === 'semua') h += vSemua();
  else if (!H.per) h += vKosong();
  else {
    if (H.tab === 'sp' && !adaTer()) H.tab = 'tf';
    h += tabs();
    if (H.d.calonPesan) h += '<div class="info w">' + ic('alert') + e(H.d.calonPesan) + '</div>';
    if (kunci()) h += '<div class="next ok"><div class="nt"><b>Periode Honor ' + e(H.per.label) + ' sudah selesai dan terkunci</b><small>Semua dokumen tetap bisa diunduh. Untuk mengubah data, buka kunci lewat Semua periode.</small></div></div>';
    if (H.per.ulang && H.per.ulang.length && !kunci()) h += '<div class="ulang"><b>Ada perubahan setelah ditandatangani.</b> Buat ulang: ' + e(H.per.ulang.join(', ')) + '.</div>';
    if (!terbuka(H.tab) && H.tab !== 'rek' && H.tab !== 'rw') h += '<section class="cd"><div class="kunci">' + ic('lock') + '<b>' + e(TABS.filter(function (t) { return t[0] === H.tab; })[0][1]) + ' belum terbuka</b><span>' + syaratTab(H.tab) + '</span></div></section>';
    else h += ({ r: vRingkasan, db: vDaftar, rk: vRekap, kw: vKwitansi, bk: vBerkas, pt: vPotongan, tf: vTransfer, sp: vSetelah, rek: vRekening, rw: vRiwayat, rt: vTahunan }[H.tab] || vRingkasan)();
  }
  ct.innerHTML = h + '</div>';
  pasang(ct); tempelMenu();
  if (H.tab === 'rw' && H.rw === null && H.per) muatRiwayat();
}
function bar() {
  var dl = H.d.daftar || [];
  var opt = dl.map(function (x) { return '<option value="' + e(x.id) + '"' + (H.per && H.per.id === x.id ? ' selected' : '') + '>Honor ' + e(x.label) + '</option>'; }).join('');
  return '<div class="hbar">' + (dl.length ? '<label class="sel">' + ic('cal') + '<select data-hp aria-label="Periode honor">' + opt + '</select><b>' + (H.per ? 'Honor ' + e(H.per.label) : 'Pilih periode') + '</b></label>' : '') +
    '<div class="sp"></div><button class="bt out sm" type="button" data-hx="hp">' + ic('phone') + ' HP dan Telegram</button><button class="bt out sm" type="button" data-hx="semua">' + ic('list') + ' Semua periode</button><button class="bt out sm" type="button" data-hx="atur">' + ic('gear') + ' Pengaturan honor</button>' +
    '<button class="bt pri sm" type="button" data-hx="baru">' + ic('plus') + ' Periode baru</button></div>';
}
function tabs() {
  var ter = adaTer(), blm = ter ? terList().filter(function (p) { return !p.fw; }).length : 0;
  return '<nav class="htabs" aria-label="Bagian honor">' + (H.per ? '<span class="hpl">' + e(H.per.label) + '</span>' : '') + TABS.filter(function (t) { return t[0] !== 'sp' || ter; }).map(function (t) {
    var lk = !terbuka(t[0]), bd = t[0] === 'sp' && !lk ? (blm ? '<span class="hbd" title="Belum diteruskan">' + blm + '</span>' : '<span class="hbd ok" title="Semua sudah diteruskan">' + ic('check', 'ik') + '</span>') : '';
    return '<button type="button" data-ht="' + t[0] + '" class="' + (H.tab === t[0] ? 'on' : '') + '">' + t[1] + bd + (lk ? ic('lock') : '') + '</button>';
  }).join('') + '</nav>';
}
function vKosong() {
  return '<section class="cd"><div class="kunci">' + ic('file') + '<b>Belum ada periode honor</b><span>Buat periode pertama, misalnya Honor ' + blnLabel(new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0')) + '. Penerima diambil dari SK di Data Posyandu dan daftar kader Poskesdes.</span>' +
    '<button class="bt pri" type="button" data-hx="baru">' + ic('plus') + ' Buat periode honor</button>' + (H.d.cfg.poskesdes.length ? '' : '<span class="sm">Daftar kader Poskesdes masih kosong. Isi dulu di <a href="#" data-hx="atur">Pengaturan honor</a>.</span>') + '</div></section>';
}

/* ---------- Ringkasan ---------- */
function langkahBerikut() {
  var L = langkah13(), i = 0; while (i < L.length && L[i].ok) i++;
  var s = st();
  if (i >= L.length) return null;
  var m = [
    null,
    ['Buat daftar bayar', 'Periksa nama dan nominal, lalu unduh PDF daftar bayar.', 'Buka Daftar Bayar', 'tab:db'],
    ['Kumpulkan tanda tangan kader', 'Cetak daftar bayar, lalu setelah semua tanda tangan terkumpul, tandai sudah ditandatangani.', 'Tandai sudah ditandatangani', 'ttd'],
    ['Kumpulkan tanda tangan kader', 'Daftar bayar dicetak ' + (s.cetak ? tglId(new Date(s.cetak)) : '') + '. Setelah semua tanda tangan terkumpul, tandai sudah ditandatangani.', 'Tandai sudah ditandatangani', 'ttd'],
    ['Kumpulkan tanda tangan kader', '', 'Tandai sudah ditandatangani', 'ttd'],
    ['Buat rekapitulasi honor', 'Rekap dihitung otomatis dari daftar bayar.', 'Buka Rekap', 'tab:rk'],
    ['Buat kwitansi', 'Nominal kwitansi diambil dari total rekap.', 'Buka Kwitansi', 'tab:kw'],
    ['Periksa kelengkapan berkas pengajuan', 'Urutan: Kwitansi, Rekap, Daftar Bayar bertanda tangan, SK.', 'Buka Berkas', 'tab:bk'],
    ['Setor berkas ke DPPKAD', 'Setelah berkas disetor, tandai di sini.', 'Tandai sudah disetor', 'setor'],
    ['Tunggu dana masuk ke rekening kantor', 'Setelah pengajuan disetujui dan dana masuk, catat jumlahnya.', 'Catat dana masuk', 'dana'],
    ['Catat potongan honor (jika ada)', 'Bila tidak ada potongan, langsung tandai potongan selesai.', 'Buka Potongan', 'tab:pt'],
    ['Serahkan daftar transfer ke bendahara', 'Unduh daftar transfer, bawa ke bendahara, lalu tandai sudah diserahkan.', 'Buka Daftar Transfer', 'tab:tf'],
    ['Selesaikan periode', 'Periode dikunci menjadi arsip. Dokumen tetap bisa diunduh.', 'Selesaikan dan kunci', 'selesai']
  ][i];
  return m;
}
function vRingkasan() {
  var t = total(), L = langkah13(), nOk = L.filter(function (x) { return x.ok; }).length, nb = langkahBerikut(), kr = kurangRek().length, s = st(), h = '';
  if (nb && !kunci()) h += '<div class="next"><div class="nt"><b>Langkah berikutnya: ' + e(nb[0]) + '</b>' + (nb[1] ? '<small>' + e(nb[1]) + '</small>' : '') + '</div><button class="bt pri" type="button" data-hx="' + e(nb[3]) + '">' + e(nb[2]) + '</button></div>';
  h += '<div class="kp4"><div class="kp"><span>Kader penerima</span><b>' + t.n + '</b><small>Balita ' + t.j.Balita.n + ' · Lansia ' + t.j.Lansia.n + ' · Poskesdes ' + t.j.Poskesdes.n + '</small></div>' +
    '<div class="kp"><span>Total honor (bruto)</span><b>' + rp(t.bruto) + '</b><small>' + H.per.n + ' bulan · ' + e(H.per.label) + '</small></div>' +
    '<div class="kp"><span>Rekening / NIK belum lengkap</span><b class="' + (kr ? 'r' : '') + '">' + kr + '</b><small><a href="#" data-ht="rek">Lengkapi di Rekening Kader</a></small></div>' +
    '<div class="kp"><span>Potongan · ditransfer ke kader</span><b>' + rp(t.pot) + '</b><small>Bersih ' + rp(t.bruto - t.pot) + (s.dana ? '' : ' · potongan dibuka setelah dana masuk') + '</small></div></div>';
  var G = [['A · Daftar bayar', 0], ['B · Pengajuan ke DPPKAD', 1], ['C · Dana masuk', 2], ['D · Ke bendahara', 3]], cur = -1;
  L.forEach(function (x, i) { if (cur < 0 && !x.ok) cur = i; });
  h += '<section class="cd"><div class="hd"><h2>Tahapan administrasi</h2><span class="pl ' + (nOk === 13 ? 'g' : 'a') + '">' + nOk + ' dari 13 selesai</span><div class="sp"></div>' +
    (!kunci() && nOk > 1 ? '<button class="bt ghost sm" type="button" data-hx="mundur">Mundurkan tahap terakhir</button>' : '') + '</div><div class="thp">' + G.map(function (g) {
      var it = L.map(function (x, i) { x.i = i; return x; }).filter(function (x) { return x.g === g[1]; }), ok = it.filter(function (x) { return x.ok; }).length;
      return '<div><h4>' + g[0] + '</h4><div class="hpb"><i style="width:' + Math.round(ok * 100 / it.length) + '%"></i></div>' + it.map(function (x) {
        return '<div class="stp ' + (x.ok ? 'ok' : (x.i === cur ? 'now' : '')) + '"><span class="d">' + (x.ok ? ic('check') : '') + '</span>' + (x.i + 1) + '. ' + e(x.t) + '</div>';
      }).join('') + '</div>';
    }).join('') + '</div><p class="hint">Setiap tahap hanya berubah lewat tombol konfirmasi Anda. Dana masuk dan penyerahan ke bendahara tidak pernah dianggap selesai otomatis.</p></section>';
  h += '<div class="g2"><section class="cd tblc"><div class="hd"><h2>Rincian honor</h2><span class="mu sm">dihitung otomatis dari daftar bayar</span></div><div class="tw"><table class="tbl"><thead><tr><th>Jenis</th><th class="n">Kader</th><th class="n">Bulan</th><th class="n">Per bulan</th><th class="n">Jumlah</th></tr></thead><tbody>' +
    grupRekap().map(function (g) { return '<tr><td>' + e(JN_PANJANG[g.j]) + '</td><td class="n">' + g.n + '</td><td class="n">' + g.bulan + '</td><td class="n">' + rp(g.nom) + '</td><td class="n">' + rp(g.jml) + '</td></tr>'; }).join('') +
    '<tr class="hjml"><td>Jumlah</td><td class="n">' + t.n + '</td><td></td><td></td><td class="n">' + rp(t.bruto) + '</td></tr></tbody></table></div></section>' +
    '<section class="cd"><div class="hd"><h2>Periode honor</h2></div>' + (H.d.daftar || []).slice(0, 5).map(function (x) {
      return '<div class="kvl"><span><a href="#" data-hper="' + e(x.id) + '">Honor ' + e(x.label) + '</a></span>' + pilTahap(x) + '</div>';
    }).join('') + '<p class="hint">Periode lama tetap bisa dibuka dan diunduh. Datanya tidak ikut berubah walaupun SK berganti.</p></section></div>';
  return h;
}
function pilTahap(x) {
  if (x.kunci) return '<span class="pl g">Selesai · terkunci</span>';
  var t = x.tahap, n = ['', 'Persiapan', 'Daftar bayar dibuat', 'Menunggu tanda tangan', 'Ditandatangani', 'Rekap dibuat', 'Kwitansi dibuat', 'Berkas lengkap', 'Disetor ke DPPKAD', 'Dana masuk', 'Potongan dicatat', 'Diserahkan ke bendahara', 'Selesai'][t] || '';
  return '<span class="pl ' + (t >= 9 ? 'b' : 'a') + '">' + n + '</span>';
}
function grupRekap() {
  var m = {}, urut = ['Lansia', 'Balita', 'Poskesdes'];
  bayar().forEach(function (r) { var k = r.jenis + '|' + r.nominal + '|' + r.bulan; if (!m[k]) m[k] = { j: r.jenis, nom: r.nominal, bulan: r.bulan, n: 0, jml: 0 }; m[k].n++; m[k].jml += bruto(r); });
  return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return urut.indexOf(a.j) - urut.indexOf(b.j) || b.n - a.n; });
}

/* ---------- Daftar Bayar ---------- */
function vDaftar() {
  var s = st(), kr = kurangRek(), h = '';
  /* Tiga langkah: unduh (otomatis dianggap dicetak), tanda tangan, sudah ditandatangani. Hanya tanda tangan yang ditandai manual. */
  var o1 = !!(s.dbt || s.cetak), o2 = !!s.ttd, tUnduh = s.cetak || s.dbt;
  var langkahBox = function (no, judul, ket, ok, now) { return '<div class="sp3' + (ok ? ' ok' : now ? ' now' : '') + '"><span class="stn">' + (ok ? '&#10003;' : no) + '</span><div><b>' + judul + '</b>' + (ket ? '<small>' + ket + '</small>' : '') + '</div></div>'; };
  h += '<section class="cd"><div class="hd"><h2>Status daftar bayar</h2><div class="sp"></div><span class="mu sm">' + (o2 ? 'Ditandatangani ' + tglId(new Date(s.ttd)) : o1 ? 'Diunduh ' + tglId(new Date(tUnduh)) : 'Belum diunduh') + '</span></div>' +
    '<div class="sbx3">' + langkahBox(1, 'Unduh dan cetak', o1 ? tglId(new Date(tUnduh)) : 'Belum diunduh', o1, !o1) + '<span class="ln' + (o1 ? ' ok' : '') + '"></span>' +
    langkahBox(2, 'Tanda tangan', o2 ? tglId(new Date(s.ttd)) : o1 ? 'Menunggu' : '', o2, o1 && !o2) + '<span class="ln' + (o2 ? ' ok' : '') + '"></span>' +
    langkahBox(3, 'Sudah ditandatangani', o2 ? 'Nama dan nominal dikunci' : '', o2, false) + '</div>';
  if (!kunci()) {
    h += '<div class="acts" style="margin-top:14px"><span class="mu sm" style="flex:1">' + (o2 ? 'Nama dan nominal dikunci. Perubahan perlu konfirmasi dan tercatat di Riwayat.' : o1 ? 'Setelah semua tanda tangan di kertas lengkap dan sudah Anda periksa, tandai di sini.' : 'Unduh PDF daftar bayar, lalu cetak untuk ditandatangani.') + '</span>' +
      (!o2 && !o1 ? '<button class="bt pri sm" type="button" data-hx="pdfdb">' + ic('dl') + ' Unduh PDF daftar bayar</button>' : '') +
      (!o2 && o1 ? '<button class="bt out sm" type="button" data-hx="pdfdb">' + ic('dl') + ' Unduh ulang PDF</button><button class="bt pri sm" type="button" data-hx="ttd">Tandai sudah ditandatangani…</button>' : '') + '</div>';
  }
  h += '</section>';
  if (kr.length) h += '<div class="info w">' + ic('alert') + '<span style="flex:1"><b>' + kr.length + ' kader</b> belum punya nomor rekening atau NIK. Kolomnya kosong (abu-abu) di daftar bayar.</span><a href="#" data-ht="rek">Lengkapi di Rekening Kader</a></div>';
  var t = total(), rows = H.per.penerima.filter(function (r) { return r.jenis === H.jn; }), q = H.q.toLowerCase();
  if (q) rows = rows.filter(function (r) { return (r.nama + ' ' + r.pos + ' ' + r.kel).toLowerCase().indexOf(q) >= 0; });
  var no = 0;
  h += '<section class="cd tblc"><div class="flt" style="flex-wrap:wrap"><div class="seg" role="tablist">' + JENIS.map(function (j) { return '<button type="button" data-hj="' + j + '" class="' + (H.jn === j ? 'on' : '') + '">' + j + ' ' + t.j[j].n + '</button>'; }).join('') + '</div>' +
    '<label class="srch">' + ic('search') + '<input id="hq" type="search" placeholder="Cari nama atau Posyandu…" value="' + e(H.q) + '" autocomplete="off" aria-label="Cari kader"></label><div class="sp"></div>' +
    (!kunci() && !s.setor ? '<button class="bt out sm" type="button" data-hx="tambah">' + ic('plus') + ' Tambah kader</button>' : '') +
    (!s.ttd && !kunci() ? '<button class="bt out sm" type="button" data-hx="segarkan" title="Samakan dengan SK terbaru">' + ic('sync') + ' Samakan dengan SK</button>' : '') +
    '<button class="bt out sm" type="button" data-hx="pdfdb">' + ic('eye') + ' Unduh PDF</button>' +
    '<button class="bt out sm" type="button" data-hx="xlsdb">' + ic('dl') + ' Excel</button></div>' +
    '<div class="tw"><table class="tbl"><thead><tr><th class="c">No</th><th>Nama (sesuai SK)</th><th>Posyandu</th><th>Kelurahan</th><th>No. rekening</th><th>NIK</th><th class="n">Bulan</th><th class="n">Jumlah</th><th>Dibayar</th><th></th></tr></thead><tbody>' +
    rows.map(function (r) {
      var x = rekOf(r), ok = r.bayar !== false; if (ok) no++;
      return '<tr class="' + (ok ? '' : 'off') + '"><td class="c">' + (ok ? no : '–') + '</td><td><b>' + e(r.nama) + '</b>' + (r.tambahan ? ' <span class="pl b">tambahan</span>' : '') + (!ok && r.alasan ? '<br><small class="mu">' + e(r.alasan) + '</small>' : '') + '</td><td>' + e(r.pos) + '</td><td>' + e(r.kel) + '</td>' +
        '<td>' + (x && x.no ? '<span class="mono">' + e(samar(x.no)) + '</span>' : '<span class="pl r">Belum ada</span>') + '</td><td>' + (x && x.nik ? '<span class="mono">' + e(samar(x.nik)) + '</span>' : '<span class="pl r">Belum ada</span>') + '</td>' +
        '<td class="n">' + r.bulan + '</td><td class="n">' + rp(bruto(r) || r.nominal * r.bulan) + '</td><td>' + (kunci() || s.setor ? (ok ? 'Ya' : 'Tidak') : '<button type="button" class="tog' + (ok ? '' : ' off') + '" role="switch" aria-checked="' + ok + '" aria-label="Dibayar ' + e(r.nama) + '" data-hbayar="' + e(r.k) + '"></button>') + '</td>' +
        '<td class="ac">' + (kunci() || s.setor ? '' : '<button class="ib s" type="button" data-hubah="' + e(r.k) + '" aria-label="Ubah ' + e(r.nama) + '">' + ic('edit') + '</button>') + '</td></tr>';
    }).join('') + '<tr class="hjml"><td colspan="7">Total ' + JN_PANJANG[H.jn] + ' · ' + t.j[H.jn].n + ' kader</td><td class="n">' + rp(t.j[H.jn].bruto) + '</td><td colspan="2"></td></tr></tbody></table></div>' +
    '<div class="hcards">' + (function () { var n2 = 0; return rows.map(function (r) { var x = rekOf(r), ok = r.bayar !== false; if (ok) n2++;
      return '<div class="hcard' + (ok ? '' : ' off') + '"><span class="hno">' + (ok ? n2 : '–') + '</span><div class="hci"><b>' + e(r.nama) + '</b><small>' + e(r.pos + ' · ' + r.kel) + '</small>' + (x && x.no ? '<small class="mono">Rek. ' + e(samar(x.no)) + '</small>' : '<span class="pl r">Rekening belum ada</span>') + (!ok && r.alasan ? '<small>Tidak dibayar: ' + e(r.alasan) + '</small>' : '') + '</div><div class="hcn"><b>' + rp(r.nominal * r.bulan) + '</b><small>' + r.bulan + ' bulan</small>' +
        (kunci() || s.setor ? '' : '<span class="hca"><button type="button" class="tog' + (ok ? '' : ' off') + '" role="switch" aria-checked="' + ok + '" aria-label="Dibayar ' + e(r.nama) + '" data-hbayar="' + e(r.k) + '"></button><button class="ib s" type="button" data-hubah="' + e(r.k) + '" aria-label="Ubah ' + e(r.nama) + '">' + ic('edit') + '</button></span>') + '</div></div>'; }).join(''); })() +
    '<div class="hcard hjc"><b>Total ' + t.j[H.jn].n + ' kader</b><b>' + rp(t.j[H.jn].bruto) + '</b></div></div>' +
    '<p class="hint" style="padding:0 4px">Rekening dan NIK disamarkan di layar; di PDF ditulis lengkap. Mematikan “Dibayar” mengeluarkan kader dari periode ini (alasan wajib, tercatat di Riwayat).</p></section>';
  return h;
}

/* ---------- Rekap ---------- */
function perKel() {
  var m = {}; KEL_H.forEach(function (k) { m[k] = { Balita: 0, Lansia: 0, Poskesdes: 0, n: 0, jml: 0 }; });
  bayar().forEach(function (r) { var x = m[r.kel] || (m[r.kel] = { Balita: 0, Lansia: 0, Poskesdes: 0, n: 0, jml: 0 }); x[r.jenis]++; x.n++; x.jml += bruto(r); });
  return m;
}
function vRekap() {
  var t = total(), s = st(), pk = perKel(), h = '';
  h += '<div class="info">' + ic('check') + 'Dihitung otomatis dari daftar bayar yang ditandatangani ' + (s.ttd ? tglId(new Date(s.ttd)) : '') + '. Angka tidak bisa diketik manual; ubah di Daftar Bayar bila perlu.</div>';
  h += '<div class="kp3"><div class="kp"><span>Kader penerima</span><b>' + t.n + '</b><small>Balita ' + t.j.Balita.n + ' · Lansia ' + t.j.Lansia.n + ' · Poskesdes ' + t.j.Poskesdes.n + '</small></div>' +
    '<div class="kp"><span>Jumlah bulan</span><b>' + H.per.n + ' bulan</b><small>' + e(H.per.label) + '</small></div>' +
    '<div class="kp"><span>Total honor</span><b>' + rp(t.bruto) + '</b><small>sama dengan total daftar bayar ' + ic('check', 'ik') + '</small></div></div>';
  h += '<section class="cd tblc rkw"><div class="hd"><h2>Rekap per jenis</h2><div class="sp"></div><button class="bt out sm" type="button" data-hx="pdfrk">' + ic('eye') + ' Unduh PDF</button><button class="bt out sm" type="button" data-hx="xlsrk">' + ic('dl') + ' Excel</button></div><div class="tw"><table class="tbl"><thead><tr><th style="width:44px">No</th><th>Posyandu &amp; Poskesdes</th><th class="n" style="width:90px">Kader</th><th class="n" style="width:70px">Bulan</th><th class="n" style="width:140px">Per bulan</th><th class="n" style="width:160px">Diterima</th></tr></thead><tbody>' +
    grupRekap().map(function (g, i) { return '<tr><td>' + (i + 1) + '</td><td>' + e(JN_PANJANG[g.j]) + '</td><td class="n">' + g.n + '</td><td class="n">' + g.bulan + '</td><td class="n">' + rp(g.nom) + '</td><td class="n">' + rp(g.jml) + '</td></tr>'; }).join('') +
    '<tr class="hjml"><td></td><td>Jumlah</td><td class="n">' + t.n + '</td><td></td><td></td><td class="n">' + rp(t.bruto) + '</td></tr></tbody></table></div></section>';
  h += '<section class="cd tblc rkw"><div class="hd"><div><h2>Rincian per kelurahan</h2><p class="mu sm">Untuk pemeriksaan Anda; ikut di Excel sebagai lembar kedua.</p></div></div><div class="tw"><table class="tbl"><thead><tr><th>Kelurahan</th><th class="n" style="width:90px">Balita</th><th class="n" style="width:70px">Lansia</th><th class="n" style="width:90px">Poskesdes</th><th class="n" style="width:90px">Penerima</th><th class="n" style="width:160px">Total honor</th></tr></thead><tbody>' +
    Object.keys(pk).map(function (k) { var x = pk[k]; return '<tr><td>' + e(k) + '</td><td class="n">' + x.Balita + '</td><td class="n">' + x.Lansia + '</td><td class="n">' + x.Poskesdes + '</td><td class="n">' + x.n + '</td><td class="n">' + rp(x.jml) + '</td></tr>'; }).join('') +
    '<tr class="hjml"><td>Jumlah</td><td class="n">' + t.j.Balita.n + '</td><td class="n">' + t.j.Lansia.n + '</td><td class="n">' + t.j.Poskesdes.n + '</td><td class="n">' + t.n + '</td><td class="n">' + rp(t.bruto) + '</td></tr></tbody></table></div></section>';
  if (!kunci()) h += '<div class="acts"><span class="mu sm" style="flex:1">Pemeriksaan otomatis: total rekap = total daftar bayar (' + rp(t.bruto) + ') ' + ic('check', 'ik') + '</span>' + (s.rekap ? '<span class="pl g">Rekap selesai ' + tglId(new Date(s.rekap)) + '</span>' : '<button class="bt pri" type="button" data-hx="rekapok">' + ic('check') + ' Tandai rekap selesai</button>') + '</div>';
  return h;
}

/* ---------- Kwitansi ---------- */
function kwData() {
  var c = H.d.cfg.kw, k = Object.assign({}, H.per.kw || {}), f = $('kwTgl') ? kwDariForm() : null, bl = H.per.bulan, th = String(H.per.bulan[0]).slice(0, 4);
  if (f) Object.keys(f).forEach(function (x) { if (f[x]) k[x] = f[x]; });
  var blTeks = bl.length === 1 ? 'Bulan ' + BLN[+bl[0].slice(5) - 1] : 'Bulan ' + BLN[+bl[0].slice(5) - 1] + ' s.d. ' + BLN[+bl[bl.length - 1].slice(5) - 1];
  return {
    tgl: k.tgl || tglId(), nomor: k.nomor || '', dari: k.dari || c.dari, penerima: k.penerima || c.penerima, sumber: k.sumber || c.sumber, tahun: k.tahun || c.tahunAnggaran || th,
    untuk: k.untuk || ('Belanja Jasa Kader Posyandu Balita, Posyandu Lansia, dan Kader Poskesdes di 5 (Lima) Kelurahan se-Kecamatan Palu Utara ' + blTeks + ' T.A ' + th + '.')
  };
}
function vKwitansi() {
  var k = kwData(), t = total(), s = st(), ro = kunci() ? ' readonly' : '';
  var fl = function (id, lbl, val, hint, ta) { return '<div class="fl"><label for="' + id + '">' + lbl + '</label>' + (ta ? '<textarea class="in" id="' + id + '"' + ro + '>' + e(val) + '</textarea>' : '<input class="in" id="' + id + '" value="' + e(val) + '"' + ro + '>') + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>'; };
  return '<div class="g2"><section class="cd"><div class="hd"><h2>Isian kwitansi</h2></div>' +
    '<div class="fl"><label>Jumlah uang (dari rekap)</label><div class="in" style="background:var(--navys);color:var(--navyt);font-weight:700">' + ic('lock') + '&nbsp;' + rp(t.bruto) + '</div><p class="hint">' + e(terbilang(t.bruto)) + '. Tidak bisa diketik beda dari rekap.</p></div>' +
    '<div class="g2f" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">' + fl('kwTgl', 'Tanggal', k.tgl) + fl('kwNo', 'Nomor kwitansi (boleh kosong)', k.nomor) + '</div>' +
    fl('kwDari', 'Sudah terima dari', k.dari) + fl('kwUntuk', 'Untuk pembayaran', k.untuk, 'Nama bulan diisi otomatis dari periode.', true) +
    '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">' + fl('kwTerima', 'Yang menerima', k.penerima) + fl('kwSumber', 'Sumber dana', k.sumber) + fl('kwTahun', 'Tahun', k.tahun) + '</div>' +
    '<p class="hint">Kode rekening, program, kegiatan, sub kegiatan, dan penandatangan diambil dari <a href="#" data-hx="atur">Pengaturan honor</a>.</p>' +
    '<div class="acts" style="margin-top:12px"><button class="bt out sm" type="button" data-hx="pdfkw">' + ic('eye') + ' Unduh PDF</button>' + (kunci() ? '' : '<button class="bt pri sm" type="button" data-hx="kwok">' + ic('check') + (s.kw ? ' Simpan perubahan' : ' Simpan kwitansi') + '</button>') + (s.kw ? '<span class="pl g">Tersimpan ' + tglId(new Date(s.kw)) + '</span>' : '') + '</div></section>' +
    '<section class="cd"><div class="hd"><h2>Ringkas</h2></div><div class="kvl"><span>Sudah terima dari</span><b>' + e(k.dari) + '</b></div><div class="kvl"><span>Uang sebesar</span><b>' + rp(t.bruto) + '</b></div><div class="kvl"><span>Terbilang</span><b>' + e(terbilang(t.bruto)) + '</b></div><div class="kvl"><span>Periode</span><b>' + e(H.per.label) + '</b></div>' +
    '<div class="kvl"><span>PPTK</span><b>' + e(H.d.cfg.ttd.pptk.nama || 'Belum diisi (isi di Pengaturan honor)') + '</b></div><div class="kvl"><span>Bendahara</span><b>' + e(H.d.cfg.ttd.bendahara.nama || 'Belum diisi (isi di Pengaturan honor)') + '</b></div><div class="kvl"><span>Camat</span><b>' + e(H.d.cfg.ttd.camat.nama || 'Belum diisi (isi di Pengaturan honor)') + '</b></div></section></div>';
}
function kwDariForm() {
  var v = function (id) { var x = $(id); return x ? x.value.trim() : ''; };
  return { tgl: v('kwTgl'), nomor: v('kwNo'), dari: v('kwDari'), untuk: v('kwUntuk'), penerima: v('kwTerima'), sumber: v('kwSumber'), tahun: v('kwTahun') };
}

/* ---------- Cache SK: diambil sekali, disimpan di memori dan di Chrome; SK diganti = otomatis diambil ulang ---------- */
var SKM = {}, SKP = {};
function skKunci(j) { var m = (H.d && H.d.sk || {})[j]; return m ? [m.id, m.tgl, m.ukuran].join('|') : ''; }
function skDb() {
  return new Promise(function (res) {
    try { var rq = indexedDB.open('pantau-sk', 1); rq.onupgradeneeded = function () { rq.result.createObjectStore('sk'); }; rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { res(null); }; } catch (x) { res(null); }
  });
}
function skIdb(j, tulis) {
  return skDb().then(function (db) {
    if (!db) return null;
    return new Promise(function (res) {
      try { var tx = db.transaction('sk', tulis ? 'readwrite' : 'readonly'), os = tx.objectStore('sk'), r = tulis ? os.put(tulis, j) : os.get(j); tx.oncomplete = function () { res(tulis ? true : (r.result || null)); }; tx.onerror = tx.onabort = function () { res(null); }; } catch (x) { res(null); }
    });
  });
}
function skAmbil(j) {
  var k = skKunci(j); if (!k) return Promise.reject(new Error('SK ' + j + ' belum diunggah'));
  if (SKM[j] && SKM[j].k === k) return Promise.resolve(SKM[j].b);
  if (SKP[j] && SKP[j].k === k) return SKP[j].p;
  var p = skIdb(j).then(function (c) {
    if (c && c.k === k && c.b) { SKM[j] = c; return c.b; }
    return ambil('sk', { jenis: j }).then(function (r) {
      var bin = atob(r.b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      SKM[j] = { k: k, b: u }; skIdb(j, { k: k, b: u }); return u;
    });
  });
  SKP[j] = { k: k, p: p }; p.catch(function () { if (SKP[j] && SKP[j].p === p) delete SKP[j]; });
  return p;
}
function skHangatkan() { var sk = (H.d && H.d.sk) || {}; JENIS.forEach(function (j) { if (sk[j]) skAmbil(j).catch(function () {}); }); }

/* ---------- Berkas ---------- */
function vBerkas() {
  setTimeout(skHangatkan, 600);
  var s = st(), t = total(), sk = H.d.sk || {}, c = H.per.cek || {}, h = '';
  var adaJ = JENIS.filter(function (j) { return t.j[j].n; });
  var skTeks = adaJ.map(function (j) { return (sk[j] ? ic('check', 'ik') : ic('x', 'ik')) + 'SK ' + JN_PANJANG[j]; }).join(' · ');
  var item = function (no, judul, ket, kc, aksi) {
    return '<div class="bk"><span class="no">' + no + '</span><div class="tx"><b>' + judul + '</b><small>' + ket + '</small></div>' + aksi + (s.berkas || kunci() ? '' : '<label class="ck"><input type="checkbox" data-hcek="' + kc + '"' + (c[kc] ? ' checked' : '') + '>Sudah</label>') + '</div>';
  };
  h += '<section class="cd"><div class="hd"><h2>Urutan berkas pengajuan</h2><div class="sp"></div>' + (s.berkas ? '<span class="pl g">Lengkap ' + tglId(new Date(s.berkas)) + '</span>' : '<span class="pl a">Centang setiap berkas yang sudah siap</span>') + '</div>' +
    item(1, 'Kwitansi', 'Dibuat ' + (s.kw ? tglId(new Date(s.kw)) : '') + ' · ' + rp(t.bruto), 'kwitansi', '<button class="bt out sm" type="button" data-hx="pdfkw">PDF</button>') +
    item(2, 'Rekapitulasi honor', 'Total ' + rp(t.bruto) + ' · sama dengan kwitansi ' + ic('check', 'ik'), 'rekap', '<button class="bt out sm" type="button" data-hx="pdfrk">PDF</button>') +
    item(3, 'Daftar bayar yang sudah ditandatangani', 'Kertas asli bertanda tangan ' + t.n + ' kader (tidak perlu scan). Tanda tangan dikonfirmasi ' + (s.ttd ? tglId(new Date(s.ttd)) : '') + '.', 'daftar', '') +
    item(4, 'SK sebagai dasar acuan', skTeks + '. Isi SK tidak diubah.', 'sk', adaJ.filter(function (j) { return !sk[j]; }).map(function (j) { return '<label class="bt out sm">Unggah SK ' + j + '<input type="file" accept="application/pdf" data-hsk="' + j + '" hidden></label>'; }).join(''));
  h += '<div class="acts" style="margin-top:14px"><span class="mu sm" style="flex:1">Berkas gabungan berisi Kwitansi → Rekap → halaman penanda “sisipkan Daftar Bayar bertanda tangan di sini” → SK.</span><button class="bt out sm" type="button" data-hx="pdfberkas">' + ic('dl') + ' Unduh berkas gabungan (PDF)</button><button class="bt ' + (s.berkas ? 'pri' : 'out') + ' sm" type="button" data-hx="gabung">Gabung PDF untuk SIPD</button><button class="bt out sm" type="button" data-hx="arsip">' + ic('folder', 'ik') + 'Arsip SIPD · <span data-arsipn>…</span></button>' +
    (!s.berkas && !kunci() ? '<button class="bt pri sm" type="button" data-hx="berkasok">' + ic('check') + ' Tandai berkas lengkap</button>' : '') + '</div></section>';
  h += '<div class="g2"><section class="cd"><div class="hd"><h2>Setor ke DPPKAD</h2></div>' + (s.setor ? '<p><span class="pl g">Disetor ' + e(s.setorTgl || tglId(new Date(s.setor))) + '</span></p>' : '<p class="mu sm">Tandai setelah berkas Anda bawa dan setor ke DPPKAD.</p>' + (s.berkas && !kunci() ? '<button class="bt pri sm" type="button" data-hx="setor">Tandai sudah disetor…</button>' : '')) + '</section>' +
    '<section class="cd"><div class="hd"><h2>Dana masuk rekening kantor</h2></div>' + (s.dana ? '<p><span class="pl g">' + rp(s.danaJml) + ' · ' + e(s.danaTgl || tglId(new Date(s.dana))) + '</span></p>' + (s.danaJml !== t.bruto ? '<div class="info w">' + ic('alert') + 'Berbeda dari pengajuan ' + rp(t.bruto) + '.</div>' : '') : '<p class="mu sm">Setelah pengajuan disetujui dan dana masuk, catat jumlah dan tanggalnya.</p>' + (s.setor && !kunci() ? '<button class="bt pri sm" type="button" data-hx="dana">Catat dana masuk…</button>' : '')) + '</section></div>';
  isiJumlahArsip();
  return h;
}

/* ---------- Potongan ---------- */
function vPotongan() {
  var P = H.per.potongan || [], t = total(), s = st(), T = P.filter(isTer), Q = P.filter(function (p) { return !isTer(p); }), h = '';
  var jml = function (a) { return a.reduce(function (x, p) { return x + p.nom; }, 0); }, nk = function (a) { var o = {}; a.forEach(function (p) { o[p.k] = 1; }); return Object.keys(o).length; };
  var bisa = !kunci() && !s.pot && !s.serah, rOf = function (k) { return H.per.penerima.filter(function (x) { return x.k === k; })[0] || {}; };
  h += '<div class="kp4"><div class="kp"><span>Honor diteruskan</span><b>' + T.length + ' kader</b><small>' + rp(jml(T)) + ' lewat rekening perantara</small></div><div class="kp"><span>Potongan</span><b>' + nk(Q) + ' kader</b><small>' + rp(jml(Q)) + ' · ' + Q.length + ' potongan</small></div><div class="kp"><span>Honor bersih ke kader</span><b>' + rp(t.bruto - t.pot) + '</b><small>' + ang(t.bruto) + ' − ' + ang(t.pot) + '</small></div><div class="kp"><span>Dana masuk</span><b>' + rp(s.danaJml) + '</b><small>' + e(s.danaTgl || '') + '</small></div></div>';
  if (bisa && laluAda()) h += '<div class="acts" style="margin:0 0 10px"><span class="mu sm" style="flex:1">Bulan ini sama seperti bulan lalu? Salin honor diteruskan dan potongan sekaligus, lalu periksa.</span><button class="bt out sm" type="button" data-hx="potsalin">' + ic('copy') + ' Salin dari ' + e(laluLabel()) + '</button></div>';
  h += '<section class="cd tblc"><div class="hd"><div><h2>Honor diteruskan lewat rekening perantara</h2><p class="mu sm">Kader pengganti (SK belum diubah) dan kader dengan rekening bermasalah. Honor tetap milik orang yang bekerja.</p></div><div class="sp"></div>' + (bisa ? '<button class="bt pri sm" type="button" data-hx="terbaru">' + ic('plus') + ' Tambah</button>' : '') + '</div>' +
    (T.length ? '<div class="tw"><table class="tbl"><thead><tr><th>Kader di SK</th><th>Alasan</th><th>Penerima akhir</th><th>Rekening perantara</th><th class="n">Honor diteruskan</th><th></th></tr></thead><tbody>' + T.map(function (p) {
      var r = rOf(p.k), a = akhirOf(p, r), sendiri = !pengTer(p) && sama(a.nama, r.nama || p.nama);
      return '<tr><td><b>' + e(p.nama) + '</b><br><small class="mu">' + e((r.pos || '') + ' · ' + (r.jenis || '')) + '</small></td><td>' + e(alasanTer(p)) + (p.tipe && p.ket && p.ket !== p.jenis ? '<br><small class="mu">' + e(p.ket) + '</small>' : '') + '</td><td><b>' + e(a.nama || 'Belum diisi') + (sendiri ? ' (kader sendiri)' : '') + '</b><br><small class="mu">' + (a.no ? e(bankRapi(a.bank) + ' · ' + a.no) : 'Rekening tidak dicatat') + '</small></td><td>' + e(p.ke.nama) + '<br><small class="mu">' + e(bankRapi(p.ke.bank) + ' · ' + p.ke.no) + '</small></td><td class="n">' + rp(p.nom) + '</td><td class="ac">' + (bisa ? '<button class="ib s" type="button" data-hpot="' + e(p.id) + '" aria-label="Ubah">' + ic('edit') + '</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="kosong">Tidak ada honor yang diteruskan pada periode ini.</div>') + '</section>';
  h += '<section class="cd tblc"><div class="hd"><div><h2>Potongan</h2><p class="mu sm">Pinjaman, cicilan, iuran. Uang keluar dari honor kader.</p></div><div class="sp"></div>' + (bisa ? '<button class="bt pri sm" type="button" data-hx="potbaru">' + ic('plus') + ' Tambah potongan</button>' : '') + '</div>' +
    (Q.length ? '<div class="tw"><table class="tbl"><thead><tr><th>Kader</th><th>Jenis</th><th>Keterangan</th><th>Tujuan</th><th class="n">Nominal</th><th class="n">Honor bersih</th><th></th></tr></thead><tbody>' + Q.map(function (p) {
      var r = rOf(p.k);
      return '<tr><td><b>' + e(p.nama) + '</b><br><small class="mu">' + e((r.pos || '') + ' · ' + (r.jenis || '')) + '</small></td><td>' + e(p.jenis) + '</td><td>' + e(ketBersih(p.ket)) + '</td><td>' + (p.tujuan === 'tunai' ? 'Tunai ke ' + e(p.ke.nama) : 'Transfer ke ' + e(p.ke.nama) + '<br><small class="mu">' + e(bankRapi(p.ke.bank) + ' · ' + p.ke.no) + '</small>') + '</td><td class="n">' + rp(p.nom) + '</td><td class="n">' + rp(bruto(r) - potSum(p.k)) + '</td><td class="ac">' + (bisa ? '<button class="ib s" type="button" data-hpot="' + e(p.id) + '" aria-label="Ubah potongan">' + ic('edit') + '</button>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="kosong">Belum ada potongan.</div>') +
    '<p class="hint" style="padding:0 4px">Total potongan dan honor diteruskan untuk satu kader tidak boleh melebihi honornya. Setiap perubahan tercatat di Riwayat.</p></section>';
  if (!kunci()) h += '<div class="acts"><span class="mu sm" style="flex:1">Honor diteruskan dan potongan ikut tertulis lengkap di Daftar Transfer untuk bendahara.</span>' + (s.pot ? '<span class="pl g">Potongan selesai dicatat</span>' : '<button class="bt pri" type="button" data-hx="potok">' + ic('check') + (P.length ? ' Tandai potongan selesai' : ' Tidak ada potongan, tandai selesai') + '</button>') + '</div>';
  return h;
}
/* ---------- Setelah Payroll ---------- */
/* Muncul hanya bila periode punya honor diteruskan. Penandaan dibuka setelah daftar transfer diserahkan ke bendahara. */
function vSetelah() {
  var s = st(), T = terList(), sd = T.filter(function (p) { return p.fw; }), bl = T.filter(function (p) { return !p.fw; }), buka = !!(s.serah || s.selesai), h = '';
  var jm = function (a) { return a.reduce(function (x, p) { return x + p.nom; }, 0); }, rOf = function (k) { return H.per.penerima.filter(function (x) { return x.k === k; })[0] || {}; };
  var pr = {}; T.forEach(function (p) { pr[p.ke.nama + ', ' + bankRapi(p.ke.bank) + ' ' + p.ke.no] = 1; });
  h += '<div class="kp4"><div class="kp"><span>Honor yang diteruskan</span><b>' + T.length + ' kader</b><small>' + rp(jm(T)) + ' masuk ke rekening perantara</small></div><div class="kp"><span>Sudah diteruskan</span><b style="color:var(--g)">' + sd.length + ' dari ' + T.length + '</b><small>' + rp(jm(sd)) + '</small></div><div class="kp"><span>Belum diteruskan</span><b style="color:' + (bl.length ? 'var(--a)' : 'inherit') + '">' + bl.length + '</b><small>' + rp(jm(bl)) + '</small></div></div>';
  if (!buka) h += '<div class="info">' + ic('alert') + '<span>Penandaan dibuka setelah daftar transfer ditandai sudah diserahkan ke bendahara. Saat ini semua baris menunggu pembayaran.</span></div>';
  h += '<section class="cd tblc"><div class="hd"><div><h2>Penerusan honor setelah payroll</h2><p class="mu sm">Honor ini masuk ke rekening perantara (' + e(Object.keys(pr).join('; ')) + '). Tandai setiap baris setelah uangnya Anda teruskan.</p></div>' + (buka ? '<div class="sp"></div><button class="bt out sm" type="button" data-hx="pdfbf">' + ic('dl') + ' Unduh PDF bukti</button>' : '') + '</div>' +
    '<div class="tw"><table class="tbl"><thead><tr><th>Kader di SK</th><th>Alasan</th><th>Penerima akhir</th><th class="n">Honor</th><th>Status</th><th></th></tr></thead><tbody>' + T.map(function (p) {
      var r = rOf(p.k), a = akhirOf(p, r), sendiri = !pengTer(p) && sama(a.nama, r.nama || p.nama);
      var stt = !buka ? '<span class="pl">Menunggu pembayaran</span>' : p.fw ? '<span class="pl g">Sudah diteruskan</span><br><small class="mu">' + e(tglIso(p.fw.tgl)) + ' · ' + (p.fw.bukti ? 'bukti ada' : 'tanpa bukti') + srcTeks(p.fw) + '</small>' : '<span class="pl a">Belum diteruskan</span>';
      var tb = !buka ? '' : p.fw ? '<button class="bt out sm" type="button" data-hfwl="' + e(p.id) + '">Lihat</button>' : '<button class="bt pri sm" type="button" data-hfw="' + e(p.id) + '">Tandai diteruskan</button>';
      return '<tr><td><b>' + e(p.nama) + '</b><br><small class="mu">' + e((r.pos || '') + ' · ' + (r.jenis || '')) + '</small></td><td>' + e(alasanTer(p)) + '</td><td><b>' + e(a.nama || '-') + (sendiri ? ' (kader sendiri)' : '') + '</b><br><small class="mu">' + (a.no ? e(bankRapi(a.bank) + ' · ' + a.no) : 'Rekening tidak dicatat') + '</small></td><td class="n">' + rp(p.nom) + '</td><td>' + stt + '</td><td class="ac">' + tb + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="hint" style="padding:0 4px">Setiap penandaan tercatat di Riwayat. Bukti transfer disimpan di Drive (folder Bukti Penerusan Honor) dan tidak dibagikan.</p></section>';
  return h;
}
function tglIso(t) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || '')); return m ? tglId(new Date(+m[1], +m[2] - 1, +m[3])) : String(t || ''); }
function isoHariIni() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
/* Foto bukti dikecilkan (sisi terpanjang 1600 px, JPEG) supaya cepat terkirim. PDF dikirim apa adanya, maksimal 3 MB. */
function siapBukti(f) {
  return new Promise(function (ok, no) {
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      if (f.size > 3 * 1048576) return no(new Error('PDF bukti maksimal 3 MB'));
      var rd = new FileReader(); rd.onload = function () { ok({ mime: 'application/pdf', data: String(rd.result).split(',')[1] }); }; rd.onerror = function () { no(new Error('Berkas tidak terbaca')); }; rd.readAsDataURL(f); return;
    }
    if (!/^image\//.test(f.type)) return no(new Error('Bukti harus foto atau PDF'));
    var u = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      var sk = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * sk); c.height = Math.round(im.height * sk);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      ok({ mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.78).split(',')[1] });
    };
    im.onerror = function () { URL.revokeObjectURL(u); no(new Error('Foto tidak bisa dibaca. Coba JPG atau PNG.')); };
    im.src = u;
  });
}
function mFw(id) {
  var p = (H.per.potongan || []).filter(function (x) { return x.id === id; })[0]; if (!p) return;
  if (!(H.d.hv >= 2)) { alert(PESAN_GS); return; }
  var r = H.per.penerima.filter(function (x) { return x.k === p.k; })[0], a = akhirOf(p, r), hi = isoHariIni(), f0 = p.fw || {};
  modal('Tandai sudah diteruskan', '<div class="calc"><div><span><b>' + e(p.nama) + '</b> (kader di SK) → <b>' + e(a.nama || '-') + '</b> (penerima akhir)</span></div><div class="mu"><span>' + rp(p.nom) + (a.no ? ' · ' + e(bankRapi(a.bank) + ' ' + a.no) : '') + '</span></div></div>' +
    '<div class="g2f" style="margin-top:12px"><div class="fl"><label for="fwT">Tanggal diteruskan</label><input class="in" type="date" id="fwT" value="' + e(f0.tgl || hi) + '" max="' + hi + '"></div><div class="fl"><label for="fwN">Nominal diteruskan</label><input class="in" id="fwN" inputmode="numeric" value="' + ang(f0.nom || p.nom).replace(/,/g, '.') + '"></div></div>' +
    '<div class="fl"><label for="fwB">Bukti transfer (bila ada)</label><input class="in" type="file" id="fwB" accept="image/*,application/pdf"><p class="hint">' + (f0.bukti ? 'Bukti sudah ada. Pilih berkas baru hanya bila ingin menggantinya. ' : '') + 'Foto atau tangkapan layar, dikecilkan otomatis.</p></div>' +
    '<div class="fl"><label for="fwK">Catatan (bila perlu)</label><input class="in" id="fwK" value="' + e(f0.ket || '') + '" placeholder="Misalnya: diterima langsung oleh yang bersangkutan"></div>', 'Simpan, sudah diteruskan', async function (w) {
      var tgl = nilai(w, '#fwT'), nom = angkaDari(nilai(w, '#fwN')), fl = w.querySelector('#fwB').files[0], b = null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Isi tanggal diteruskan');
      if (!(nom > 0)) throw new Error('Isi nominal diteruskan');
      if (fl) b = await siapBukti(fl);
      return kirim({ op: 'potfw', pid: p.id, tgl: tgl, nom: nom, ket: nilai(w, '#fwK'), bukti: b ? b.data : '', mime: b ? b.mime : '' }, 'Dicatat sudah diteruskan.');
    });
}
function mLihatFw(id) {
  var p = (H.per.potongan || []).filter(function (x) { return x.id === id; })[0]; if (!p || !p.fw) return;
  var r = H.per.penerima.filter(function (x) { return x.k === p.k; })[0], a = akhirOf(p, r), f = p.fw;
  var w = modal('Sudah diteruskan', '<div class="calc"><div><span>Kader di SK</span><b>' + e(p.nama) + '</b></div><div><span>Penerima akhir</span><b>' + e(a.nama || '-') + '</b></div><div><span>Tanggal diteruskan</span><b>' + e(tglIso(f.tgl)) + '</b></div>' + (f.src === 'hp' || f.src === 'telegram' ? '<div><span>Dicatat lewat</span><b>' + (f.src === 'hp' ? 'HP' : 'Telegram') + '</b></div>' : '') + '<div><span>Nominal</span><b>' + rp(f.nom) + '</b></div>' + (f.ket ? '<div><span>Catatan</span><b>' + e(f.ket) + '</b></div>' : '') + '<div class="mu"><span>Dicatat oleh</span><span>' + e(f.oleh || '') + '</span></div></div>' +
    '<div data-bk style="margin-top:12px">' + (f.bukti ? '<p class="mu sm">Memuat bukti…</p>' : '<p class="mu sm">Tanpa bukti transfer.</p>') + '</div>' +
    '<p style="margin:10px 0 0"><a href="#" data-fwbatal style="color:var(--r)">Batalkan tanda sudah diteruskan</a></p>', 'Ubah', function () { setTimeout(function () { mFw(id); }, 50); });
  if (f.bukti) ambil('bukti', { per: H.per.id, pid: id }).then(function (x) {
    var bk = w.querySelector('[data-bk]'); if (!bk) return;
    if (/^image\//.test(x.mime)) bk.innerHTML = '<img alt="Bukti transfer" style="max-width:100%;border:1px solid var(--line);border-radius:8px" src="data:' + e(x.mime) + ';base64,' + x.b64 + '">';
    else { var bl = new Blob([Uint8Array.from(atob(x.b64), function (c) { return c.charCodeAt(0); })], { type: 'application/pdf' }); bk.innerHTML = '<a class="bt out sm" target="_blank" rel="noopener" href="' + URL.createObjectURL(bl) + '">Buka bukti (PDF)</a>'; }
  }).catch(function (er) { var bk = w.querySelector('[data-bk]'); if (bk) bk.innerHTML = '<p class="st bad">Bukti gagal dimuat: ' + e(er.message || er) + '</p>'; });
  w.querySelector('[data-fwbatal]').onclick = async function (ev) { ev.preventDefault(); if (!(await tanya('Batalkan tanda sudah diteruskan untuk ' + p.nama + '? Bukti yang tersimpan ikut dihapus.'))) return; PX.tutupModal(); kirim({ op: 'potfw', pid: id, batal: 1 }, 'Tanda dibatalkan.').catch(gagal); };
}

/* ---------- HP dan Telegram: sambungkan HP dan bot untuk bukti penerusan ---------- */
function srcTeks(f) { return f && f.src === 'hp' ? ' · lewat HP' : f && f.src === 'telegram' ? ' · lewat Telegram' : ''; }
function muatQR() {
  if (window.qrcode) return Promise.resolve();
  return new Promise(function (ok, no) {
    var sc = document.querySelector('script[src^="pantau-v2.js"]'), v = sc ? ((sc.getAttribute('src').match(/[?&]v=([^&]+)/) || [])[1] || '') : '';
    var s = document.createElement('script'); s.src = 'qr.js' + (v ? '?v=' + v : ''); s.onload = function () { ok(); }; s.onerror = function () { no(new Error('Kode QR gagal dimuat')); }; document.head.appendChild(s);
  });
}
function qrSvg(teks) { var q = window.qrcode(0, 'M'); q.addData(teks); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
function jam(ms) { var d = new Date(ms); return String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); }
function pakaiTeks(ms) { if (!ms) return 'belum pernah dipakai'; var d = new Date(ms); return 'terakhir dipakai ' + tglId(d) + ' pukul ' + jam(ms); }
function mHP() {
  if (!(H.d && H.d.hv >= 3)) { alert(PESAN_GS); return; }
  var w = document.createElement('div'); w.className = 'v2m hpm';
  PX.bukaModal('HP dan Telegram', w);
  var S = { hp: [], tg: {}, kHp: null, kTg: null, cek: null, msg: '', bad: false, sibuk: false, muat: true };
  var base = new URL('bukti.html', location.href).href;
  function pesan(t, bad) { S.msg = t || ''; S.bad = !!bad; }
  function lukis() {
    var h = '';
    if (S.msg) h += '<p class="st' + (S.bad ? ' bad' : '') + '" role="' + (S.bad ? 'alert' : 'status') + '">' + e(S.msg) + '</p>';
    if (S.muat) { w.innerHTML = '<p class="mu">Memuat…</p>'; return; }
    /* --- HP --- */
    h += '<section class="hps"><h3>iPhone: halaman Bukti Penerusan</h3><p class="mu sm">HP hanya bisa menandai penerusan dan mengirim foto bukti. NIK tidak tampil dan nomor rekening hanya 4 angka terakhir. Satu kode sambung berlaku 10 menit dan hanya sekali pakai.</p>';
    if (S.kHp) {
      h += '<div class="hpk"><div class="hpq" data-qr="hp" aria-label="Kode QR untuk menyambungkan HP"></div><div><span class="mu sm">Kode sambung</span><b class="hpc">' + e(S.kHp.kode) + '</b><small class="mu">Berlaku sampai pukul ' + jam(S.kHp.sampai) + '</small>' +
        '<p class="sm" style="margin:8px 0 0">Buka kamera iPhone, arahkan ke kode QR, lalu ikuti petunjuk di layar HP. Atau buka <b>' + e(base.replace(/^https?:\/\//, '')) + '</b> lalu ketik kodenya.</p></div></div>';
    }
    h += '<div class="acts"><button class="bt pri sm" type="button" data-hp="kode"' + (S.sibuk ? ' disabled' : '') + '>' + ic('plus') + (S.kHp ? ' Buat kode baru' : ' Buat kode sambung HP') + '</button></div>';
    h += S.hp.length ? '<ul class="hpl">' + S.hp.map(function (x) {
      return '<li><div><b>' + e(x.nama) + '</b><small class="mu">Disambung ' + tglId(new Date(x.buat)) + ', ' + pakaiTeks(x.pakai) + '</small></div><button class="bt out sm" type="button" data-hp="cabut" data-id="' + e(x.id) + '">Putuskan</button></li>';
    }).join('') + '</ul>' : '<p class="mu sm">Belum ada HP yang tersambung.</p>';
    h += '</section>';
    /* --- Telegram --- */
    var t = S.tg;
    h += '<section class="hps"><h3>Telegram: bot penerima bukti</h3>';
    if (!t.token) {
      h += '<p class="mu sm">Langkah satu kali: buka Telegram, cari <b>@BotFather</b>, kirim <b>/newbot</b>, beri nama, lalu salin kunci yang diberikan (bentuknya angka, titik dua, lalu huruf acak). Tempel di bawah. Kunci disimpan di server dan tidak pernah ditampilkan kembali.</p>' +
        '<div class="fl"><label for="hpKunci">Kunci bot dari BotFather</label><input class="in" id="hpKunci" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text"></div>' +
        '<div class="acts"><button class="bt pri sm" type="button" data-hp="kunci"' + (S.sibuk ? ' disabled' : '') + '>Simpan kunci</button></div>';
    } else {
      var cek = S.cek;
      h += '<div class="kvl"><span>Bot</span><b>@' + e(t.bot || '-') + '</b></div>' +
        '<div class="kvl"><span>Akun Telegram Paduka</span><b>' + (t.tersambung ? e(t.nama || 'tersambung') : 'belum disambungkan') + '</b></div>' +
        '<div class="kvl"><span>Alamat bot di Telegram</span><b>' + (!cek ? 'belum diperiksa' : cek.cocok ? 'terpasang' : cek.terpasang ? 'terpasang tetapi berbeda, pasang ulang' : 'belum dipasang') + '</b></div>' +
        (cek && cek.galatTerakhir ? '<p class="st bad">Telegram melaporkan: ' + e(cek.galatTerakhir) + '</p>' : '') +
        (t.galat ? '<p class="st bad">Galat terakhir di server: ' + e(t.galat) + '</p>' : '') +
        '<div class="kvl"><span>Mode coba</span><b>' + (t.coba ? 'HIDUP: bukti dibaca tetapi belum disimpan' : 'MATI: bukti yang cocok langsung disimpan') + '</b></div>' +
        '<div class="acts"><button class="bt ' + (cek && cek.cocok ? 'out' : 'pri') + ' sm" type="button" data-hp="pasang"' + (S.sibuk ? ' disabled' : '') + '>' + (cek && cek.cocok ? 'Pasang ulang bot' : 'Pasang bot') + '</button>' +
        '<button class="bt out sm" type="button" data-hp="periksa"' + (S.sibuk ? ' disabled' : '') + '>Periksa</button>' +
        '<button class="bt out sm" type="button" data-hp="coba"' + (S.sibuk ? ' disabled' : '') + '>' + (t.coba ? 'Matikan mode coba' : 'Hidupkan mode coba') + '</button></div>';
      if (S.kTg) {
        var tl = 'https://t.me/' + encodeURIComponent(t.bot) + '?start=' + encodeURIComponent(S.kTg.kode);
        h += '<div class="hpk"><div class="hpq" data-qr="tg" aria-label="Kode QR untuk menyambungkan Telegram"></div><div><span class="mu sm">Kode sambung Telegram</span><b class="hpc">' + e(S.kTg.kode) + '</b><small class="mu">Berlaku sampai pukul ' + jam(S.kTg.sampai) + '</small>' +
          '<p class="sm" style="margin:8px 0 0">Di HP: pindai kode QR lalu tekan <b>Mulai</b>. Atau kirim <b>/sambung ' + e(S.kTg.kode) + '</b> ke @' + e(t.bot) + '.</p><p class="sm" style="margin:6px 0 0"><a href="' + e(tl) + '" target="_blank" rel="noopener">Buka bot di Telegram</a></p></div></div>';
      }
      h += '<div class="acts"><button class="bt pri sm" type="button" data-hp="tgkode"' + (S.sibuk ? ' disabled' : '') + '>' + ic('plus') + (t.tersambung ? ' Sambungkan akun lain' : ' Buat kode sambung Telegram') + '</button>' +
        (t.tersambung ? '<button class="bt out sm" type="button" data-hp="tgputus"' + (S.sibuk ? ' disabled' : '') + '>Putuskan akun</button>' : '') +
        '<button class="bt ghost sm" type="button" data-hp="kunciubah"' + (S.sibuk ? ' disabled' : '') + '>Ganti kunci bot</button></div>';
    }
    h += '<p class="hint">Sekali saja di Apps Script: tambahkan layanan <b>Drive API</b> (menu Layanan, tanda +), lalu jalankan fungsi <b>izinkanBotTelegram</b> dan setujui izinnya. Ini yang membuat bot bisa membaca tulisan pada gambar bukti.</p></section>';
    w.innerHTML = h;
    ['hp', 'tg'].forEach(function (j) {
      var k = j === 'hp' ? S.kHp : S.kTg, el = w.querySelector('[data-qr=' + j + ']'); if (!k || !el) return;
      var teks = j === 'hp' ? base + '?s=' + k.kode : 'https://t.me/' + S.tg.bot + '?start=' + k.kode;
      muatQR().then(function () { el.innerHTML = qrSvg(teks); }).catch(function () { el.textContent = 'Kode QR tidak bisa dibuat. Pakai kode di samping.'; });
    });
  }
  function jalan(op, f, ok) {
    S.sibuk = true; pesan(''); lukis();
    return kirim(Object.assign({ op: op }, f || {}), ok).then(function (r) { S.sibuk = false; return r; }).catch(function (er) { S.sibuk = false; pesan(er.message || String(er), true); lukis(); throw er; });
  }
  function ambilInfo() {
    return ambil('hpinfo').then(function (r) { S.hp = r.hp || []; S.tg = r.tg || {}; S.muat = false; lukis(); if (S.tg.token) periksa(true); })
      .catch(function (er) { S.muat = false; pesan(er.message || String(er), true); lukis(); });
  }
  function periksa(diam) {
    return ambil('tgcek', { url: ARSIP_URL }).then(function (r) { S.cek = r.cek; lukis(); }).catch(function (er) { if (!diam) { pesan(er.message || String(er), true); } lukis(); });
  }
  w.addEventListener('click', async function (ev) {
    var b = ev.target.closest('[data-hp]'); if (!b || S.sibuk) return;
    var a = b.getAttribute('data-hp');
    try {
      if (a === 'kode') { var r = await jalan('hpkode'); S.hp = r.hp || S.hp; S.kHp = { kode: r.kode, sampai: Date.now() + 10 * 60 * 1000 }; lukis(); }
      else if (a === 'cabut') { if (!(await tanya('Putuskan HP ini? HP tersebut tidak bisa lagi mengirim bukti sampai disambungkan ulang dengan kode baru.'))) return; var r2 = await jalan('hpcabut', { hid: b.getAttribute('data-id') }, 'HP diputuskan.'); S.hp = r2.hp || []; lukis(); }
      else if (a === 'kunci') {
        var kn = (w.querySelector('#hpKunci') || {}).value || ''; if (!kn.trim()) { pesan('Tempel kunci bot dulu.', true); lukis(); return; }
        var r3 = await jalan('tgkunci', { kunci: kn.trim() }, 'Kunci bot tersimpan.'); S.tg = r3.tg || S.tg; S.kTg = null; S.cek = null; lukis(); periksa(true);
      }
      else if (a === 'kunciubah') { if (!(await tanya('Ganti kunci bot? Bot lama berhenti dipakai, akun Telegram diputus, dan bot baru harus dipasang ulang.'))) return; S.tg.token = false; S.kTg = null; lukis(); }
      else if (a === 'pasang') { var r4 = await jalan('tgpasang', { url: ARSIP_URL }, 'Bot dipasang.'); S.tg = r4.tg || S.tg; await periksa(); }
      else if (a === 'periksa') { S.sibuk = true; lukis(); await periksa(); S.sibuk = false; lukis(); }
      else if (a === 'coba') { var r5 = await jalan('tgcoba', { hidup: !S.tg.coba }, S.tg.coba ? 'Mode coba dimatikan.' : 'Mode coba dihidupkan.'); S.tg = r5.tg || S.tg; lukis(); }
      else if (a === 'tgkode') { var r6 = await jalan('tgkode'); S.tg = r6.tg || S.tg; S.kTg = { kode: r6.kode, sampai: Date.now() + 10 * 60 * 1000 }; lukis(); }
      else if (a === 'tgputus') { if (!(await tanya('Putuskan akun Telegram Paduka dari bot? Bot berhenti melayani akun itu sampai disambungkan lagi.'))) return; var r7 = await jalan('tgputus', {}, 'Akun Telegram diputuskan.'); S.tg = r7.tg || S.tg; S.kTg = null; lukis(); }
    } catch (er) { /* pesan sudah ditampilkan oleh jalan() */ }
  });
  lukis(); ambilInfo();
}

/* ---------- Daftar Transfer ---------- */
function vTransfer() {
  var t = total(), s = st(), kr = kurangRek(), h = '';
  h += '<div class="kp4"><div class="kp"><span>Honor bruto</span><b>' + rp(t.bruto) + '</b></div><div class="kp"><span>Ditransfer ke kader</span><b>' + rp(t.bruto - t.pot) + '</b></div><div class="kp"><span>Potongan diteruskan</span><b>' + rp(t.pot) + '</b></div><div class="kp"><span>Total dana</span><b>' + rp(t.bruto) + '</b><small>' + (s.danaJml === t.bruto ? '= dana masuk ' + ic('check', 'ik') : 'dana masuk ' + rp(s.danaJml)) + '</small></div></div>';
  if (kr.length) h += '<div class="info w">' + ic('alert') + kr.length + ' kader belum punya nomor rekening; di daftar ditandai “rekening belum ada” supaya bendahara tahu.</div>';
  var beda = st().ttd ? bayar().filter(function (r) { var a = r.rek || {}, b = db()[r.k] || {}; return (a.no || '') !== (b.no || ''); }).length : 0;
  if (beda && !s.serah && !kunci()) h += '<div class="info">' + ic('sync') + '<span style="flex:1">' + beda + ' rekening berubah sejak daftar bayar ditandatangani. Daftar transfer memakai rekening saat tanda tangan.</span><button class="bt out sm" type="button" data-hx="ambilrek">Pakai rekening terbaru</button></div>';
  h += '<section class="cd tblc"><div class="hd"><div><h2>Daftar Transfer Honor untuk Bendahara</h2><p class="mu sm">Satu dokumen: Posyandu Balita, Posyandu Lansia, dan Poskesdes. Honor diteruskan (pink) dan potongan (kuning) tertulis di baris kadernya.</p></div><div class="sp"></div><button class="bt out sm" type="button" data-hx="pdftf">' + ic('eye') + ' Unduh PDF</button><button class="bt out sm" type="button" data-hx="xlstf">' + ic('dl') + ' Excel</button></div>' +
    '<div class="tw"><table class="tbl"><thead><tr><th>Jenis</th><th class="n">Kader</th><th class="n">Honor</th><th class="n">Potongan</th><th class="n">Ditransfer ke kader</th></tr></thead><tbody>' +
    JENIS.filter(function (j) { return t.j[j].n; }).map(function (j) { var g = t.j[j]; return '<tr><td>' + JN_PANJANG[j] + '</td><td class="n">' + g.n + '</td><td class="n">' + rp(g.bruto) + '</td><td class="n">' + rp(g.pot) + '</td><td class="n">' + rp(g.bruto - g.pot) + '</td></tr>'; }).join('') +
    '<tr class="hjml"><td>Jumlah</td><td class="n">' + t.n + '</td><td class="n">' + rp(t.bruto) + '</td><td class="n">' + rp(t.pot) + '</td><td class="n">' + rp(t.bruto - t.pot) + '</td></tr></tbody></table></div></section>';
  if (!kunci()) {
    h += '<div class="acts"><span class="mu sm" style="flex:1">' + (s.serah ? 'Diserahkan ke bendahara ' + e(s.serahTgl || tglId(new Date(s.serah))) + '.' : s.pot ? 'Bawa daftar ini ke bendahara. Transfer dilakukan oleh bendahara.' : 'Tandai potongan selesai dulu di tab Potongan.') + '</span>' +
      (s.pot && !s.serah ? '<button class="bt pri" type="button" data-hx="serah">' + ic('check') + ' Tandai sudah diserahkan ke bendahara</button>' : '') +
      (s.serah ? '<button class="bt pri" type="button" data-hx="selesai">' + ic('lock') + ' Selesaikan dan kunci periode</button>' : '') + '</div>';
  }
  return h;
}

/* ---------- Rekening Kader ---------- */
function daftarRek() {
  var D = db(), seen = {}, out = [];
  calon().forEach(function (c) { seen[c.k] = 1; out.push({ k: c.k, nama: c.nama, pos: c.pos, kel: c.kel, jenis: c.jenis, x: D[c.k] || null }); });
  if (H.per) H.per.penerima.forEach(function (r) { if (!seen[r.k]) { seen[r.k] = 1; out.push({ k: r.k, nama: r.nama, pos: r.pos, kel: r.kel, jenis: r.jenis, x: D[r.k] || null }); } });
  return out;
}
function vRekening() {
  var L = daftarRek(), q = H.rq.toLowerCase(), belum = L.filter(function (r) { return !r.x || !r.x.no || !r.x.nik; }), h = '';
  var F = H.rf === 'belum' ? belum : L;
  if (q) F = F.filter(function (r) { return (r.nama + ' ' + r.pos + ' ' + r.kel).toLowerCase().indexOf(q) >= 0; });
  h += '<section class="cd tblc"><div class="flt" style="flex-wrap:wrap"><div class="seg"><button type="button" data-hrf="semua" class="' + (H.rf !== 'belum' ? 'on' : '') + '">Semua ' + L.length + '</button><button type="button" data-hrf="belum" class="' + (H.rf === 'belum' ? 'on' : '') + '">Belum lengkap ' + belum.length + '</button></div>' +
    '<label class="srch">' + ic('search') + '<input id="hrq" type="search" placeholder="Cari nama…" value="' + e(H.rq) + '" autocomplete="off" aria-label="Cari kader"></label><div class="sp"></div>' +
    '<label class="bt out sm">' + ic('dl') + ' Impor dari Excel<input type="file" accept=".xlsx,.xls" data-himpor hidden></label><button class="bt out sm" type="button" data-hx="xlsrek">' + ic('dl') + ' Unduh Excel (isi lalu impor)</button></div>' +
    '<div class="tw"><table class="tbl"><thead><tr><th>Nama</th><th>Posyandu</th><th>Bank</th><th>No. rekening</th><th>Pemilik rekening</th><th>NIK</th><th>Status</th><th></th></tr></thead><tbody>' +
    F.map(function (r) {
      var x = r.x || {}, lih = H.lihat[r.k];
      return '<tr><td><b>' + e(r.nama) + '</b></td><td>' + e(r.pos) + '<br><small class="mu">' + e(r.jenis + ' · ' + r.kel) + '</small></td><td>' + e(x.bank || '-') + '</td><td>' + (x.no ? '<span class="mono">' + e(lih ? x.no : samar(x.no)) + '</span>' : '<span class="pl r">Belum ada</span>') + '</td><td>' + e(x.pemilik || '-') + '</td><td>' + (x.nik ? '<span class="mono">' + e(lih ? x.nik : samar(x.nik)) + '</span>' : '<span class="pl r">Belum ada</span>') + '</td>' +
        '<td>' + (r.x ? (x.aktif === false ? '<span class="pl n">Tidak aktif</span>' : '<span class="pl g">Aktif</span>') : '<span class="pl n">Belum ada</span>') + '</td><td class="ac">' + (x.no || x.nik ? '<button class="ib s" type="button" data-hlihat="' + e(r.k) + '" aria-label="Lihat nomor lengkap">' + ic('eye') + '</button>' : '') + '<button class="ib s" type="button" data-hrek="' + e(r.k) + '" aria-label="Ubah rekening ' + e(r.nama) + '">' + ic('edit') + '</button></td></tr>';
    }).join('') + '</tbody></table></div><p class="hint" style="padding:0 4px">Data rekening dipakai ulang di setiap periode, disimpan privat di Drive (tidak pernah di GitHub), dan hanya terlihat oleh admin kecamatan. Setiap perubahan nomor tercatat di Riwayat.</p></section>';
  return h;
}

/* ---------- Riwayat ---------- */
function muatRiwayat() {
  H.rw = false;
  ambil('riwayat', { per: H.per ? H.per.id : '' }).then(function (r) { H.rw = r.riwayat || []; gambar(); }).catch(function (er) { H.rw = []; H.err2 = er.message; gambar(); });
}
function vRiwayat() {
  if (!H.rw) return skRiwayat();
  return '<section class="cd"><div class="hd"><h2>Riwayat perubahan</h2><span class="mu sm">Honor ' + e(H.per.label) + ' dan data rekening</span><div class="sp"></div><button class="bt out sm" type="button" data-hx="xlsrw">' + ic('dl') + ' Excel</button></div>' +
    (H.rw.length ? '<ul class="rw">' + H.rw.map(function (x) {
      return '<li><small>' + e(x.w) + '<br>' + e(x.u) + '</small><div>' + e(x.a) + ((x.l || x.b) ? '<br><small>' + (x.l ? '<span class="lama">' + e(x.l) + '</span> ' : '') + (x.b ? '→ <span class="baru">' + e(x.b) + '</span>' : '') + '</small>' : '') + '</div></li>';
    }).join('') + '</ul>' : '<div class="kosong">Belum ada riwayat.</div>') + '<p class="hint">Riwayat tidak bisa dihapus atau diubah dari aplikasi.</p></section>';
}

/* ---------- Semua periode ---------- */
function vSemua() {
  var L = H.d.daftar || [];
  return '<section class="cd tblc"><div class="hd"><h2>Semua periode honor</h2><div class="sp"></div><button class="bt ghost sm" type="button" data-hx="tutupsemua">Kembali</button></div>' +
    (L.length ? '<div class="tw"><table class="tbl"><thead><tr><th>Periode</th><th class="n">Bulan</th><th class="n">Kader</th><th class="n">Total bruto</th><th class="n">Potongan</th><th>Status</th><th></th></tr></thead><tbody>' + L.map(function (x) {
      return '<tr><td><b>Honor ' + e(x.label) + '</b></td><td class="n">' + x.n + (x.n > 1 ? ' (rapel)' : '') + '</td><td class="n">' + x.kader + '</td><td class="n">' + rp(x.bruto) + '</td><td class="n">' + rp(x.pot) + '</td><td>' + pilTahap(x) + '</td><td class="ac"><button class="bt out sm" type="button" data-hper="' + e(x.id) + '">Buka</button>' +
        (x.kunci ? '<button class="bt ghost sm" type="button" data-hbuka="' + e(x.id) + '" data-label="' + e(x.label) + '">Buka kunci</button>' : '') + (x.tahap < 5 && !x.kunci ? '<button class="bt ghost sm" type="button" data-hhapus="' + e(x.id) + '" data-label="' + e(x.label) + '">Hapus</button>' : '<button class="bt ghost sm" type="button" data-hperm="' + e(x.id) + '" data-label="' + e(x.label) + '" style="color:var(--r)">Hapus permanen</button>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="kosong">Belum ada periode.</div>') + '<p class="hint" style="padding:0 4px">Periode yang sudah ditandatangani hanya bisa dihapus lewat "Hapus permanen" (harus mengetik konfirmasi).</p></section>';
}

/* ---------- modal ---------- */
function modal(judul, html, tombol, fn) {
  var w = document.createElement('div'); w.className = 'v2m'; w.innerHTML = html + '<p class="st" data-mst></p><div class="mf"><div class="sp"></div><button class="bt ghost" type="button" data-mx="batal">Batal</button><button class="bt pri" type="button" data-mx="ok">' + e(tombol) + '</button></div>';
  PX.bukaModal(judul, w);
  var st0 = w.querySelector('[data-mst]'), ok = w.querySelector('[data-mx=ok]');
  w.querySelector('[data-mx=batal]').onclick = function () { PX.tutupModal(); };
  ok.onclick = function () {
    st0.className = 'st'; st0.textContent = ''; ok.disabled = true;
    Promise.resolve().then(function () { return fn(w); }).then(function (tutup) { if (tutup !== false) PX.tutupModal(); else { ok.disabled = false; st0.textContent = ''; } })
      .catch(function (er) { ok.disabled = false; st0.className = 'st bad'; st0.textContent = er.message || String(er); });
  };
  return w;
}
function nilai(w, sel) { var x = w.querySelector(sel); return x ? (x.type === 'checkbox' ? x.checked : x.value.trim()) : ''; }
function angkaDari(s) { return parseInt(String(s || '').replace(/[^\d]/g, ''), 10); }

function mBaru() {
  var c = H.d.cfg, now = new Date(), opt = '';
  for (var i = -3; i <= 14; i++) { var d = new Date(now.getFullYear(), now.getMonth() - i, 1), v = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); opt += '<option value="' + v + '"' + (i === 1 ? ' selected' : '') + '>' + blnLabel(v) + '</option>'; }
  var nPos = calon().filter(function (x) { return x.jenis !== 'Poskesdes'; }).length, nPk = calon().filter(function (x) { return x.jenis === 'Poskesdes'; }).length;
  var w = modal('Buat periode honor', '<div class="g2f"><div class="fl"><label for="mbMulai">Bulan mulai</label><select class="in" id="mbMulai">' + opt + '</select></div><div class="fl"><label for="mbN">Jumlah bulan</label><select class="in" id="mbN">' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<option value="' + n + '">' + n + ' bulan' + (n > 1 ? ' (rapel)' : '') + '</option>'; }).join('') + '</select></div></div>' +
    '<label style="display:block;font-size:13px;font-weight:550;margin-bottom:6px">Nominal per kader per bulan</label><div class="g3f">' + JENIS.map(function (j) { return '<div class="fl"><label for="mbNom' + j + '" style="font-weight:400" class="mu">' + JN_PANJANG[j] + '</label><input class="in" id="mbNom' + j + '" inputmode="numeric" value="' + ang(c.nominal[j]).replace(/,/g, '.') + '"></div>'; }).join('') + '</div>' +
    '<div class="kvl"><span>Penerima</span><b>Kader sesuai SK: ' + nPos + ' Balita/Lansia + ' + nPk + ' Poskesdes</b></div><p class="hint">Nama disalin persis seperti di SK ke periode ini. Bulan yang sudah pernah dibayar ditolak (mencegah bayar ganda).</p><div class="calc" data-hit></div>', 'Buat periode', function (w) {
      var nom = {}; JENIS.forEach(function (j) { nom[j] = angkaDari(nilai(w, '#mbNom' + j)); if (!(nom[j] >= 0)) throw new Error('Nominal ' + j + ' tidak valid'); });
      return kirim({ op: 'buat', mulai: nilai(w, '#mbMulai'), n: +nilai(w, '#mbN'), nominal: nom }, 'Periode dibuat.').then(function () { H.tab = 'db'; H.view = ''; gambar(); });
    });
  function hitung() {
    var n = +nilai(w, '#mbN') || 1, m = nilai(w, '#mbMulai'), tot = 0, cnt = 0;
    calon().forEach(function (x) { tot += (angkaDari(nilai(w, '#mbNom' + x.jenis)) || 0) * n; cnt++; });
    var p = m.split('-'), akhir = new Date(+p[0], +p[1] - 1 + n - 1, 1), lbl = n === 1 ? blnLabel(m) : BLN[+p[1] - 1] + ' s.d. ' + BLN[akhir.getMonth()] + ' ' + akhir.getFullYear();
    var bentrok = []; (H.d.daftar || []).forEach(function (x) { (x.bulan || []).forEach(function (b) { for (var i = 0; i < n; i++) { var d = new Date(+p[0], +p[1] - 1 + i, 1); if (b === d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')) bentrok.push(blnLabel(b) + ' sudah dibayar di Honor ' + x.label); } }); });
    w.querySelector('[data-hit]').innerHTML = bentrok.length ? '<div style="color:var(--r)"><b>' + e(bentrok[0]) + '.</b> Periode tidak bisa dibuat.</div>' : '<div><span><b>Honor ' + e(lbl) + '</b> · ' + cnt + ' kader</span><b>' + rp(tot) + '</b></div>';
  }
  w.addEventListener('input', hitung); w.addEventListener('change', hitung); hitung();
}
function mUbah(k) {
  var r = H.per.penerima.filter(function (x) { return x.k === k; })[0]; if (!r) return;
  var s = st();
  modal('Ubah ' + r.nama, (s.ttd ? '<div class="warnb"><b>Daftar bayar sudah ditandatangani.</b> Bila disimpan, Daftar Bayar harus dicetak dan ditandatangani ulang, lalu Rekap dan Kwitansi dibuat ulang.</div>' : '') +
    '<div class="fl"><label for="muNama">Nama (sesuai SK)</label><input class="in" id="muNama" value="' + e(r.nama) + '"></div><div class="g2f"><div class="fl"><label for="muNom">Nominal per bulan</label><input class="in" id="muNom" inputmode="numeric" value="' + ang(r.nominal).replace(/,/g, '.') + '"></div>' +
    '<div class="fl"><label for="muBln">Jumlah bulan</label><select class="in" id="muBln">' + Array.apply(null, { length: H.per.n }).map(function (_, i) { return '<option' + (i + 1 === r.bulan ? ' selected' : '') + '>' + (i + 1) + '</option>'; }).join('') + '</select></div></div>' +
    '<div class="fl"><label for="muAlasan">Alasan perubahan' + (s.ttd ? ' (wajib)' : '') + '</label><input class="in" id="muAlasan"></div>' + (s.ttd ? '<label class="ck"><input type="checkbox" id="muYakin">Saya yakin mengubah data yang sudah ditandatangani</label>' : ''), 'Simpan', async function (w) {
      var u = { nama: nilai(w, '#muNama'), nominal: angkaDari(nilai(w, '#muNom')), bulan: +nilai(w, '#muBln') };
      if (u.nominal !== r.nominal && !(await tanya('Ubah nominal ' + r.nama + ' dari ' + rp(r.nominal) + ' menjadi ' + rp(u.nominal) + ' per bulan?'))) return false;
      if (s.ttd && !nilai(w, '#muYakin')) throw new Error('Centang konfirmasi dulu');
      return kirim({ op: 'baris', k: k, ubah: u, alasan: nilai(w, '#muAlasan'), yakin: !!nilai(w, '#muYakin') }, 'Perubahan disimpan.');
    });
}
function mBayar(k) {
  var r = H.per.penerima.filter(function (x) { return x.k === k; })[0]; if (!r) return;
  var s = st(), jadi = r.bayar === false;
  modal(jadi ? 'Masukkan kembali ' + r.nama + '?' : 'Keluarkan ' + r.nama + ' dari periode ini?', (s.ttd ? '<div class="warnb"><b>Daftar bayar sudah ditandatangani.</b> Dokumen harus dibuat ulang setelah ini.</div>' : '') +
    '<p>' + (jadi ? 'Kader ini akan kembali menerima honor ' + rp(r.nominal * r.bulan) + '.' : 'Kader ini tidak menerima honor pada Honor ' + e(H.per.label) + '. Namanya tetap di SK.') + '</p><div class="fl"><label for="mbAlasan">Alasan (wajib)</label><input class="in" id="mbAlasan"></div>' + (s.ttd ? '<label class="ck"><input type="checkbox" id="mbYakin">Saya yakin</label>' : ''), jadi ? 'Masukkan' : 'Keluarkan', function (w) {
      var a = nilai(w, '#mbAlasan'); if (!a) throw new Error('Tulis alasannya');
      if (s.ttd && !nilai(w, '#mbYakin')) throw new Error('Centang konfirmasi dulu');
      return kirim({ op: 'baris', k: k, ubah: { bayar: jadi, alasan: a }, alasan: a, yakin: !!nilai(w, '#mbYakin') }, 'Disimpan.');
    });
}
function mTambah() {
  var s = st(), pos = {}; calon().forEach(function (c) { pos[c.jenis + '|' + c.pos + '|' + c.kel] = c; });
  modal('Tambah kader ke periode ini', (s.ttd ? '<div class="warnb"><b>Daftar bayar sudah ditandatangani.</b> Dokumen harus dibuat ulang setelah ini.</div>' : '') +
    '<p class="hint" style="margin-top:0">Untuk kader yang belum ada di SK (misalnya SK susulan). Kader yang sudah ada di daftar tidak bisa ditambah dua kali.</p>' +
    '<div class="fl"><label for="mtNama">Nama</label><input class="in" id="mtNama"></div><div class="g2f"><div class="fl"><label for="mtJ">Jenis</label><select class="in" id="mtJ">' + JENIS.map(function (j) { return '<option value="' + j + '"' + (j === H.jn ? ' selected' : '') + '>' + JN_PANJANG[j] + '</option>'; }).join('') + '</select></div>' +
    '<div class="fl"><label for="mtNom">Nominal per bulan</label><input class="in" id="mtNom" inputmode="numeric" value="' + ang(H.per.nominal[H.jn]).replace(/,/g, '.') + '"></div></div>' +
    '<div class="fl"><label for="mtPos">Posyandu / Poskesdes</label><input class="in" id="mtPos" list="mtPosL"><datalist id="mtPosL">' + Object.keys(pos).map(function (k) { var c = pos[k]; return '<option value="' + e(c.pos) + '">' + e(c.jenis + ' · ' + c.kel) + '</option>'; }).join('') + '</datalist></div>' +
    '<div class="fl"><label for="mtKel">Kelurahan</label><select class="in" id="mtKel">' + KEL_H.map(function (k) { return '<option>' + k + '</option>'; }).join('') + '</select></div><div class="fl"><label for="mtAl">Alasan</label><input class="in" id="mtAl"></div>' + (s.ttd ? '<label class="ck"><input type="checkbox" id="mtYakin">Saya yakin</label>' : ''), 'Tambah', function (w) {
      return kirim({ op: 'tambah', nama: nilai(w, '#mtNama'), jenis: nilai(w, '#mtJ'), nominal: angkaDari(nilai(w, '#mtNom')), pos: nilai(w, '#mtPos'), kel: nilai(w, '#mtKel'), alasan: nilai(w, '#mtAl'), yakin: !!nilai(w, '#mtYakin') }, 'Kader ditambahkan.');
    });
}
function mTtd() {
  var t = total(), adaJ = JENIS.filter(function (j) { return t.j[j].n; });
  var w = modal('Tandai daftar bayar sudah ditandatangani?', '<p>Setelah ini <b>Rekap</b>, <b>Kwitansi</b>, dan <b>Berkas Pengajuan</b> terbuka. Nama dan nominal di periode ini dikunci; nomor rekening yang tercetak disimpan sebagai arsip periode.</p>' +
    adaJ.map(function (j) { return '<label class="ck"><input type="checkbox" data-cj="' + j + '">Saya sudah memeriksa tanda tangan <b>&nbsp;' + t.j[j].n + '&nbsp;</b> kader ' + JN_PANJANG[j] + '</label>'; }).join('') +
    '<p class="hint">Tombol baru bisa dipakai setelah semua centang terisi.</p>', 'Ya, sudah ditandatangani', function (w) {
      var cek = {}; adaJ.forEach(function (j) { cek[j] = w.querySelector('[data-cj=' + j + ']').checked; });
      if (adaJ.some(function (j) { return !cek[j]; })) throw new Error('Centang semua pemeriksaan dulu');
      return (st().cetak ? Promise.resolve() : kirim({ op: 'langkah', l: 'cetak' })).then(function () { return kirim({ op: 'langkah', l: 'ttd', cek: cek }, 'Daftar bayar ditandai sudah ditandatangani.'); }).then(function () { H.tab = 'rk'; gambar(); });
    });
  var ok = w.querySelector('[data-mx=ok]'); function cek() { ok.disabled = adaJ.some(function (j) { return !w.querySelector('[data-cj=' + j + ']').checked; }); }
  w.addEventListener('change', cek); cek();
}
function mTgl(judul, isi, tombol, f, ok) {
  modal(judul, isi + '<div class="fl"><label for="mtTgl">Tanggal</label><input class="in" id="mtTgl" value="' + e(tglId()) + '"></div>', tombol, function (w) { f.tgl = nilai(w, '#mtTgl'); return kirim(f, ok); });
}
function mDana() {
  var t = total();
  var w = modal('Catat dana masuk rekening kantor', '<p>Isi jumlah yang benar-benar masuk setelah pengajuan disetujui.</p><div class="g2f"><div class="fl"><label for="mdJml">Jumlah masuk</label><input class="in" id="mdJml" inputmode="numeric" value="' + ang(t.bruto).replace(/,/g, '.') + '"></div><div class="fl"><label for="mdTgl">Tanggal</label><input class="in" id="mdTgl" value="' + e(tglId()) + '"></div></div><div class="calc" data-cd></div>', 'Simpan', async function (w) {
    var j = angkaDari(nilai(w, '#mdJml')); if (!(j >= 0)) throw new Error('Isi jumlah');
    if (j !== t.bruto && !(await tanya('Jumlah ' + rp(j) + ' berbeda dari pengajuan ' + rp(t.bruto) + '. Tetap simpan?'))) return false;
    return kirim({ op: 'langkah', l: 'dana', jumlah: j, tgl: nilai(w, '#mdTgl') }, 'Dana masuk dicatat.').then(function () { H.tab = 'pt'; gambar(); });
  });
  function cek() { var j = angkaDari(nilai(w, '#mdJml')); w.querySelector('[data-cd]').innerHTML = '<div><span>Pengajuan</span><b>' + rp(t.bruto) + '</b></div><div><span>Masuk</span><b style="color:' + (j === t.bruto ? 'var(--g)' : 'var(--r)') + '">' + rp(j) + (j === t.bruto ? ' ' + ic('check', 'ik') : ' (berbeda)') + '</b></div>'; }
  w.addEventListener('input', cek); cek();
}
var PESAN_GS = 'Code.gs di server belum diperbarui. Tempel Code.gs terbaru di Apps Script, Deploy versi baru, lalu muat ulang halaman ini.';
var AL_PENG = 'Kader pengganti (SK belum diubah)', AL_REK = 'Rekening kader bermasalah';
function mPot(id, tipe0) {
  var P = H.per.potongan || [], p = id ? P.filter(function (x) { return x.id === id; })[0] : null, tj = H.d.tujuan || [];
  var mode = p ? (isTer(p) ? 'teruskan' : 'potong') : (tipe0 === 'teruskan' ? 'teruskan' : 'potong');
  var rp0 = p ? H.per.penerima.filter(function (x) { return x.k === p.k; })[0] : null, a0 = p && mode === 'teruskan' ? akhirOf(p, rp0) : {};
  var al0 = p && mode === 'teruskan' ? (pengTer(p) ? 'peng' : 'rek') : '';
  var opt = bayar().map(function (r) { return '<option value="' + e(r.k) + '"' + (p && p.k === r.k ? ' selected' : '') + '>' + e(r.nama + ', ' + r.pos + ' (' + r.jenis + ', ' + r.kel + ')') + '</option>'; }).join('');
  var L = function (t, q) { return '<span data-lt="' + e(t) + '" data-lq="' + e(q) + '"></span>'; };
  var w = modal(p ? 'Ubah' : 'Tambah',
    (p ? '' : '<div class="segp" role="group" aria-label="Jenis"><button type="button" data-seg="teruskan"><b>Honor diteruskan</b><small>Kader pengganti atau rekening bermasalah</small></button><button type="button" data-seg="potong"><b>Potongan</b><small>Pinjaman, cicilan, iuran</small></button></div>') +
    (p ? '<div class="fl"><label for="mpK">' + L('Kader di SK', 'Kader') + '</label><select class="in" id="mpK">' + opt + '</select></div>' : '<div class="fl"><label for="cK">' + L('Kader di SK', 'Kader') + '</label><input type="hidden" id="mpK" value=""><div data-kotak></div></div><div data-saran></div>') +
    '<div data-m="teruskan"><div class="fl"><span class="lbl">Alasan</span><label class="ck"><input type="radio" name="mpAl" value="peng"' + (al0 === 'peng' ? ' checked' : '') + '>' + AL_PENG + '</label><label class="ck"><input type="radio" name="mpAl" value="rek"' + (al0 === 'rek' ? ' checked' : '') + '>' + AL_REK + '</label></div>' +
    '<div class="fl"><label for="mpAn">Penerima akhir (yang menerima honor)</label><input class="in" id="mpAn" value="' + e(a0.nama || '') + '" placeholder="Nama kader pengganti, atau nama kader sendiri"></div>' +
    '<div class="g2f"><div class="fl"><label for="mpAb">Bank penerima akhir (bila ada)</label><input class="in" id="mpAb" value="' + e(a0.bank || '') + '"></div><div class="fl"><label for="mpAo">Rekening penerima akhir (bila ada)</label><input class="in" id="mpAo" inputmode="numeric" value="' + e(a0.no || '') + '"></div></div></div>' +
    '<div data-m="potong"><div class="fl"><label for="mpJ">Jenis potongan</label><input class="in" id="mpJ" value="' + e(p && mode === 'potong' ? p.jenis : '') + '" placeholder="Contoh: Cicilan pinjaman koperasi"></div>' +
    '<div class="fl"><span class="hint" style="display:block;margin:0 0 6px">Isi cepat:</span><button class="bt out sm" type="button" data-cip="0">Cicilan pinjaman</button> <button class="bt out sm" type="button" data-cip="1">Iuran</button></div></div>' +
    '<div class="fl"><label for="mpN">' + L('Nominal diteruskan', 'Nominal') + '</label><input class="in" id="mpN" inputmode="numeric" value="' + (p ? ang(p.nom).replace(/,/g, '.') : '') + '"></div>' +
    '<div class="fl"><label for="mpKet">' + L('Catatan (bila perlu)', 'Keterangan (wajib)') + '</label><input class="in" id="mpKet" value="' + e(p ? (mode === 'teruskan' ? (p.tipe && p.ket !== p.jenis ? p.ket : '') : ketBersih(p.ket)) : '') + '" placeholder=""></div>' +
    '<div class="fl" data-m="potong"><span class="lbl">Tujuan</span><label class="ck"><input type="radio" name="mpT" value="transfer"' + (!p || p.tujuan !== 'tunai' ? ' checked' : '') + '>Diteruskan lewat transfer</label><label class="ck"><input type="radio" name="mpT" value="tunai"' + (p && p.tujuan === 'tunai' ? ' checked' : '') + '>Diserahkan tunai</label></div>' +
    (tj.length ? '<div class="fl" data-tfr><label for="mpTj">' + L('Rekening perantara (tujuan tersimpan)', 'Tujuan tersimpan') + '</label><select class="in" id="mpTj"><option value="">Pilih, atau isi baru di bawah</option>' + tj.map(function (x, i) { return '<option value="' + i + '">' + e(x.nama + ' · ' + x.bank + ' ' + x.no) + '</option>'; }).join('') + '</select></div>' : '') +
    '<div class="fl"><label for="mpKe">' + L('Nama pemilik rekening perantara', 'Nama penerima / instansi') + '</label><input class="in" id="mpKe" value="' + e(p ? p.ke.nama : '') + '"></div><div class="g2f" data-tfr><div class="fl"><label for="mpB">' + L('Bank rekening perantara', 'Bank tujuan') + '</label><input class="in" id="mpB" value="' + e(p ? p.ke.bank : '') + '"></div><div class="fl"><label for="mpNo">' + L('Nomor rekening perantara', 'Nomor rekening tujuan') + '</label><input class="in" id="mpNo" inputmode="numeric" value="' + e(p ? p.ke.no : '') + '"></div></div>' +
    '<div class="calc" data-cp></div><div class="pv" data-pv></div>' + (p ? '<p style="margin:10px 0 0"><a href="#" data-hapuspot style="color:var(--r)">Hapus baris ini</a></p>' : ''), 'Simpan', function (w) {
      var k = nilai(w, '#mpK'), pt; if (!k) throw new Error('Pilih kader');
      pt = bacaForm(); pt.k = k;
      if (mode === 'teruskan') {
        if (!(H.d.hv >= 2)) throw new Error(PESAN_GS);
        if (!pt.jenis) throw new Error('Pilih alasan');
        if (!pt.akhir.nama) throw new Error('Isi nama penerima akhir');
      } else if (!pt.ket) throw new Error('Keterangan potongan wajib diisi');
      return kirim({ op: 'pot', sub: p ? 'ubah' : 'tambah', pid: p ? p.id : '', pt: pt }, mode === 'teruskan' ? 'Honor diteruskan disimpan.' : 'Potongan disimpan.');
    });
  function bacaForm() {
    var tuj = mode === 'teruskan' ? 'transfer' : ((w.querySelector('input[name=mpT]:checked') || {}).value || 'transfer');
    var o = { nom: angkaDari(nilai(w, '#mpN')), tujuan: tuj, ke: { nama: nilai(w, '#mpKe'), bank: nilai(w, '#mpB'), no: nilai(w, '#mpNo') } };
    if (mode === 'teruskan') {
      var al = (w.querySelector('input[name=mpAl]:checked') || {}).value;
      o.tipe = 'teruskan'; o.jenis = al === 'peng' ? AL_PENG : al === 'rek' ? AL_REK : ''; o.ket = nilai(w, '#mpKet');
      o.akhir = { nama: nilai(w, '#mpAn'), bank: nilai(w, '#mpAb'), no: nilai(w, '#mpAo'), peng: al === 'peng' };
    } else { o.jenis = nilai(w, '#mpJ'); o.ket = nilai(w, '#mpKet'); }
    return o;
  }
  function setMode(m) {
    mode = m;
    Array.prototype.forEach.call(w.querySelectorAll('[data-m]'), function (x) { x.style.display = x.dataset.m === m ? '' : 'none'; });
    Array.prototype.forEach.call(w.querySelectorAll('[data-lt]'), function (x) { x.textContent = m === 'teruskan' ? x.dataset.lt : x.dataset.lq; });
    Array.prototype.forEach.call(w.querySelectorAll('[data-seg]'), function (x) { x.setAttribute('aria-pressed', x.dataset.seg === m ? 'true' : 'false'); });
    var ket = w.querySelector('#mpKet'); if (ket) ket.placeholder = m === 'teruskan' ? 'Misalnya: SK perubahan sedang diproses' : 'Siapa yang meminta, untuk apa';
    var ok = w.querySelector('[data-mx=ok]'); if (ok) ok.textContent = m === 'teruskan' ? 'Simpan honor diteruskan' : 'Simpan potongan';
    hitung();
  }
  function hitung() {
    var k = nilai(w, '#mpK'), r = H.per.penerima.filter(function (x) { return x.k === k; })[0];
    var tuj = mode === 'teruskan' ? 'transfer' : (w.querySelector('input[name=mpT]:checked') || {}).value;
    Array.prototype.forEach.call(w.querySelectorAll('[data-tfr]'), function (x) { x.style.display = tuj === 'tunai' ? 'none' : ''; });
    var pv = w.querySelector('[data-pv]');
    if (!r) { w.querySelector('[data-cp]').innerHTML = '<div class="mu">Pilih kader untuk melihat perhitungan.</div>'; pv.style.display = 'none'; return; }
    if (mode === 'teruskan') {
      var nf = w.querySelector('#mpN'); if (!nf.value) nf.value = ang(bruto(r)).replace(/,/g, '.');
      var al = (w.querySelector('input[name=mpAl]:checked') || {}).value, an = w.querySelector('#mpAn');
      if (al === 'rek' && !an.value) { an.value = r.nama; an.dataset.auto = '1'; }
      if (al === 'peng' && an.dataset.auto === '1' && an.value === r.nama) { an.value = ''; an.dataset.auto = ''; }
    }
    var n = angkaDari(nilai(w, '#mpN')) || 0;
    var lain = potOf(k).filter(function (x) { return !p || x.id !== p.id; }), b = bruto(r), sisa = b - lain.reduce(function (s, x) { return s + x.nom; }, 0) - n;
    w.querySelector('[data-cp]').innerHTML = '<div><span>Honor bruto</span><b>' + rp(b) + '</b></div>' + lain.map(function (x) { return '<div class="mu"><span>' + e(isTer(x) ? 'Diteruskan' : x.jenis) + '</span><span>− ' + rp(x.nom) + '</span></div>'; }).join('') + '<div class="mu"><span>' + (mode === 'teruskan' ? 'Honor diteruskan' : p ? 'Potongan ini' : 'Potongan baru') + '</span><span>− ' + rp(n) + '</span></div><div style="border-top:1px solid var(--line);margin-top:4px;padding-top:4px"><span>Ditransfer langsung ke kader</span><b style="color:' + (sisa < 0 ? 'var(--r)' : 'inherit') + '">' + rp(sisa) + (sisa < 0 ? ' (melebihi honor)' : '') + '</b></div>';
    var f = bacaForm(); f.k = k; f.nama = r.nama; f.nom = n;
    pv.style.display = ''; pv.innerHTML = '<div class="pvh">Pratinjau di Daftar Transfer</div>' + kayaHtml(kalimatPot(f, r));
  }
  w.isiDari = function (q) {
    var r = H.per.penerima.filter(function (x) { return x.k === nilai(w, '#mpK'); })[0];
    setMode(isTer(q) ? 'teruskan' : 'potong');
    w.querySelector('#mpN').value = ang(q.nom).replace(/,/g, '.');
    w.querySelector('#mpKe').value = (q.ke && q.ke.nama) || ''; w.querySelector('#mpB').value = (q.ke && q.ke.bank) || ''; w.querySelector('#mpNo').value = (q.ke && q.ke.no) || '';
    if (isTer(q)) {
      var a = akhirOf(q, r), rd = w.querySelector('input[name=mpAl][value=' + (pengTer(q) ? 'peng' : 'rek') + ']'); if (rd) rd.checked = true;
      w.querySelector('#mpAn').value = a.nama || ''; w.querySelector('#mpAb').value = a.bank || ''; w.querySelector('#mpAo').value = a.no || '';
      w.querySelector('#mpKet').value = q.tipe && q.ket !== q.jenis ? q.ket : '';
    } else {
      w.querySelector('#mpJ').value = q.jenis; w.querySelector('#mpKet').value = ketBersih(q.ket);
      var rt = w.querySelector('input[name=mpT][value=' + (q.tujuan === 'tunai' ? 'tunai' : 'transfer') + ']'); if (rt) rt.checked = true;
    }
    hitung();
  };
  Array.prototype.forEach.call(w.querySelectorAll('[data-seg]'), function (b) { b.onclick = function () { setMode(b.dataset.seg); }; });
  Array.prototype.forEach.call(w.querySelectorAll('[data-cip]'), function (b) {
    b.onclick = function () { var c = [['Cicilan pinjaman koperasi', 'Cicilan ke … dari …'], ['Iuran', '']][+b.dataset.cip]; w.querySelector('#mpJ').value = c[0]; w.querySelector('#mpKet').value = c[1]; w.querySelector('#mpKet').focus(); hitung(); };
  });
  if (!p) kotakKader(w, hitung);
  w.addEventListener('input', function (ev) { if (ev.target.id === 'mpAn') ev.target.dataset.auto = ''; hitung(); });
  w.addEventListener('change', function (ev) {
    if (ev.target.id === 'mpTj' && ev.target.value !== '') { var x = tj[+ev.target.value]; w.querySelector('#mpKe').value = x.nama; w.querySelector('#mpB').value = x.bank; w.querySelector('#mpNo').value = x.no; }
    hitung();
  });
  var hp = w.querySelector('[data-hapuspot]'); if (hp) hp.onclick = async function (ev) { ev.preventDefault(); if (!(await tanya('Hapus ' + (isTer(p) ? 'honor diteruskan' : 'potongan ' + p.jenis) + ' ' + rp(p.nom) + ' dari ' + p.nama + '?'))) return; PX.tutupModal(); kirim({ op: 'pot', sub: 'hapus', pid: p.id }, 'Dihapus.').catch(gagal); };
  setMode(mode);
}
/* ---------- potongan: cari kader dan salin dari periode sebelumnya ---------- */
function laluId() {
  var id = H.per && H.per.id, l = ((H.d && H.d.daftar) || []).map(function (x) { return x.id; }).filter(function (x) { return x < id; }).sort();
  return l.length ? l[l.length - 1] : '';
}
function laluAda() { return !!laluId(); }
function laluLabel() { var id = laluId(), x = ((H.d && H.d.daftar) || []).filter(function (y) { return y.id === id; })[0]; return x ? x.label : id; }
function muatLalu() {
  var id = laluId(); if (!id) return Promise.resolve([]);
  if (H.lalu && H.lalu.id === id) return Promise.resolve(H.lalu.pot);
  return ambil('muat', { per: id }).then(function (r) { var pot = (r.per && r.per.potongan) || []; H.lalu = { id: id, pot: pot, label: laluLabel() }; return pot; });
}
function samaPot(a, b) { return a.k === b.k && (isTer(a) && isTer(b) || String(a.jenis).toLowerCase() === String(b.jenis).toLowerCase()); }
function kotakKader(w, hitung) {
  var box = w.querySelector('[data-kotak]'), hid = w.querySelector('#mpK'), sar = w.querySelector('[data-saran]'), aktif = 0, hasil = [], pilih = '', lalu = null;
  var list = bayar();
  function sorot(t, kata) {
    var h = e(t); kata.forEach(function (k) { if (!k) return; var i = h.toLowerCase().indexOf(k); if (i >= 0) h = h.slice(0, i) + '<mark>' + h.slice(i, i + k.length) + '</mark>' + h.slice(i + k.length); }); return h;
  }
  function tampilPilih() {
    if (!pilih) {
      box.innerHTML = '<div class="kcr"><svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + IK.search + '</svg><input class="in" id="cK" role="combobox" aria-expanded="true" aria-controls="lstK" aria-autocomplete="list" autocomplete="off" placeholder="Ketik nama, posyandu, atau kelurahan"></div><ul class="klst" id="lstK" role="listbox" aria-label="Hasil pencarian kader"></ul><p class="hint" data-hk></p>';
      var inp = box.querySelector('#cK');
      inp.addEventListener('input', function () { aktif = 0; daftar(); });
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowDown') { ev.preventDefault(); aktif = Math.min(aktif + 1, hasil.length - 1); daftar(true); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); aktif = Math.max(aktif - 1, 0); daftar(true); }
        else if (ev.key === 'Enter') { ev.preventDefault(); if (hasil[aktif]) ambilK(hasil[aktif].k); }
      });
      box.querySelector('#lstK').addEventListener('mousedown', function (ev) { var o = ev.target.closest('[data-k]'); if (o) { ev.preventDefault(); ambilK(o.dataset.k); } });
      daftar(); return;
    }
    var r = list.filter(function (x) { return x.k === pilih; })[0], n = potOf(pilih).length;
    box.innerHTML = '<div class="kpl"><div class="t"><b>' + e(r.nama) + '</b><small>' + e(r.pos + ' · ' + r.jenis + ' · ' + r.kel) + (n ? ' · sudah ada ' + n + ' potongan' : '') + '</small></div><button class="bt out sm" type="button" data-ganti>Ganti</button></div>';
    box.querySelector('[data-ganti]').onclick = function () { pilih = ''; hid.value = ''; tampilPilih(); tampilSaran(); hitung(); box.querySelector('#cK').focus(); };
  }
  function daftar(geser) {
    var q = box.querySelector('#cK').value.toLowerCase().trim(), kata = q.split(/\s+/).filter(Boolean);
    hasil = list.filter(function (r) { var t = (r.nama + ' ' + r.pos + ' ' + r.jenis + ' ' + r.kel).toLowerCase(); return kata.every(function (k) { return t.indexOf(k) >= 0; }); });
    if (aktif >= hasil.length) aktif = 0;
    var L = box.querySelector('#lstK');
    L.innerHTML = hasil.length ? hasil.map(function (r, i) {
      var n = potOf(r.k).length, l = lalu && lalu.some(function (x) { return x.k === r.k; });
      return '<li role="option" id="op' + i + '" data-k="' + e(r.k) + '" aria-selected="' + (i === aktif) + '"><div class="t"><b>' + sorot(r.nama, kata) + '</b><small>' + sorot(r.pos + ' · ' + r.jenis + ' · ' + r.kel, kata) + '</small></div>' + (n ? '<span class="tg n">sudah ada ' + n + '</span>' : l ? '<span class="tg a">bulan lalu ada</span>' : '') + '</li>';
    }).join('') : '<li class="kos">Tidak ada kader dengan kata itu</li>';
    box.querySelector('#cK').setAttribute('aria-activedescendant', hasil.length ? 'op' + aktif : '');
    box.querySelector('[data-hk]').textContent = q ? hasil.length + ' kader cocok' : 'Menampilkan semua ' + list.length + ' kader periode ini';
    if (geser) { var o = box.querySelector('#op' + aktif); if (o && o.scrollIntoView) o.scrollIntoView({ block: 'nearest' }); }
  }
  function ambilK(k) { pilih = k; hid.value = k; tampilPilih(); tampilSaran(); hitung(); var j = w.querySelector('#mpJ'); if (j) j.focus(); }
  function isi(q) {
    if (w.isiDari) return w.isiDari(q);
    w.querySelector('#mpJ').value = q.jenis; w.querySelector('#mpN').value = ang(q.nom).replace(/,/g, '.'); w.querySelector('#mpKet').value = ketBersih(q.ket);
    var rd = w.querySelector('input[name=mpT][value=' + (q.tujuan === 'tunai' ? 'tunai' : 'transfer') + ']'); if (rd) rd.checked = true;
    w.querySelector('#mpKe').value = (q.ke && q.ke.nama) || ''; w.querySelector('#mpB').value = (q.ke && q.ke.bank) || ''; w.querySelector('#mpNo').value = (q.ke && q.ke.no) || ''; hitung();
  }
  function tampilSaran() {
    var l = pilih && lalu ? lalu.filter(function (q) { return q.k === pilih && !potOf(pilih).some(function (y) { return samaPot(q, y); }); }) : [];
    sar.innerHTML = l.map(function (q, i) { return '<div class="ssr"><div class="t">Bulan lalu: <b>' + (isTer(q) ? 'Honor diteruskan ' + rp(q.nom) + '</b> untuk ' + e(akhirOf(q, null).nama || '-') + ' (' + e(alasanTer(q)) + ')' : e(q.jenis) + ' ' + rp(q.nom) + '</b> ' + (q.tujuan === 'tunai' ? 'tunai ke ' : 'ke ') + e((q.ke && q.ke.nama) || '')) + '</div><button class="bt out sm" type="button" data-pakai="' + i + '">Pakai data ini</button></div>'; }).join('');
    Array.prototype.forEach.call(sar.querySelectorAll('[data-pakai]'), function (b) { b.onclick = function () { isi(l[+b.dataset.pakai]); var x = b.closest('.ssr'); if (x) x.remove(); var n = w.querySelector('#mpN'); if (n) n.focus(); }; });
  }
  tampilPilih();
  muatLalu().then(function (pot) { lalu = pot; if (box.querySelector('#cK')) daftar(); tampilSaran(); }).catch(function () {});
  setTimeout(function () { var i = box.querySelector('#cK'); if (i) i.focus(); }, 40);
}
/* Baris bulan lalu disalin dengan bentuk baru: baris lama "diteruskan" diubah menjadi jenis teruskan yang rapi. */
function ptSalin(q, r, nom) {
  var ke = { nama: (q.ke && q.ke.nama) || '', bank: (q.ke && q.ke.bank) || '', no: (q.ke && q.ke.no) || '' };
  if (!isTer(q)) return { k: q.k, jenis: q.jenis, ket: q.ket, nom: nom, tujuan: q.tujuan, ke: ke };
  var a = akhirOf(q, r);
  return { tipe: 'teruskan', k: q.k, jenis: alasanTer(q), ket: q.tipe && q.ket !== q.jenis ? q.ket : '', nom: nom, tujuan: 'transfer', ke: ke, akhir: { nama: a.nama, bank: a.bank || '', no: a.no || '', peng: pengTer(q) } };
}
function mSalinPot() {
  var judul = laluLabel(), w = modal('Salin dari Honor ' + judul, '<p class="mu sm" style="margin-top:0" data-sm>Memuat potongan periode sebelumnya…</p><div data-sb></div>', 'Salin', function () { return false; });
  var ok = w.querySelector('[data-mx=ok]'), st0 = w.querySelector('[data-mst]'), sb = w.querySelector('[data-sb]'), rows = [];
  ok.disabled = true; ok.textContent = 'Salin';
  function lebih(x) { return x.r && potSum(x.p.k) + rows.filter(function (y) { return y.cek && y.p.k === x.p.k; }).reduce(function (s, y) { return s + y.nom; }, 0) > bruto(x.r); }
  function keadaan(x) { if (!x.r) return '<span class="tg n">Kader tidak ada di periode ini</span>'; if (x.tanpa) return '<span class="tg n">Nama penerima akhir tidak terbaca, tambahkan lewat tombol Tambah</span>'; if (x.ada && !x.cek) return '<span class="tg n">Sudah ada di periode ini</span>'; if (!x.cek) return '<span class="tg n">Tidak disalin</span>'; return lebih(x) ? '<span class="tg r">Melebihi honor</span>' : '<span class="tg g">Siap disalin</span>'; }
  function ring() {
    var sel = rows.filter(function (x) { return x.cek; }), tot = sel.reduce(function (s, x) { return s + x.nom; }, 0), bad = sel.some(lebih) || sel.some(function (x) { return !(x.nom > 0); });
    w.querySelector('[data-sr]').innerHTML = '<b>' + sel.length + '</b> dipilih · total <b>' + rp(tot) + '</b>';
    ok.textContent = sel.length ? 'Salin ' + sel.length + ' baris' : 'Pilih dulu yang akan disalin'; ok.disabled = !sel.length || bad;
    var sa = w.querySelector('[data-sall]'); if (sa) sa.checked = rows.filter(function (x) { return x.r && !x.ada && !x.tanpa; }).every(function (x) { return x.cek; });
    Array.prototype.forEach.call(w.querySelectorAll('[data-sk]'), function (td, i) { td.innerHTML = keadaan(rows[i]); });
  }
  function gambarSalin() {
    sb.innerHTML = '<label class="ck"><input type="checkbox" data-sall checked>Pilih semua yang bisa disalin</label><div class="tw" style="overflow-x:auto"><table class="tbl salin"><thead><tr><th>Salin</th><th>Kader</th><th>Jenis dan keterangan</th><th>Tujuan</th><th class="n">Nominal</th><th>Keadaan</th></tr></thead><tbody>' + rows.map(function (x, i) {
      var nm = x.r ? x.r.nama : x.p.nama;
      return '<tr' + (!x.r ? ' class="mati"' : '') + '><td><input type="checkbox" data-si="' + i + '" aria-label="Salin potongan ' + e(nm) + '"' + (x.cek ? ' checked' : '') + (!x.r || x.tanpa ? ' disabled' : '') + '></td><td><b>' + e(nm) + '</b>' + (x.r ? '<br><small class="mu">' + e(x.r.pos) + '</small>' : '') + '</td><td>' + (isTer(x.p) ? '<span class="tg p">Honor diteruskan</span> ' + e(alasanTer(x.p)) + '<br><small class="mu">Penerima akhir: ' + e(akhirOf(x.p, x.r).nama || '-') + '</small>' : e(x.p.jenis) + '<br><small class="mu">' + e(ketBersih(x.p.ket)) + '</small>') + '</td><td>' + (x.p.tujuan === 'tunai' ? 'Tunai' : 'Transfer') + '<br><small class="mu">' + e((x.p.ke && x.p.ke.nama) || '') + '</small></td><td class="n">' + (x.r ? '<input class="in nom" data-sn="' + i + '" inputmode="numeric" aria-label="Nominal untuk ' + e(nm) + '" value="' + e(ang(x.nom).replace(/,/g, '.')) + '">' : rp(x.nom)) + '</td><td data-sk></td></tr>';
    }).join('') + '</tbody></table></div><p class="hint">Nominal bisa diubah di sini. Keterangan seperti cicilan ke berapa perlu diperbaiki sesudah disalin lewat tombol ubah.</p>';
    sb.addEventListener('change', function (ev) { var i = ev.target.dataset.si; if (i != null) { rows[+i].cek = ev.target.checked; ring(); } else if (ev.target.hasAttribute('data-sall')) { rows.forEach(function (x) { if (x.r && !x.ada && !x.tanpa) x.cek = ev.target.checked; }); Array.prototype.forEach.call(sb.querySelectorAll('[data-si]'), function (c, j) { c.checked = rows[j].cek; }); ring(); } });
    sb.addEventListener('input', function (ev) { var i = ev.target.dataset.sn; if (i != null) { rows[+i].nom = angkaDari(ev.target.value) || 0; ring(); } });
    ring();
  }
  w.querySelector('.mf').insertAdjacentHTML('afterbegin', '<span class="mu sm" data-sr></span>');
  muatLalu().then(function (pot) {
    var P = H.per.potongan || [], byK = {}; bayar().forEach(function (r) { byK[r.k] = r; });
    rows = pot.map(function (q) { var r = byK[q.k] || null, ada = !!r && P.some(function (y) { return samaPot(q, y); }), tanpa = isTer(q) && !akhirOf(q, r).nama; return { p: q, r: r, ada: ada, tanpa: tanpa, cek: !!r && !ada && !tanpa, nom: q.nom }; });
    var sm = w.querySelector('[data-sm]');
    if (!rows.length) { sm.textContent = 'Periode sebelumnya tidak punya potongan atau honor diteruskan.'; return; }
    sm.textContent = 'Centang yang ingin dipakai lagi bulan ini.'; gambarSalin();
  }).catch(function (er) { w.querySelector('[data-sm]').textContent = 'Gagal memuat: ' + (er.message || er); });
  ok.onclick = async function () {
    var sel = rows.filter(function (x) { return x.cek && x.nom > 0; }); if (!sel.length) return;
    if (sel.some(function (x) { return isTer(x.p); }) && !(H.d.hv >= 2)) { st0.className = 'st bad'; st0.textContent = PESAN_GS; return; }
    ok.disabled = true; Array.prototype.forEach.call(w.querySelectorAll('input,[data-mx=batal]'), function (x) { x.disabled = true; });
    st0.className = 'st'; var n = 0;
    try {
      for (var i = 0; i < sel.length; i++) {
        var x = sel[i]; st0.textContent = 'Menyimpan ' + (i + 1) + ' dari ' + sel.length + '…';
        await kirim({ op: 'pot', sub: 'tambah', pid: '', pt: ptSalin(x.p, x.r, x.nom) }); n++;
      }
      PX.tutupModal(); toast(n + ' baris disalin. Periksa lagi nominal dan keterangan yang berubah bulan ini.');
    } catch (er) {
      st0.className = 'st bad'; st0.textContent = (n ? n + ' baris sudah tersalin. ' : '') + (er.message || er) + (n ? ' Tutup lalu buka lagi untuk menyalin sisanya.' : '');
      Array.prototype.forEach.call(w.querySelectorAll('[data-mx=batal]'), function (x) { x.disabled = false; });
    }
  };
}
function mRek(k) {
  var r = daftarRek().filter(function (x) { return x.k === k; })[0]; if (!r) return;
  var x = r.x || {};
  var w = modal('Rekening: ' + r.nama, '<p class="mu sm" style="margin-top:0">' + e(r.pos + ' · ' + r.jenis + ' · ' + r.kel) + '</p>' +
    '<div class="g2f"><div class="fl"><label for="mrB">Nama bank</label><input class="in" id="mrB" value="' + e(x.bank || '') + '" placeholder="Nama bank"></div><div class="fl"><label for="mrNo">Nomor rekening</label><input class="in" id="mrNo" inputmode="numeric" value="' + e(x.no || '') + '"></div></div>' +
    '<div class="fl"><label for="mrP">Nama pemilik rekening</label><input class="in" id="mrP" value="' + e(x.pemilik || r.nama.toUpperCase()) + '"></div><div class="fl"><label for="mrNik">NIK</label><input class="in" id="mrNik" inputmode="numeric" maxlength="16" value="' + e(x.nik || '') + '"></div>' +
    '<label class="ck"><input type="checkbox" id="mrA"' + (x.aktif === false ? '' : ' checked') + '>Rekening aktif</label><div class="calc" data-cr style="margin-top:8px"></div>' +
    (x.h && x.h.length ? '<p class="hint"><b>Riwayat rekening:</b> ' + x.h.slice(0, 5).map(function (y) { return e((y.bank || '') + ' ' + samar(y.no)); }).join(', ') + '</p>' : ''), 'Periksa & simpan', async function (w) {
      var d = { bank: nilai(w, '#mrB'), no: nilai(w, '#mrNo').replace(/[\s.\-]/g, ''), pemilik: nilai(w, '#mrP'), nik: nilai(w, '#mrNik').replace(/\s/g, ''), aktif: nilai(w, '#mrA'), nama: r.nama };
      if (d.no && !/^\d{6,20}$/.test(d.no)) throw new Error('Nomor rekening harus 6–20 angka');
      if (d.nik && !/^\d{16}$/.test(d.nik)) throw new Error('NIK harus 16 angka');
      var yakin = false;
      if (x.no && (d.no !== x.no || d.nik !== (x.nik || '') || d.bank !== (x.bank || ''))) {
        if (!(await tanya('Konfirmasi perubahan rekening ' + r.nama + ':\n\nLama: ' + (x.bank || '') + ' ' + x.no + (x.nik ? '\nNIK lama: ' + x.nik : '') + '\nBaru: ' + d.bank + ' ' + d.no + (d.nik ? '\nNIK baru: ' + d.nik : '') + '\n\nSimpan?'))) return false;
        yakin = true;
      }
      return kirim({ op: 'rek', k: k, data: d, yakin: yakin }, 'Rekening disimpan.');
    });
  function cek() {
    var no = nilai(w, '#mrNo').replace(/[\s.\-]/g, ''), nik = nilai(w, '#mrNik').replace(/\s/g, ''), m = [];
    m.push(no ? (/^\d{6,20}$/.test(no) ? '<div style="color:var(--g)">' + ic('check', 'ik') + 'Nomor rekening ' + no.length + ' angka</div>' : '<div style="color:var(--r)">Nomor rekening harus 6–20 angka</div>') : '<div class="mu">Nomor rekening belum diisi</div>');
    m.push(nik ? (/^\d{16}$/.test(nik) ? '<div style="color:var(--g)">' + ic('check', 'ik') + 'NIK 16 angka</div>' : '<div style="color:var(--r)">NIK harus 16 angka (sekarang ' + nik.length + ')</div>') : '<div class="mu">NIK belum diisi</div>');
    var dup = no && Object.keys(db()).filter(function (kk) { return kk !== k && db()[kk].no === no; })[0];
    if (dup) m.push('<div style="color:var(--a)">Nomor ini juga dipakai ' + e(db()[dup].nama || 'kader lain') + '</div>');
    w.querySelector('[data-cr]').innerHTML = m.join('');
  }
  w.addEventListener('input', cek); cek();
}
function mAtur() {
  var c = H.d.cfg, pk = c.poskesdes.slice();
  var t = c.ttd, k = c.kw;
  var fl = function (id, lbl, val) { return '<div class="fl"><label for="' + id + '">' + lbl + '</label><input class="in" id="' + id + '" value="' + e(val || '') + '"></div>'; };
  var w = modal('Pengaturan honor', '<h4 style="margin:0 0 8px">Nominal bawaan per bulan</h4><div class="g3f">' + JENIS.map(function (j) { return fl('maN' + j, JN_PANJANG[j], ang(c.nominal[j]).replace(/,/g, '.')); }).join('') + '</div>' +
    '<h4 style="margin:6px 0 8px">Penandatangan</h4><div class="g2f">' + fl('maPN', 'Nama PPTK', t.pptk.nama) + fl('maPI', 'NIP PPTK', t.pptk.nip) + fl('maBN', 'Nama Bendahara Pengeluaran', t.bendahara.nama) + fl('maBI', 'NIP Bendahara', t.bendahara.nip) + fl('maCN', 'Nama Camat / Pengguna Anggaran', t.camat.nama) + fl('maCI', 'NIP Camat', t.camat.nip) + '</div>' +
    '<h4 style="margin:6px 0 8px">Kwitansi</h4>' + fl('maKR', 'Kode rekening', k.kodeRek) + fl('maPr', 'Program', k.program) + fl('maKg', 'Kegiatan', k.kegiatan) + fl('maSK', 'Sub kegiatan', k.subKegiatan) +
    '<div class="g2f">' + fl('maBl', 'Belanja', k.belanja) + fl('maSD', 'Sumber dana', k.sumber) + fl('maDr', 'Sudah terima dari', k.dari) + fl('maTr', 'Yang menerima', k.penerima) + '</div>' +
    '<h4 style="margin:6px 0 4px">Kader Poskesdes</h4><p class="hint" style="margin-top:0">Kader Poskesdes belum ada di Data Posyandu, jadi daftarnya diatur di sini.</p><div class="tw"><table class="tbl pk"><thead><tr><th>Nama</th><th>Poskesdes</th><th>Kelurahan</th><th></th></tr></thead><tbody data-pk></tbody></table></div><button class="bt ghost" type="button" data-pkt>+ Tambah kader Poskesdes</button>', 'Simpan pengaturan', async function (w) {
      var nom = {}; JENIS.forEach(function (j) { nom[j] = angkaDari(nilai(w, '#maN' + j)); });
      var baca = function () { return Array.prototype.map.call(w.querySelectorAll('[data-pk] tr'), function (tr) { return { id: tr.dataset.id, nama: tr.querySelector('[data-f=n]').value.trim(), pos: tr.querySelector('[data-f=p]').value.trim(), kel: tr.querySelector('[data-f=k]').value, aktif: true }; }).filter(function (x) { return x.nama; }); };
      var beda = JENIS.filter(function (j) { return nom[j] !== c.nominal[j]; });
      if (beda.length && !(await tanya('Ubah nominal bawaan ' + beda.map(function (j) { return j + ' ' + rp(c.nominal[j]) + ' → ' + rp(nom[j]); }).join(', ') + '?\nPeriode yang sudah dibuat tidak ikut berubah.'))) return false;
      return kirim({ op: 'pengaturan', cfg: { nominal: nom, ttd: { pptk: { nama: nilai(w, '#maPN'), nip: nilai(w, '#maPI') }, bendahara: { nama: nilai(w, '#maBN'), nip: nilai(w, '#maBI') }, camat: { nama: nilai(w, '#maCN'), nip: nilai(w, '#maCI') } },
        kw: { kodeRek: nilai(w, '#maKR'), program: nilai(w, '#maPr'), kegiatan: nilai(w, '#maKg'), subKegiatan: nilai(w, '#maSK'), belanja: nilai(w, '#maBl'), sumber: nilai(w, '#maSD'), dari: nilai(w, '#maDr'), penerima: nilai(w, '#maTr') }, poskesdes: baca() } }, 'Pengaturan honor disimpan.').then(function () { return muat(H.per && H.per.id); });
    });
  var tb0 = w.querySelector('[data-pk]');
  function baris(x) {
    var tr = document.createElement('tr'); tr.dataset.id = x.id || '';
    tr.innerHTML = '<td><input class="in" data-f="n" aria-label="Nama" value="' + e(x.nama || '') + '"></td><td><input class="in" data-f="p" aria-label="Poskesdes" value="' + e(x.pos || '') + '"></td><td><select class="in" data-f="k" aria-label="Kelurahan">' + KEL_H.map(function (k) { return '<option' + (k === x.kel ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></td><td><button class="bt ghost sm" type="button" data-pkh aria-label="Hapus">×</button></td>';
    tb0.appendChild(tr);
  }
  pk.forEach(baris);
  w.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-pkt]')) { var last = tb0.lastElementChild; baris({ pos: last ? last.querySelector('[data-f=p]').value : '', kel: last ? last.querySelector('[data-f=k]').value : 'Mamboro' }); }
    var hx = ev.target.closest('[data-pkh]'); if (hx) hx.closest('tr').remove();
  });
}
function mMundur() {
  var akhir = null; langkah13().forEach(function (x, i) { if (x.ok && i > 0) akhir = x; });
  modal('Mundurkan tahap terakhir?', '<p>Tahap <b>' + e(akhir ? akhir.t : '') + '</b> akan dibuka lagi. Gunakan bila ada yang harus diperbaiki.</p><div class="fl"><label for="mmA">Alasan (wajib)</label><input class="in" id="mmA"></div>', 'Mundurkan', function (w) {
    return kirim({ op: 'mundur', alasan: nilai(w, '#mmA') }, 'Tahap dimundurkan.');
  });
}
function mBukaKunci(id, label) {
  modal('Buka kunci Honor ' + label + '?', '<p>Untuk koreksi setelah selesai. Ketik <b>BUKA ' + e(String(label).toUpperCase()) + '</b> lalu tulis alasannya. Semua perubahan tetap tercatat di Riwayat.</p><div class="fl"><label for="mkK">Ketik konfirmasi</label><input class="in" id="mkK" autocomplete="off"></div><div class="fl"><label for="mkA">Alasan</label><input class="in" id="mkA"></div>', 'Buka kunci', function (w) {
    return kirim({ op: 'bukakunci', per: id, ketik: nilai(w, '#mkK'), alasan: nilai(w, '#mkA') }, 'Kunci periode dibuka.').then(function () { H.view = ''; gambar(); });
  });
}

function mHapusPerm(id, label) {
  modal('Hapus permanen Honor ' + label + '?', '<p>Seluruh isi periode ini (daftar bayar, potongan, status) akan <b>hilang dan tidak bisa dikembalikan</b>. Hanya jejak penghapusan yang tersisa di Riwayat. Ketik <b>HAPUS ' + e(String(label).toUpperCase()) + '</b> lalu tulis alasannya.</p><div class="fl"><label for="mhK">Ketik konfirmasi</label><input class="in" id="mhK" autocomplete="off"></div><div class="fl"><label for="mhA">Alasan</label><input class="in" id="mhA"></div>', 'Hapus permanen', function (w) {
    return kirim({ op: 'hapuspermanen', per: id, ketik: nilai(w, '#mhK'), alasan: nilai(w, '#mhA') }, 'Periode dihapus permanen.').then(function () { H.view = 'semua'; return muat(); });
  });
}

/* ---------- impor rekening dari Excel ---------- */
function imporRek(file) {
  if (!window.XLSX) { var _ar = arguments; return window.denganXlsx(function () { imporRek.apply(null, _ar); }); }
  if (!window.XLSX) { alert('Alat Excel belum termuat. Periksa internet lalu coba lagi.'); return; }
  var rd = new FileReader();
  rd.onload = function () {
    try {
      var wb = XLSX.read(new Uint8Array(rd.result), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]], A = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      var hi = -1, kol = {};
      for (var i = 0; i < Math.min(A.length, 10); i++) { var row = A[i].map(function (x) { return String(x).toLowerCase(); }); if (row.some(function (x) { return /nama/.test(x); }) && row.some(function (x) { return /rekening/.test(x); })) { hi = i; row.forEach(function (x, j) { if (/kunci/.test(x)) kol.k = j; else if (/pemilik/.test(x)) kol.p = j; else if (/nomor rekening|no\.? rek/.test(x)) kol.no = j; else if (/^nik/.test(x)) kol.nik = j; else if (/bank/.test(x)) kol.b = j; else if (/posyandu|poskesdes/.test(x) && kol.pos == null) kol.pos = j; else if (/^nama/.test(x) && kol.n == null) kol.n = j; }); break; } }
      if (hi < 0 || kol.no == null) throw new Error('Kolom "Nama" dan "Nomor Rekening" tidak ditemukan. Pakai berkas dari tombol Unduh Excel.');
      var L = daftarRek(), rows = [], salah = [], ganti = 0, tak = [];
      A.slice(hi + 1).forEach(function (r, i) {
        var nm = String(r[kol.n] || '').trim(); if (!nm) return;
        var no = String(r[kol.no] || '').replace(/[\s.\-']/g, ''), nik = kol.nik != null ? String(r[kol.nik] || '').replace(/[\s']/g, '') : '';
        if (!no && !nik) return;
        var k = kol.k != null ? String(r[kol.k] || '').trim() : '', c = L.filter(function (x) { return x.k === k; })[0];
        if (!c) { var pos = kol.pos != null ? String(r[kol.pos] || '').toLowerCase() : ''; var cc = L.filter(function (x) { return x.nama.toLowerCase() === nm.toLowerCase() && (!pos || x.pos.toLowerCase() === pos); }); c = cc.length === 1 ? cc[0] : null; }
        if (!c) { tak.push(nm); return; }
        if (no && !/^\d{6,20}$/.test(no)) { salah.push(nm + ' (rekening)'); return; }
        if (nik && !/^\d{16}$/.test(nik)) { salah.push(nm + ' (NIK)'); return; }
        var x = c.x || {};
        if (x.no && no && x.no !== no) ganti++;
        rows.push({ k: c.k, nama: c.nama, no: no || x.no || '', nik: nik || x.nik || '', bank: (kol.b != null ? String(r[kol.b] || '').trim() : '') || x.bank || '', pemilik: (kol.p != null ? String(r[kol.p] || '').trim() : '') || x.pemilik || '' });
      });
      modal('Impor rekening dari Excel', '<div class="kvl"><span>Siap diimpor</span><b>' + rows.length + ' kader</b></div>' + (ganti ? '<div class="kvl"><span>Mengganti nomor lama</span><b style="color:var(--a)">' + ganti + ' kader</b></div>' : '') +
        (salah.length ? '<div class="warnb">Dilewati karena format salah: ' + e(salah.slice(0, 10).join(', ')) + (salah.length > 10 ? ' dan ' + (salah.length - 10) + ' lainnya' : '') + '</div>' : '') +
        (tak.length ? '<div class="warnb">Nama tidak dikenali (tidak ada di SK): ' + e(tak.slice(0, 10).join(', ')) + (tak.length > 10 ? ' dan ' + (tak.length - 10) + ' lainnya' : '') + '</div>' : '') +
        (ganti ? '<label class="ck"><input type="checkbox" id="miY">Ganti juga ' + ganti + ' nomor rekening lama dengan nomor dari Excel</label>' : ''), 'Impor', function (w) {
          if (!rows.length) throw new Error('Tidak ada baris yang bisa diimpor');
          return kirim({ op: 'rekimpor', rows: rows, yakin: !!nilai(w, '#miY') }, 'Rekening diimpor.').then(function () { return muat(H.per && H.per.id); });
        });
    } catch (er) { alert(er.message); }
  };
  rd.readAsArrayBuffer(file);
}

/* ---------- Excel ---------- */
function unduhXls(nama, sheets) {
  if (!window.XLSX) { var _ar = arguments; return window.denganXlsx(function () { unduhXls.apply(null, _ar); }); }
  if (!window.XLSX) { alert('Alat Excel belum termuat. Periksa internet lalu coba lagi.'); return; }
  var wb = XLSX.utils.book_new();
  sheets.forEach(function (s) { var ws = XLSX.utils.aoa_to_sheet(s.rows); if (s.cols) ws['!cols'] = s.cols.map(function (w) { return { wch: w }; }); XLSX.utils.book_append_sheet(wb, ws, s.nama); });
  XLSX.writeFile(wb, nama);
}
function nmBerkas(s) { return s + ' ' + H.per.label.replace(/[^\w ]+/g, '').replace(/\s+/g, ' ') + '.xlsx'; }
function xlsDaftar() {
  var sh = JENIS.filter(function (j) { return total().j[j].n; }).map(function (j) {
    var no = 0, rows = [['No', 'Nomor Rekening', 'NIK', 'Nama', j === 'Poskesdes' ? 'Nama Poskesdes' : 'Nama Posyandu', 'Kelurahan', 'Bulan', 'Jumlah']];
    bayar().filter(function (r) { return r.jenis === j; }).forEach(function (r) { var x = rekOf(r) || {}; rows.push([++no, x.no || '', x.nik || '', r.nama.toUpperCase(), r.pos.toUpperCase(), 'KEL. ' + r.kel.toUpperCase(), r.bulan, bruto(r)]); });
    rows.push(['', '', '', 'TOTAL', '', '', '', total().j[j].bruto]);
    return { nama: j, rows: rows, cols: [5, 18, 20, 28, 18, 22, 7, 12] };
  });
  unduhXls(nmBerkas('Daftar Bayar Honor'), sh);
}
function xlsRekap() {
  var t = total(), r1 = [['No', 'Kecamatan', 'Posyandu & Poskesdes', 'Jumlah Kader', 'Jumlah Bulan', 'Insentif per Bulan', 'Jumlah Uang Diterima', 'Ket']];
  grupRekap().forEach(function (g, i) { r1.push([i + 1, 'PALU UTARA', JN_PANJANG[g.j].toUpperCase(), g.n, g.bulan, g.nom, g.jml, '']); });
  r1.push(['', '', 'JUMLAH', t.n, '', '', t.bruto, '']);
  var pk = perKel(), r2 = [['Kelurahan', 'Balita', 'Lansia', 'Poskesdes', 'Penerima', 'Total honor']];
  Object.keys(pk).forEach(function (k) { var x = pk[k]; r2.push([k, x.Balita, x.Lansia, x.Poskesdes, x.n, x.jml]); });
  r2.push(['Jumlah', t.j.Balita.n, t.j.Lansia.n, t.j.Poskesdes.n, t.n, t.bruto]);
  unduhXls(nmBerkas('Rekap Honor'), [{ nama: 'Rekap', rows: r1, cols: [5, 14, 22, 12, 12, 16, 20, 10] }, { nama: 'Per kelurahan', rows: r2, cols: [20, 8, 8, 10, 10, 16] }]);
}
var BANK_RAPI = { seabank: 'SeaBank', bri: 'BRI', bni: 'BNI', bca: 'BCA', bsi: 'BSI', btn: 'BTN', mandiri: 'Mandiri', bankmandiri: 'Mandiri', cimb: 'CIMB Niaga', cimbniaga: 'CIMB Niaga', permata: 'Permata', danamon: 'Danamon', mega: 'Mega', banksulteng: 'Bank Sulteng', sulteng: 'Bank Sulteng', btpn: 'BTPN', jago: 'Bank Jago', bankjago: 'Bank Jago' };
function bankRapi(b) { b = String(b || '').trim(); return BANK_RAPI[b.toLowerCase().replace(/[^a-z]/g, '')] || b; }
function ketBersih(t) { return String(t == null ? '' : t).replace(/\s*\[pengganti:[^\]]*\]\s*$/i, '').trim(); }
function ketPeng(t) { var m = String(t == null ? '' : t).match(/\[pengganti:\s*([^\]]*)\]\s*$/i); return m ? m[1].trim() : ''; }
function judulNama(t) { return String(t || '').toLowerCase().replace(/(^|[\s.'-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }
function cariPeng(t) { var a = ketPeng(t); if (a) return a; var m = ketBersih(t).match(/pengganti(?:\s+sementara)?\s*\(([^)]+)\)/i); return m ? judulNama(m[1].trim()) : ''; }
function rapiTeks(t) { t = ketBersih(t).replace(/[.\s]+$/, ''); if (t && /[A-Z]{4,}/.test(t) && t === t.toUpperCase()) t = t.toLowerCase(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }
/* Satu kalimat per potongan: alasan, lalu tujuan. "Honor" bila potongan sama dengan seluruh honor, selain itu "Potongan". */
/* Honor diteruskan: honor singgah di rekening perantara lalu diteruskan ke orang yang bekerja.
   Baris lama (sebelum ada jenis "teruskan") dikenali dari isiannya: jenis "Diteruskan lewat transfer" dengan keterangan rekening atau pengganti. */
function isTer(p) { if (p.tipe) return p.tipe === 'teruskan'; return /^(diteruskan|ditransfer)/i.test(p.jenis || '') && /rekening|ganti/i.test(ketBersih(p.ket)); }
function pengTer(p) { if (p.tipe === 'teruskan') return !!(p.akhir && p.akhir.peng) || /pengganti/i.test(p.jenis || ''); return /ganti/i.test(p.ket || '') || !!ketPeng(p.ket); }
function alasanTer(p) { return pengTer(p) ? 'Kader pengganti (SK belum diubah)' : 'Rekening kader bermasalah'; }
function akhirOf(p, r) {
  if (p.akhir && p.akhir.nama) return p.akhir;
  var pg = pengTer(p); return { nama: pg ? (cariPeng(p.ket) || '') : ((r && r.nama) || p.nama || ''), bank: '', no: '', peng: pg };
}
function sama(a, b) { return String(a || '').toLowerCase().replace(/[^a-z0-9]/g, '') === String(b || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function terList() { return ((H.per && H.per.potongan) || []).filter(isTer); }
function adaTer() { return terList().length > 0; }
/* Teks kaya sederhana: bagian di antara ** dicetak tebal (di layar, PDF), dibuang tandanya di Excel. */
function kayaHtml(t) { return String(t).split('**').map(function (x, i) { return i % 2 ? '<b>' + e(x) + '</b>' : e(x); }).join(''); }
function polos(t) { return String(t).replace(/\*\*/g, ''); }
function kalimatPot(p, r) {
  var penuh = !!r && p.nom >= bruto(r), rk = r ? rekOf(r) : null, tanpaRek = !!r && !(rk && rk.no);
  var nama = String((p.ke && p.ke.nama) || '').toUpperCase(), rekT = bankRapi(p.ke && p.ke.bank) + ': ' + ((p.ke && p.ke.no) || '');
  if (isTer(p)) {
    var a = akhirOf(p, r), kata = penuh ? 'Honor' : 'Honor sebesar Rp' + ang(p.nom).replace(/,/g, '.'), lewat = ' diteruskan melalui rekening perantara atas nama **' + nama + '**, ' + rekT;
    var cat = p.tipe && p.ket && p.ket !== p.jenis ? ' ' + rapiTeks(p.ket) + '.' : '';
    if (pengTer(p)) return kata + lewat + ', untuk kader pengganti sementara' + (a.nama ? ' (**' + a.nama + '**)' : '') + '. SK belum diubah.' + cat;
    var sendiri = !r || sama(a.nama, r.nama);
    return (tanpaRek ? 'Rekening kader belum tersedia. ' : 'Rekening kader bermasalah. ') + kata + lewat + ', ' + (sendiri ? 'ke rekening kader sendiri' : 'ke rekening atas nama **' + String(a.nama).toUpperCase() + '**') + (a.no ? ' (' + bankRapi(a.bank) + ': ' + a.no + ')' : '') + '.' + cat;
  }
  var kataP = penuh ? 'Honor' : 'Potongan';
  var jn = /^(diteruskan|diserahkan|tunai|transfer)/i.test(p.jenis || '') ? '' : rapiTeks(p.jenis), kt = rapiTeks(p.ket), alasan;
  if (!jn) alasan = kt; else if (!kt) alasan = jn; else alasan = jn.toLowerCase().split(/\s+/).every(function (w) { return kt.toLowerCase().indexOf(w) >= 0; }) ? kt : jn + ', ' + (/^[A-Z][a-z]/.test(kt) ? kt.charAt(0).toLowerCase() + kt.slice(1) : kt);
  var out = [];
  if (tanpaRek) out.push('Rekening kader belum tersedia.');
  if (alasan && !(tanpaRek && /rekening/i.test(alasan))) out.push(alasan + '.');
  if (p.tujuan === 'tunai') out.push(kataP + ' diserahkan tunai kepada **' + nama + '**.');
  else out.push(kataP + ' ditransfer ke rekening atas nama **' + nama + '**, ' + rekT + '.');
  return out.join(' ');
}
function ketPot(k) { var r = bayar().filter(function (x) { return x.k === k; })[0]; return potOf(k).map(function (p) { return kalimatPot(p, r); }).join(' '); }
function ketPolos(k) { return polos(ketPot(k)); }
function xlsTransfer() {
  var rows = [['No', 'Jenis', 'Nomor Rekening', 'Bank', 'Nama', 'Nama Posyandu', 'Kelurahan', 'Bulan', 'Honor', 'Potongan / Diteruskan', 'Keterangan (honor diteruskan atau potongan)', 'Jumlah Ditransfer ke Kader']];
  JENIS.forEach(function (j) { var no = 0; bayar().filter(function (r) { return r.jenis === j; }).forEach(function (r) { var x = rekOf(r) || {}; rows.push([++no, JN_PANJANG[j], x.no || 'rekening belum ada', x.bank || '', r.nama.toUpperCase(), r.pos.toUpperCase(), r.kel.toUpperCase(), r.bulan, bruto(r), potSum(r.k), ketPolos(r.k), bruto(r) - potSum(r.k)]); }); });
  var t = total(); rows.push(['', 'JUMLAH', '', '', '', '', '', '', t.bruto, t.pot, '', t.bruto - t.pot]);
  unduhXls(nmBerkas('Daftar Transfer Honor'), [{ nama: 'Daftar transfer', rows: rows, cols: [5, 16, 18, 12, 26, 18, 18, 6, 11, 10, 50, 14] }]);
}
function xlsRek() {
  if (!window.XLSX) { var _ar = arguments; return window.denganXlsx(function () { xlsRek.apply(null, _ar); }); }
  var rows = [['Kunci (jangan diubah)', 'Nama', 'Posyandu / Poskesdes', 'Jenis', 'Kelurahan', 'Nama Bank', 'Nomor Rekening', 'Nama Pemilik Rekening', 'NIK']];
  daftarRek().forEach(function (r) { var x = r.x || {}; rows.push([r.k, r.nama, r.pos, r.jenis, r.kel, x.bank || '', x.no || '', x.pemilik || '', x.nik || '']); });
  if (!window.XLSX) { alert('Alat Excel belum termuat.'); return; }
  var ws = XLSX.utils.aoa_to_sheet(rows);
  for (var i = 2; i <= rows.length; i++) ['G', 'I'].forEach(function (c) { var a = ws[c + i]; if (a) { a.t = 's'; a.v = String(a.v); a.z = '@'; } });
  ws['!cols'] = [20, 26, 18, 10, 18, 14, 20, 26, 20].map(function (w) { return { wch: w }; });
  var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Rekening'); XLSX.writeFile(wb, 'Rekening Kader Posyandu.xlsx');
}
function xlsRiwayat() { unduhXls(nmBerkas('Riwayat Honor'), [{ nama: 'Riwayat', rows: [['Waktu', 'Oleh', 'Periode', 'Perubahan', 'Nilai lama', 'Nilai baru']].concat((H.rw || []).map(function (x) { return [x.w, x.u, x.per, x.a, x.l, x.b]; })), cols: [17, 10, 9, 70, 20, 20] }]); }

/* ---------- PDF (pdf-lib) ---------- */
var PDFP = null;
function pdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (PDFP) return PDFP;
  PDFP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'pdf-lib.min.js?v=1171'; s.onload = function () { window.PDFLib ? res(window.PDFLib) : (PDFP = null, rej(new Error('Alat PDF tidak termuat'))); }; s.onerror = function () { PDFP = null; rej(new Error('Alat PDF belum bisa dimuat. Periksa internet.')); }; document.head.appendChild(s); });
  return PDFP;
}
function win(t) { return String(t == null ? '' : t).replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/•/g, '*').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?'); }
/* Alat gambar halaman sederhana: teks dengan potong baris, kotak, dan tabel. */
function Kanvas(L, doc, F, ukuran) {
  var K = { doc: doc, F: F, W: ukuran[0], Hh: ukuran[1], pg: null, y: 0 };
  K.baru = function () { K.pg = doc.addPage(ukuran); K.y = K.Hh - 40; return K.pg; };
  K.lebar = function (t, f, s) { return f.widthOfTextAtSize(win(t), s); };
  K.teks = function (t, x, y, o) { o = o || {}; var f = o.b ? F.b : (o.f || F.r), s = o.s || 9, tt = win(t), w = f.widthOfTextAtSize(tt, s); var xx = o.al === 'c' ? x - w / 2 : o.al === 'r' ? x - w : x; K.pg.drawText(tt, { x: xx, y: y, size: s, font: f, color: L.rgb(0, 0, 0) }); if (o.u) K.pg.drawLine({ start: { x: xx, y: y - 1.5 }, end: { x: xx + w, y: y - 1.5 }, thickness: .6, color: L.rgb(0, 0, 0) }); return w; };
  K.potong = function (t, f, s, maks) {
    var kata = win(t).split(/\s+/), out = [], b = '';
    kata.forEach(function (k) { var c = b ? b + ' ' + k : k; if (f.widthOfTextAtSize(c, s) <= maks || !b) b = c; else { out.push(b); b = k; } while (f.widthOfTextAtSize(b, s) > maks && b.length > 1) { var i = b.length; while (i > 1 && f.widthOfTextAtSize(b.slice(0, i), s) > maks) i--; out.push(b.slice(0, i)); b = b.slice(i); } });
    if (b) out.push(b); return out.length ? out : [''];
  };
  K.kotak = function (x, y, w, h, o) { o = o || {}; K.pg.drawRectangle({ x: x, y: y, width: w, height: h, borderColor: o.garis === false ? undefined : L.rgb(0, 0, 0), borderWidth: o.garis === false ? 0 : .6, color: o.isi ? L.rgb(o.isi[0], o.isi[1], o.isi[2]) : undefined }); };
  return K;
}
function ttdBlok(K, x, y, judul, nama, nip, o) {
  o = o || {}; var s = o.s || 9.5, l = judul.split('\n');
  l.forEach(function (t, i) { K.teks(t, x, y - i * 12, { al: 'c', s: s }); });
  var yn = y - l.length * 12 - (o.ruang || 46);
  K.teks(nama || '....................................', x, yn, { al: 'c', s: s, b: true, u: !!nama });
  if (nip !== null) K.teks(nip ? 'NIP. ' + nip : 'NIP. ....................................', x, yn - 12, { al: 'c', s: s });
  return yn - 12;
}
function bulanJudul() { var b = H.per.bulan; return b.length === 1 ? BLN[+b[0].slice(5) - 1].toUpperCase() : (BLN[+b[0].slice(5) - 1] + ' S.D. ' + BLN[+b[b.length - 1].slice(5) - 1]).toUpperCase(); }
function tahunPer() { return String(H.per.bulan[H.per.bulan.length - 1]).slice(0, 4); }
/* Mengunduh PDF daftar bayar otomatis dicatat sebagai "dibuat" dan "dicetak" (tidak ada lagi tombol tandai dicetak). */
function tandaiDibuat() {
  if (!H.per || kunci() || st().cetak) return;
  (st().dbt ? Promise.resolve() : kirim({ op: 'langkah', l: 'dbt' })).then(function () { return kirim({ op: 'langkah', l: 'cetak' }); }).catch(function () { });
}

/* Ukuran kertas yang dipilih (A4 atau F4). Semua isi PDF dihitung dari ukuran ini: lebar ikut sx, tinggi ikut sy. */
var KRT = 'A4';
function kp() { return window.Kertas ? Kertas.ukuran(KRT, false) : [595.28, 841.89]; }
function kl() { return window.Kertas ? Kertas.ukuran(KRT, true) : [841.89, 595.28]; }
function pdfDaftarBayar(doc, L, F) {
  var c = H.d.cfg.ttd, A4 = kp(), sx = A4[0] / 595.28, sy = A4[1] / 841.89, K = Kanvas(L, doc, F, A4), M = 30 * sx;
  var kol = [['NO', 20], ['NOMOR\nREKENING', 66], ['NIK', 74], ['NAMA', 92], ['NAMA\nPOSYANDU', 62], ['ALAMAT', 66], ['', 12], ['', 24], ['', 49], ['TANDA TANGAN', 70.28]];
  kol.forEach(function (k) { k[1] *= sx; });
  var X = [M]; kol.forEach(function (k) { X.push(X[X.length - 1] + k[1]); });
  JENIS.forEach(function (j) {
    var rows = bayar().filter(function (r) { return r.jenis === j; }); if (!rows.length) return;
    var judul = j === 'Poskesdes' ? 'KADER POSKESDES' : 'KADER ' + JN_PANJANG[j].toUpperCase();
    var kepala = function (pertama) {
      K.baru();
      if (pertama) { K.teks(judul, A4[0] / 2, K.y, { al: 'c', b: true, s: 11 }); K.teks('KECAMATAN PALU UTARA TAHUN ' + tahunPer(), A4[0] / 2, K.y - 14, { al: 'c', b: true, s: 11 }); K.y -= 36; K.teks('BULAN', M + 22, K.y, { b: true, s: 9 }); K.teks(': ' + bulanJudul(), M + 70, K.y, { s: 9 }); K.y -= 8; }
      var hh = 26, y0 = K.y - hh;
      for (var i = 0; i < kol.length; i++) K.kotak(X[i], y0, kol[i][1], hh, { isi: [.9, .9, .9] });
      K.kotak(X[6], y0, X[9] - X[6], hh, { isi: [.9, .9, .9] });
      kol.forEach(function (k, i) { if (i >= 6 && i <= 8) return; var ls = (j === 'Poskesdes' && i === 4 ? 'NAMA\nPOSKESDES' : k[0]).split('\n'); ls.forEach(function (t, q) { K.teks(t, X[i] + k[1] / 2, y0 + hh / 2 + (ls.length - 1) * 4.5 - q * 9 - 3, { al: 'c', b: true, s: 7.5 }); }); });
      K.teks('JUMLAH YANG', (X[6] + X[9]) / 2, y0 + hh / 2 + 1.5, { al: 'c', b: true, s: 7.5 }); K.teks('DITERIMA', (X[6] + X[9]) / 2, y0 + hh / 2 - 7.5, { al: 'c', b: true, s: 7.5 });
      K.y = y0;
    };
    kepala(true);
    var rh = 21 * sy, grupAwal = 0, no = 0;
    var tutupGrup = function (dari, sampai, r) { if (!r || dari - sampai < 1) return; var yA = dari, yB = sampai; K.kotak(X[4], yB, kol[4][1], yA - yB); K.kotak(X[5], yB, kol[5][1], yA - yB);
      var ym = (yA + yB) / 2, l1 = K.potong(r.pos.toUpperCase(), F.b, 7.5, kol[4][1] - 4), l2 = K.potong((j === 'Poskesdes' ? 'KELURAHAN ' : 'KEL. ') + r.kel.toUpperCase(), F.r, 7.5, kol[5][1] - 4);
      l1.forEach(function (t, i) { K.teks(t, X[4] + kol[4][1] / 2, ym + (l1.length - 1) * 4.5 - i * 9 - 3, { al: 'c', b: true, s: 7.5 }); });
      l2.forEach(function (t, i) { K.teks(t, X[5] + kol[5][1] / 2, ym + (l2.length - 1) * 4.5 - i * 9 - 3, { al: 'c', s: 7.5 }); }); };
    var gA = K.y, gR = null;
    rows.forEach(function (r) {
      if (K.y - rh < 150 && K.y - rh < 60 + 0) { }
      if (K.y - rh < 46 * sy) { tutupGrup(gA, K.y, gR); kepala(false); gA = K.y; }
      if (gR && (gR.pos !== r.pos || gR.kel !== r.kel)) { tutupGrup(gA, K.y, gR); gA = K.y; }
      gR = r; no++;
      var y = K.y - rh, x = rekOf(r) || {};
      [0, 1, 2, 3, 6, 7, 8, 9].forEach(function (i) { K.kotak(X[i], y, kol[i][1], rh, (i === 1 && !x.no) || (i === 2 && !x.nik) ? { isi: [.75, .75, .75] } : null); });
      var ty = y + rh / 2 - 3;
      K.teks(String(no), X[0] + 10, ty, { al: 'c', s: 7.5 }); if (x.no) K.teks(x.no, X[1] + 3, ty, { s: 7.5 }); if (x.nik) K.teks(x.nik, X[2] + 3, ty, { s: 7.5 });
      var nl = K.potong(r.nama.toUpperCase(), F.r, 7.5, kol[3][1] - 5); nl.slice(0, 2).forEach(function (t, i) { K.teks(t, X[3] + 3, ty + (Math.min(nl.length, 2) - 1) * 4 - i * 8, { s: 7.5 }); });
      K.teks(String(r.bulan), X[6] + 6, ty, { al: 'c', s: 7.5 }); K.teks('Bulan', X[7] + 2, ty, { s: 7.5 }); K.teks(ang(bruto(r)), X[9] - 3, ty, { al: 'r', s: 7.5 });
      K.teks(String(no), no % 2 ? X[9] + 3 : X[10] - 3, ty, { al: no % 2 ? 'l' : 'r', s: 7 });
      K.y = y;
    });
    tutupGrup(gA, K.y, gR);
    var yt = K.y - 16; K.kotak(X[0], yt, X[8] - X[0], 16); K.kotak(X[8], yt, kol[8][1], 16); K.kotak(X[9], yt, kol[9][1], 16);
    K.teks('TOTAL', (X[0] + X[8]) / 2, yt + 5, { al: 'c', b: true, s: 8 }); K.teks(ang(total().j[j].bruto), X[9] - 3, yt + 5, { al: 'r', b: true, s: 8 });
    K.y = yt;
    if (K.y < 230 * sy) { K.baru(); }
    var yb = K.y - 30;
    ttdBlok(K, 160 * sx, yb, 'Pejabat Pelaksana Teknis Kegiatan\nPPTK', c.pptk.nama, c.pptk.nip);
    ttdBlok(K, 435 * sx, yb, 'Bendahara Pengeluaran\n ', c.bendahara.nama, c.bendahara.nip);
    ttdBlok(K, A4[0] / 2, yb - 100 * sy, 'Mengetahui\nCAMAT PALU UTARA', c.camat.nama, c.camat.nip);
  });
}
function pdfRekap(doc, L, F) {
  var c = H.d.cfg.ttd, A4 = kp(), sx = A4[0] / 595.28, sy = A4[1] / 841.89, K = Kanvas(L, doc, F, A4), t = total(); K.baru();
  ['REKAPITULASI PEMBAYARAN INSENTIF KADER POSYANDU & KADER POSKESDES', 'DI 5 KELURAHAN KECAMATAN PALU UTARA KOTA PALU', 'BULAN ' + bulanJudul() + ' ' + tahunPer()].forEach(function (s, i) { K.teks(s, A4[0] / 2, K.y - 10 - i * 14, { al: 'c', b: true, s: 10.5 }); });
  var M = 40 * sx, kol = [22, 62, 110, 52, 52, 60, 88, 69.28].map(function (w) { return w * sx; }), X = [M]; kol.forEach(function (w) { X.push(X[X.length - 1] + w); });
  var y = K.y - 70, h1 = 14, h2 = 30;
  [[0, 'NO'], [1, 'KECAMATAN'], [2, 'POSYANDU &\nPOSKESDES'], [6, 'JUMLAH UANG\nDITERIMA'], [7, 'KET']].forEach(function (a) { K.kotak(X[a[0]], y - h1 - h2, kol[a[0]], h1 + h2, { isi: [.9, .9, .9] }); var ls = a[1].split('\n'); ls.forEach(function (s, q) { K.teks(s, X[a[0]] + kol[a[0]] / 2, y - (h1 + h2) / 2 + (ls.length - 1) * 4.5 - q * 9 - 3, { al: 'c', b: true, s: 7.5 }); }); });
  K.kotak(X[3], y - h1, X[6] - X[3], h1, { isi: [.9, .9, .9] }); K.teks('JUMLAH', (X[3] + X[6]) / 2, y - h1 + 4, { al: 'c', b: true, s: 7.5 });
  [[3, 'JUMLAH\nKADER'], [4, 'JUMLAH\nBULAN'], [5, 'INSENTIF\nPER BULAN']].forEach(function (a) { K.kotak(X[a[0]], y - h1 - h2, kol[a[0]], h2, { isi: [.9, .9, .9] }); var ls = a[1].split('\n'); ls.forEach(function (s, q) { K.teks(s, X[a[0]] + kol[a[0]] / 2, y - h1 - h2 / 2 + 4.5 - q * 9 - 3, { al: 'c', b: true, s: 7.5 }); }); });
  y -= h1 + h2;
  var G = grupRekap(), rh = 14 * sy, tb = 4 * sy, yA = y;
  G.forEach(function (g, i) {
    var yy = y - rh; [0, 2, 3, 4, 5, 6, 7].forEach(function (q) { K.kotak(X[q], yy, kol[q], rh); });
    K.teks(String(i + 1), X[0] + 11, yy + tb, { al: 'c', s: 8 }); K.teks(JN_PANJANG[g.j].toUpperCase(), X[2] + 3, yy + tb, { s: 8 }); K.teks(String(g.n), X[3] + kol[3] / 2, yy + tb, { al: 'c', s: 8 });
    K.teks(String(g.bulan), X[4] + kol[4] / 2, yy + tb, { al: 'c', s: 8 }); K.teks(ang(g.nom), X[6] - 3, yy + tb, { al: 'r', s: 8 }); K.teks(ang(g.jml), X[7] - 3, yy + tb, { al: 'r', s: 8 });
    y = yy;
  });
  K.kotak(X[1], y, kol[1], yA - y); K.teks('PALU UTARA', X[1] + kol[1] / 2, (yA + y) / 2 - 3, { al: 'c', s: 8 });
  var yj = y - rh; [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (q) { K.kotak(X[q], yj, kol[q], rh); });
  K.teks('JUMLAH', X[2] + kol[2] / 2, yj + tb, { al: 'c', b: true, s: 8 }); K.teks(String(t.n), X[3] + kol[3] / 2, yj + tb, { al: 'c', b: true, s: 8 }); K.teks(ang(t.bruto), X[7] - 3, yj + tb, { al: 'r', b: true, s: 8 });
  var yb = yj - 50 * sy, tgl = st().rekap ? tglId(new Date(st().rekap)) : tglId();
  ttdBlok(K, 160 * sx, yb - 12, 'Lunas Bayar\nBendahara Pengeluaran', c.bendahara.nama, c.bendahara.nip);
  K.teks('Palu, ' + tgl, 430 * sx, yb, { al: 'c', s: 9.5 });
  ttdBlok(K, 430 * sx, yb - 12, 'Setuju Bayar\nPengguna Anggaran', c.camat.nama, c.camat.nip);
}
function pdfKwitansi(doc, L, F) {
  var c = H.d.cfg, k = kwData(), t = total(), A4 = kp(), sx = A4[0] / 595.28, sy = A4[1] / 841.89, K = Kanvas(L, doc, { r: F.tr, b: F.tb }, A4), M = 60 * sx, x1 = M + 118 * sx, x2 = x1 + 10, wv = A4[0] - M - x2; K.baru();
  var y = K.y - 20;
  var kv = function (lbl, val, o) { o = o || {}; K.teks(lbl, M, y, { s: 11 }); K.teks(':', x1, y, { s: 11 }); var ls = K.potong(val, o.b ? F.tb : F.tr, 11, o.w || wv); ls.forEach(function (s, i) { if (o.sorot) { var sw = F.tb.widthOfTextAtSize(win(s), 11); K.kotak(x2 - 1, y - i * 15 - 3, sw + 2, 14.5, { isi: o.sorot, garis: false }); } K.teks(s, x2, y - i * 15, { s: 11, b: o.b }); }); y -= ls.length * 15 + (o.sp || 4 * sy); };
  K.teks('Tahun', M, y, { s: 11 }); K.teks(':', x1, y, { s: 11 }); K.teks(k.tahun, x2, y, { s: 11 }); K.teks('Sumber Dana: ' + k.sumber, A4[0] - M, y, { al: 'r', s: 11 }); y -= 19;
  kv('Kode Rekening', c.kw.kodeRek); kv('Program', c.kw.program); kv('Kegiatan', c.kw.kegiatan); kv('Sub Kegiatan', c.kw.subKegiatan); kv('Belanja', c.kw.belanja);
  y -= 26 * sy; K.teks('KWITANSI PENERIMAAN', A4[0] / 2, y, { al: 'c', b: true, s: 12.5, u: true }); y -= 14;
  if (k.nomor) { K.teks('Nomor: ' + k.nomor, A4[0] / 2, y, { al: 'c', s: 10.5 }); } y -= 26 * sy;
  kv('Sudah Terima Dari', k.dari, { sp: 10 * sy }); kv('Uang Sebesar', terbilang(t.bruto), { sp: 10 * sy }); kv('Untuk Pembayaran', k.untuk, { sp: 10 * sy }); kv('Terbilang', 'Rp. ' + ang(t.bruto).replace(/,/g, '.') + ',-', { sorot: [.66, .82, .52], b: true });
  var yb = y - 50 * sy;
  ttdBlok(K, 135 * sx, yb, 'Pejabat Pelaksana Teknis Kegiatan\nPPTK', c.ttd.pptk.nama, c.ttd.pptk.nip, { s: 10 });
  ttdBlok(K, 300 * sx, yb, 'Lunas Bayar\nBendahara Pengeluaran', c.ttd.bendahara.nama, c.ttd.bendahara.nip, { s: 10 });
  K.teks('Palu, ' + k.tgl, 465 * sx, yb + 12, { al: 'c', s: 10 }); K.teks('Yang Menerima', 465 * sx, yb, { al: 'c', s: 10 });
  K.kotak(445 * sx, yb - 48, 40, 30, { isi: null }); K.teks('materai', 465 * sx, yb - 36, { al: 'c', s: 7 });
  K.teks(k.penerima || '....................', 465 * sx, yb - 70, { al: 'c', s: 10, b: true });
  ttdBlok(K, A4[0] / 2, yb - 120 * sy, 'Mengetahui\nCAMAT PALU UTARA', c.ttd.camat.nama, c.ttd.camat.nip, { s: 10 });
}
var PINK = [.98, .87, .91], KUNING = [1, .95, .77];
/* Memotong teks kaya (bagian **tebal**) menjadi baris sesuai lebar kolom. Setiap baris berisi kata, setiap kata berisi potongan {t, b}. */
function potongKaya(K, F, teks, sz, maks) {
  var tok = [], tebal = false, spasi = true;
  String(teks).split('**').forEach(function (bag, i) {
    if (i) tebal = !tebal;
    var re = /(\s*)(\S+)/g, m, awal = true;
    while ((m = re.exec(bag))) { tok.push({ t: m[2], b: tebal, sp: awal ? (m[1].length > 0 || spasi) : true }); awal = false; }
    if (bag !== '') spasi = /\s$/.test(bag);
  });
  var kata = []; tok.forEach(function (x) { if (x.sp || !kata.length) kata.push([x]); else kata[kata.length - 1].push(x); });
  var lb = function (kt) { return kt.reduce(function (s, x) { return s + K.lebar(x.t, x.b ? F.b : F.r, sz); }, 0); }, sp = K.lebar(' ', F.r, sz);
  var out = [], bar = [], w = 0;
  kata.forEach(function (kt) { var wk = lb(kt); if (bar.length && w + sp + wk > maks) { out.push(bar); bar = []; w = 0; } w += (bar.length ? sp : 0) + wk; bar.push(kt); });
  if (bar.length) out.push(bar);
  return out.length ? out : [[]];
}
function gambarKaya(K, F, bar, x, y, sz) {
  var sp = K.lebar(' ', F.r, sz);
  bar.forEach(function (kt, i) { if (i) x += sp; kt.forEach(function (p) { K.teks(p.t, x, y, { s: sz, b: p.b }); x += K.lebar(p.t, p.b ? F.b : F.r, sz); }); });
}
function pdfTransfer(doc, L, F) {
  var A4 = kl(), sx = A4[0] / 841.89, sy = A4[1] / 595.28, K = Kanvas(L, doc, F, A4), M = 28 * sx, t = total();
  var kol = [['NO', 22], ['NOMOR REKENING', 78], ['NAMA', 110], ['NAMA POSYANDU', 80], ['KELURAHAN', 76], ['BLN', 24], ['HONOR', 48], ['POTONGAN /\nDITERUSKAN', 50], ['KETERANGAN\n(honor diteruskan atau potongan)', 214], ['JUMLAH DITRANSFER\nKE KADER', 83.89]];
  kol.forEach(function (k) { k[1] *= sx; });
  var X = [M]; kol.forEach(function (k) { X.push(X[X.length - 1] + k[1]); });
  var hal = 0;
  var kepala = function (pertama) {
    K.baru(); hal++;
    if (pertama) { K.teks('DAFTAR TRANSFER HONOR KADER POSYANDU BALITA, POSYANDU LANSIA DAN KADER POSKESDES', A4[0] / 2, K.y, { al: 'c', b: true, s: 11 }); K.teks('5 KELURAHAN KECAMATAN PALU UTARA - BULAN ' + bulanJudul() + ' ' + tahunPer(), A4[0] / 2, K.y - 14, { al: 'c', b: true, s: 11 });
      K.teks('Untuk Bendahara Pengeluaran - dana masuk rekening kantor: Rp' + ang(st().danaJml || t.bruto).replace(/,/g, '.'), M, K.y - 32, { s: 8.5 });
      var lx = M; [[PINK, 'Honor diteruskan melalui rekening perantara'], [KUNING, 'Potongan (pinjaman, cicilan, iuran)'], [[.75, .75, .75], 'Kader tanpa nomor rekening']].forEach(function (g) { K.kotak(lx, K.y - 47, 16, 8, { isi: g[0] }); K.teks(g[1], lx + 20, K.y - 46, { s: 7.5 }); lx += 28 + K.lebar(g[1], F.r, 7.5); });
      K.y -= 54; }
    var hh = 24, y0 = K.y - hh; kol.forEach(function (k, i) { K.kotak(X[i], y0, k[1], hh, { isi: [.9, .9, .9] }); var ls = k[0].split('\n'); ls.forEach(function (s, q) { K.teks(s, X[i] + k[1] / 2, y0 + hh / 2 + (ls.length - 1) * 4.5 - q * 9 - 3, { al: 'c', b: true, s: 7 }); }); });
    K.y = y0; K.teks('Hal. ' + hal, A4[0] - M, 18, { al: 'r', s: 7.5 });
  };
  kepala(true);
  var baris = function (sel, o) {
    o = o || {}; var ket = o.ket ? potongKaya(K, F, o.ket, 6.8, kol[8][1] - 6) : [[]], rh = Math.max(14 * sy, ket.length * 8 + 6);
    if (K.y - rh < 30) kepala(false);
    var y = K.y - rh;
    if (o.grp) { K.kotak(X[0], y, X[10] - X[0], rh, { isi: [.94, .94, .94] }); K.teks(o.grp, X[0] + 4, y + 4, { b: true, s: 7.5 }); K.y = y; return; }
    kol.forEach(function (k, i) { K.kotak(X[i], y, k[1], rh, (i === 1 && o.abu) ? { isi: [.75, .75, .75] } : (o.warna ? { isi: o.warna } : null)); });
    var ty = y + rh - 10;
    sel.forEach(function (v, i) { if (v === '' || v == null || i === 8) return; var al = (i >= 6 && i !== 8) || i === 9 ? 'r' : (i === 0 || i === 5 ? 'c' : 'l'); K.teks(String(v), al === 'r' ? X[i + 1] - 3 : al === 'c' ? X[i] + kol[i][1] / 2 : X[i] + 3, ty, { al: al, s: 7, b: o.b }); });
    ket.forEach(function (bar, q) { gambarKaya(K, F, bar, X[8] + 3, ty - q * 8, 6.8); });
    K.y = y;
  };
  var hur = { Balita: 'A', Lansia: 'B', Poskesdes: 'C' }, tanpa = 0;
  JENIS.forEach(function (j) {
    var rows = bayar().filter(function (r) { return r.jenis === j; }); if (!rows.length) return;
    baris(null, { grp: hur[j] + '. ' + (j === 'Poskesdes' ? 'KADER POSKESDES' : JN_PANJANG[j].toUpperCase()) });
    rows.forEach(function (r, i) {
      var x = rekOf(r) || {}, p = potSum(r.k), b = bruto(r); if (!x.no) tanpa++;
      baris([i + 1, x.no || '', r.nama.toUpperCase(), r.pos.toUpperCase(), r.kel.toUpperCase(), r.bulan, ang(b), p ? ang(p) : '-', '', ang(b - p)], { ket: p ? ketPot(r.k) : (x.no ? '' : 'rekening belum ada'), abu: !x.no, warna: p ? (potOf(r.k).some(isTer) ? PINK : KUNING) : null });
    });
    var g = t.j[j]; baris(['', '', 'Jumlah ' + JN_PANJANG[j] + ' (' + g.n + ' kader)', '', '', '', ang(g.bruto), ang(g.pot), '', ang(g.bruto - g.pot)], { b: true });
  });
  if (K.y < 190 * sy) kepala(false);
  var y = K.y - 24, w = [190, 72, 98, 96].map(function (v) { return v * sx; }), XX = [M]; w.forEach(function (v) { XX.push(XX[XX.length - 1] + v); });
  var PP = H.per.potongan || [], Tt = PP.filter(isTer), Qq = PP.filter(function (p) { return !isTer(p); }), jm = function (a) { return a.reduce(function (x, p) { return x + p.nom; }, 0); };
  var kq = {}; Qq.forEach(function (p) { kq[p.k] = 1; });
  var pr = {}; Tt.forEach(function (p) { pr[(p.ke.nama || '').toUpperCase() + ', ' + bankRapi(p.ke.bank) + ' ' + p.ke.no] = 1; });
  var perL = Object.keys(pr).length === 1 ? Object.keys(pr)[0] : '';
  var rr = [['RINGKASAN', '', '', ''], ['Jenis', 'Honor', 'Potongan / diteruskan', 'Ditransfer ke kader']];
  JENIS.forEach(function (j) { var g = t.j[j]; if (g.n) rr.push([JN_PANJANG[j] + ' (' + g.n + ')', ang(g.bruto), ang(g.pot), ang(g.bruto - g.pot)]); });
  rr.push(['JUMLAH (' + t.n + ' kader)', ang(t.bruto), ang(t.pot), ang(t.bruto - t.pot)]);
  var ekor = [];
  if (Tt.length) ekor.push({ t: 'Honor diteruskan melalui rekening perantara' + (perL ? ' (' + perL + ')' : '') + ', ' + Tt.length + ' kader', v: ang(jm(Tt)), w: PINK });
  if (Qq.length || !Tt.length) ekor.push({ t: 'Potongan yang diteruskan sesuai keterangan, ' + Object.keys(kq).length + ' kader', v: ang(jm(Qq)), w: Qq.length ? KUNING : null });
  ekor.push({ t: 'TOTAL DANA (= dana masuk rekening kantor)', v: ang(t.bruto), b: true });
  rr.forEach(function (r, i) {
    var yy = y - 14;
    if (i === 0) { K.kotak(XX[0], yy, XX[4] - XX[0], 14, { isi: [.94, .94, .94] }); K.teks(r[0], XX[0] + 3, yy + 4, { b: true, s: 7.5 }); }
    else r.forEach(function (v, q) { K.kotak(XX[q], yy, w[q], 14, i === 1 ? { isi: [.9, .9, .9] } : null); K.teks(v, q ? XX[q + 1] - 3 : XX[q] + 3, yy + 4, { al: q ? 'r' : 'l', s: 7.5, b: i === 1 || i === rr.length - 1 }); });
    y = yy;
  });
  ekor.forEach(function (x) {
    var yy = y - 14, lb = XX[3] - XX[0] - 6, sz = K.lebar(x.t, x.b ? F.b : F.r, 7.5) > lb ? 6.3 : 7.5;
    K.kotak(XX[0], yy, XX[3] - XX[0], 14, x.w ? { isi: x.w } : null); K.kotak(XX[3], yy, w[3], 14, x.w ? { isi: x.w } : null);
    K.teks(x.t, XX[0] + 3, yy + 4, { s: sz, b: !!x.b }); K.teks(x.v, XX[4] - 3, yy + 4, { al: 'r', s: 7.5, b: !!x.b }); y = yy;
  });
  K.teks('Kader tanpa nomor rekening: ' + tanpa + ' orang (baris abu-abu) - mohon arahan bendahara.', M, y - 16, { s: 8 });
  K.teks('Palu, ' + tglId(), M, y - 30, { s: 8 });
}
/* ---------- PDF bukti penerusan honor: halaman 1 ringkasan, lalu 2 foto bukti per halaman ---------- */
function tglPendek(t) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || '')); return m ? (+m[3]) + ' ' + BLN[+m[2] - 1].slice(0, 3) + ' ' + m[1] : String(t || ''); }
function lewatTeks(f) { return !f ? '' : f.src === 'hp' ? 'HP' : f.src === 'telegram' ? 'Telegram' : 'Komputer'; }
function bytesDariB64(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function ambilBuktiSatu(pid, ulang) {
  return ambil('bukti', { per: H.per.id, pid: pid }).then(function (x) { if (!x || !x.b64) throw new Error('Bukti kosong'); return bytesDariB64(x.b64); })
    .catch(function (er) { if (ulang > 0) return ambilBuktiSatu(pid, ulang - 1); throw er; });
}
/* Foto diambil dari Drive satu per satu (tiga sekaligus). Satu yang gagal tidak menggagalkan PDF. */
function ambilBuktiSemua(daftar, prog) {
  var n = 0, i = 0, tot = daftar.length;
  if (prog) prog(0, tot);
  function jalan() {
    if (i >= tot) return Promise.resolve();
    var x = daftar[i++];
    return ambilBuktiSatu(x.p.id, 1).then(function (u) { x.bytes = u; }, function (er) { x.gagal = (er && er.message) || 'tidak bisa diambil'; })
      .then(function () { n++; if (prog) prog(n, tot); return jalan(); });
  }
  var w = []; for (var k = 0; k < Math.min(3, tot); k++) w.push(jalan());
  return Promise.all(w);
}
function sematBukti(doc, L, u) {
  if (u[0] === 0xFF && u[1] === 0xD8) return doc.embedJpg(u).then(function (g) { return { g: g, w: g.width, h: g.height }; });
  if (u[0] === 0x89 && u[1] === 0x50) return doc.embedPng(u).then(function (g) { return { g: g, w: g.width, h: g.height }; });
  if (u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44 && u[3] === 0x46) {
    return L.PDFDocument.load(u, { ignoreEncryption: true, updateMetadata: false }).then(function (s) {
      var n = s.getPageCount(); return doc.embedPage(s.getPage(0)).then(function (ep) { return { g: ep, w: ep.width, h: ep.height, hal: n, pdf: true }; });
    });
  }
  return Promise.reject(new Error('Jenis bukti tidak dikenal'));
}
function pdfBukti(doc, L, F, prog) {
  var A = kp(), sx = A[0] / 595.28, sy = A[1] / 841.89, K = Kanvas(L, doc, F, A), M = 32 * sx, tw = A[0] - 2 * M, BELUM = [1, .92, .92];
  var rOf = function (k) { return H.per.penerima.filter(function (x) { return x.k === k; })[0] || {}; };
  var it = terList().map(function (p, i) { var r = rOf(p.k); return { p: p, a: akhirOf(p, r), f: p.fw || null, no: i + 1 }; });
  var foto = it.filter(function (x) { return x.f && x.f.bukti; });
  return ambilBuktiSemua(foto, prog).then(function () {
    return foto.reduce(function (pr, x) {
      return pr.then(function () {
        if (!x.bytes) return;
        return sematBukti(doc, L, x.bytes).then(function (s) { x.s = s; }, function (er) { x.gagal = (er && er.message) || 'bukti tidak terbaca'; }).then(function () { x.bytes = null; });
      });
    }, Promise.resolve());
  }).then(function () {
    var kol = [['NO', 20], ['KADER DI SK', 112], ['PENERIMA AKHIR', 126], ['HONOR', 52], ['DITERUSKAN', 66], ['LEWAT', 52], ['BUKTI', 58]];
    var tot0 = kol.reduce(function (s, k) { return s + k[1]; }, 0); kol.forEach(function (k) { k[1] = k[1] / tot0 * tw; });
    var X = [M]; kol.forEach(function (k) { X.push(X[X.length - 1] + k[1]); });
    var rowH = 14 * sy, hdrH = 22 * sy, bawah = 46 * sy, yAwal = A[1] - 40 - 52 * sy, yLanjut = A[1] - 40, ekor = rowH + 74 * sy;
    /* bagi baris ke halaman ringkasan; baris terakhir selalu satu halaman dengan jumlahnya */
    var hal = [[]], y = yAwal - hdrH;
    it.forEach(function (x, i) {
      var perlu = rowH + (i === it.length - 1 ? ekor : 0);
      if (y - perlu < bawah && hal[hal.length - 1].length) { hal.push([]); y = yLanjut - hdrH; }
      hal[hal.length - 1].push(x); y -= rowH;
    });
    var nSum = hal.length;
    foto.forEach(function (x, j) { x.hal = nSum + 1 + Math.floor(j / 2); });
    var pr = {}; it.forEach(function (x) { pr[(x.p.ke.nama || '').toUpperCase() + ', ' + bankRapi(x.p.ke.bank) + ' ' + x.p.ke.no] = 1; });
    var jmH = it.reduce(function (s, x) { return s + x.p.nom; }, 0), sudah = it.filter(function (x) { return x.f; }), jmF = sudah.reduce(function (s, x) { return s + x.f.nom; }, 0);
    var beda = sudah.filter(function (x) { return x.f.nom !== x.p.nom; }).length, tanpa = sudah.length - foto.length, blm = it.length - sudah.length;
    /* halaman ringkasan */
    hal.forEach(function (baris, hi) {
      K.baru();
      if (hi === 0) {
        K.teks('BUKTI PENERUSAN HONOR KADER MELALUI REKENING PERANTARA', A[0] / 2, K.y, { al: 'c', b: true, s: 11 });
        K.teks('KECAMATAN PALU UTARA - HONOR ' + bulanJudul() + ' ' + tahunPer(), A[0] / 2, K.y - 14, { al: 'c', b: true, s: 11 });
        K.teks(rtPotongTeks('Rekening perantara: ' + Object.keys(pr).join('; '), F.r, 8.5, tw), M, K.y - 32, { s: 8.5 });
      }
      K.y = hi === 0 ? yAwal : yLanjut;
      var y0 = K.y - hdrH; kol.forEach(function (k, i) { K.kotak(X[i], y0, k[1], hdrH, { isi: [.9, .9, .9] }); K.teks(k[0], X[i] + k[1] / 2, y0 + hdrH / 2 - 3, { al: 'c', b: true, s: 7.5 }); }); K.y = y0;
      baris.forEach(function (x) {
        var yy = K.y - rowH;
        kol.forEach(function (k, i) { K.kotak(X[i], yy, k[1], rowH, x.f ? null : { isi: BELUM }); });
        var buk = !x.f ? 'belum' : x.f.bukti ? 'hal. ' + x.hal : 'tanpa bukti';
        var sel = [String(x.no), x.p.nama.toUpperCase(), x.a.nama || '-', ang(x.p.nom).replace(/,/g, '.'), x.f ? tglPendek(x.f.tgl) : 'belum', lewatTeks(x.f), buk];
        sel.forEach(function (v, i) {
          var al = i === 3 ? 'r' : (i === 0 || i === 4 || i === 6) ? 'c' : 'l', w = kol[i][1] - 6, tt = rtPotongTeks(v, F.r, 7.5, w);
          K.teks(tt, al === 'r' ? X[i + 1] - 3 : al === 'c' ? X[i] + kol[i][1] / 2 : X[i] + 3, yy + 4 * sy, { al: al, s: 7.5 });
        });
        K.y = yy;
      });
      if (hi === nSum - 1) {
        var yj = K.y - rowH;
        K.kotak(X[0], yj, X[3] - X[0], rowH, { isi: [.94, .94, .94] });
        kol.forEach(function (k, i) { if (i >= 3) K.kotak(X[i], yj, k[1], rowH, { isi: [.94, .94, .94] }); });
        K.teks('JUMLAH (' + it.length + ' kader)', X[0] + 3, yj + 4 * sy, { b: true, s: 7.5 }); K.teks(ang(jmH).replace(/,/g, '.'), X[4] - 3, yj + 4 * sy, { al: 'r', b: true, s: 7.5 });
        var yt = yj - 22 * sy;
        K.teks('Sudah diteruskan: ' + sudah.length + ' dari ' + it.length + ' kader, ' + rp(jmF), M, yt, { b: true, s: 9 });
        var hh = foto.length ? 'Foto bukti: ' + foto.length + ' (halaman ' + (nSum + 1) + ' sampai ' + (nSum + Math.ceil(foto.length / 2)) + ').' : 'Foto bukti: 0.';
        K.teks(hh + ' Tanpa foto bukti: ' + tanpa + '. Belum diteruskan: ' + blm + '.', M, yt - 13 * sy, { s: 8.5 });
        if (beda) K.teks('Nominal yang diteruskan berbeda dari honor pada ' + beda + ' baris (lihat keterangan di bawah foto).', M, yt - 26 * sy, { s: 8.5 });
      }
    });
    /* halaman foto: dua bukti sejajar per halaman */
    var gap = 16 * sx, cw = (tw - gap) / 2, capH = 62 * sy, capTop = A[1] - 44 * sy, imgTop = capTop - capH, boxH = imgTop - 40 * sy;
    for (var j = 0; j < foto.length; j += 2) {
      K.baru();
      K.teks('Bukti penerusan honor - Honor ' + H.per.label, M, A[1] - 28 * sy, { s: 8.5 });
      [0, 1].forEach(function (c) {
        var x = foto[j + c]; if (!x) return;
        var cx = M + c * (cw + gap), f = x.f;
        var kap = [[x.no + '. ' + x.p.nama.toUpperCase(), true, 9.5], ['Diteruskan ke ' + (x.a.nama || '-'), false, 9], [rp(f.nom) + ' · ' + tglPendek(f.tgl) + ' · ' + lewatTeks(f), false, 9]];
        if (f.ket) kap.push(['Catatan: ' + f.ket, false, 8]);
        if (x.s && x.s.hal > 1) kap.push(['Berkas PDF ' + x.s.hal + ' halaman, hanya halaman 1 ditampilkan', false, 8]);
        kap.forEach(function (l, q) { K.teks(rtPotongTeks(l[0], l[1] ? F.b : F.r, l[2], cw), cx, capTop - 9 - q * 11.5, { b: l[1], s: l[2] }); });
        if (x.s) {
          var sk = Math.min(cw / x.s.w, boxH / x.s.h), w = x.s.w * sk, h = x.s.h * sk, px = cx + (cw - w) / 2, py = imgTop - h;
          if (x.s.pdf) K.pg.drawPage(x.s.g, { x: px, y: py, width: w, height: h }); else K.pg.drawImage(x.s.g, { x: px, y: py, width: w, height: h });
          K.kotak(px, py, w, h);
        } else {
          var hb = Math.min(boxH, 150 * sy);
          K.kotak(cx, imgTop - hb, cw, hb, { isi: [.93, .93, .93] });
          K.teks('Bukti gagal diambil', cx + cw / 2, imgTop - hb / 2 + 4, { al: 'c', b: true, s: 10 });
          K.teks(rtPotongTeks(String(x.gagal || 'coba unduh lagi'), F.r, 8, cw - 12), cx + cw / 2, imgTop - hb / 2 - 10, { al: 'c', s: 8 });
        }
      });
    }
    /* kaki halaman */
    var n = doc.getPageCount();
    doc.getPages().forEach(function (pg, i) {
      var s2 = win('Hal. ' + (i + 1) + ' dari ' + n);
      pg.drawText(win('Dibuat dari Pantau Posyandu, ' + tglId()), { x: M, y: 18 * sy, size: 8, font: F.r, color: L.rgb(0, 0, 0) });
      pg.drawText(s2, { x: A[0] - M - F.r.widthOfTextAtSize(s2, 8), y: 18 * sy, size: 8, font: F.r, color: L.rgb(0, 0, 0) });
    });
  });
}
function pdfPenanda(doc, L, F, judul, isi) {
  var A4 = kp(), sx = A4[0] / 595.28, sy = A4[1] / 841.89, K = Kanvas(L, doc, F, A4); K.baru();
  K.kotak(60 * sx, 300 * sy, A4[0] - 120 * sx, 260 * sy, { isi: [.97, .97, .97] });
  K.teks(judul, A4[0] / 2, 520 * sy, { al: 'c', b: true, s: 15 });
  isi.forEach(function (s, i) { K.teks(s, A4[0] / 2, 480 * sy - i * 18, { al: 'c', s: 11 }); });
}
/* ---------- PDF rekap tahunan ---------- */
function rtPotongTeks(t, f, s, w) { t = String(t == null ? '' : t); if (f.widthOfTextAtSize(win(t), s) <= w) return t; while (t.length > 1 && f.widthOfTextAtSize(win(t) + '...', s) > w) t = t.slice(0, -1); return t + '...'; }
/* Tabel bergaris dengan kepala berulang di tiap halaman. kol: [{h, w, a}], rows: [{c:[...], b:true}] atau array biasa. */
function rtTabelPdf(K, ju, kol, rows) {
  var W = K.W, sx = W / 595.28, sy = K.Hh / 841.89, M = 34 * sx, tw = W - 2 * M, tot = kol.reduce(function (s, k) { return s + k.w; }, 0), X = [M], rh = 14 * sy, F = K.F;
  kol.forEach(function (k) { k.pw = k.w / tot * tw; X.push(X[X.length - 1] + k.pw); });
  var kepala = function () {
    var y0 = K.y - rh - 4 * sy; kol.forEach(function (k, i) { K.kotak(X[i], y0, k.pw, rh + 4 * sy, { isi: [.9, .9, .9] }); K.teks(k.h, X[i] + k.pw / 2, y0 + (rh + 4 * sy) / 2 - 3, { al: 'c', b: true, s: 7.5 }); }); K.y = y0;
  };
  if (K.y - rh * 4 < 60 * sy) K.baru();
  if (ju) { K.teks(ju, M, K.y - 4, { b: true, s: 9.5 }); K.y -= 12; }
  kepala();
  rows.forEach(function (r) {
    var c = r.c || r;
    if (K.y - rh < 48 * sy) { K.baru(); kepala(); }
    var y = K.y - rh;
    kol.forEach(function (k, i) {
      K.kotak(X[i], y, k.pw, rh, r.b ? { isi: [.95, .95, .95] } : null);
      var t = rtPotongTeks(c[i], r.b ? F.b : F.r, 7.5, k.pw - 6), al = k.a || 'l';
      K.teks(t, al === 'r' ? X[i + 1] - 3 : al === 'c' ? X[i] + k.pw / 2 : X[i] + 3, y + 4 * sy, { al: al, s: 7.5, b: !!r.b });
    });
    K.y = y;
  });
  K.y -= 14 * sy;
}
function pdfRekapTahunan(doc, L, F, opt) {
  var R = H.rt.R, pot = !!opt.pot, U = rtUrut(R), A4 = kp(), sx = A4[0] / 595.28, sy = A4[1] / 841.89, K = Kanvas(L, doc, F, A4), M = 34 * sx, c = H.d.cfg.ttd;
  var fin = R.per.filter(function (x) { return x.kunci; });
  K.baru();
  ['REKAPITULASI HONOR KADER POSYANDU & KADER POSKESDES', 'KECAMATAN PALU UTARA KOTA PALU', 'PERIODE ' + rtRentang().toUpperCase()].forEach(function (s, i) { K.teks(s, A4[0] / 2, K.y - 10 - i * 14, { al: 'c', b: true, s: 10.5 }); });
  K.y -= 56 * sy;
  var kv = function (a, b, tebal) { K.teks(a, M, K.y, { s: 9 }); K.teks(':', M + 150, K.y, { s: 9 }); K.teks(b, M + 160, K.y, { s: 9, b: !!tebal }); K.y -= 13; };
  kv('Periode terkunci (dihitung)', R.fin + ' periode, ' + R.tot.bulan + ' bulan'); kv('Kader penerima', R.tot.n + ' orang'); kv('Total honor', 'Rp' + fp(R.tot.bruto), true);
  if (pot) { kv('Total potongan', 'Rp' + fp(R.tot.pot)); kv('Ditransfer ke kader', 'Rp' + fp(R.tot.tf), true); }
  if (R.jalan.length) kv('Belum final (tidak dihitung)', R.jalan.length + ' periode, Rp' + fp(R.jl.bruto));
  K.y -= 8 * sy;
  var P = pot ? [{ h: 'POTONGAN', w: 62, a: 'r' }, { h: 'DITRANSFER', w: 72, a: 'r' }] : [];
  var p1 = function (a) { return pot ? [fp(a.pot), fp(a.bruto - a.pot)] : []; };
  rtTabelPdf(K, 'Rekap per periode', [{ h: 'NO', w: 22, a: 'c' }, { h: 'PERIODE', w: 100 }, { h: 'KADER', w: 36, a: 'r' }, { h: 'HONOR', w: 72, a: 'r' }].concat(P).concat([{ h: 'DANA MASUK', w: 62, a: 'c' }, { h: 'STATUS', w: 54, a: 'c' }]),
    R.per.map(function (x, i) { return [i + 1, x.label, x.n, fp(x.bruto)].concat(p1(x)).concat([rtTgl(x.dana), x.kunci ? 'Selesai' : 'Belum final']); })
      .concat([{ b: true, c: ['', 'JUMLAH (terkunci)', '', fp(R.tot.bruto)].concat(pot ? [fp(R.tot.pot), fp(R.tot.tf)] : []).concat(['', '']) }]));
  rtTabelPdf(K, 'Rekap per jenis kader', [{ h: 'JENIS', w: 140 }, { h: 'KADER', w: 40, a: 'r' }, { h: 'BULAN', w: 40, a: 'r' }, { h: 'HONOR', w: 80, a: 'r' }].concat(P),
    JENIS.map(function (j) { var g = R.jenis[j]; return [JN_PANJANG[j], g.kader, g.bulan, fp(g.bruto)].concat(p1(g)); }));
  rtTabelPdf(K, 'Rekap per kelurahan', [{ h: 'KELURAHAN', w: 140 }, { h: 'KADER', w: 40, a: 'r' }, { h: 'HONOR', w: 90, a: 'r' }].concat(P), U.kel.map(function (x) { return [x.kel, x.n, fp(x.bruto)].concat(p1(x)); }));
  rtTabelPdf(K, 'Rekap per Posyandu', [{ h: 'NO', w: 22, a: 'c' }, { h: 'POSYANDU / POSKESDES', w: 130 }, { h: 'KELURAHAN', w: 90 }, { h: 'JENIS', w: 56 }, { h: 'KADER', w: 34, a: 'r' }, { h: 'HONOR', w: 72, a: 'r' }].concat(P),
    U.pos.map(function (x, i) { return [i + 1, x.pos, x.kel, x.jenis, x.n, fp(x.bruto)].concat(p1(x)); }));
  if (pot && R.pot.length) rtTabelPdf(K, 'Rekap potongan', [{ h: 'PERIODE', w: 62 }, { h: 'KADER', w: 100 }, { h: 'JENIS', w: 60 }, { h: 'KETERANGAN', w: 120 }, { h: 'TUJUAN', w: 110 }, { h: 'JUMLAH', w: 58, a: 'r' }],
    R.pot.map(function (x) { return [x.per, x.nama, x.jenis, x.ket, x.tujuan, fp(x.nom)]; }));
  if (R.cat.length) {
    if (K.y < 120 * sy) K.baru();
    K.teks('Catatan', M, K.y - 4, { b: true, s: 9.5 }); K.y -= 16;
    R.cat.forEach(function (x) {
      K.potong(x.per + ' - ' + x.jenis + ': ' + x.isi, F.r, 7.5, A4[0] - 2 * M - 10).forEach(function (t, i) { if (K.y < 50 * sy) { K.baru(); } K.teks((i ? '   ' : '- ') + t, M, K.y, { s: 7.5 }); K.y -= 10; });
    });
    K.y -= 8;
  }
  if (opt.kader) {
    K.baru();
    rtTabelPdf(K, 'Rekap per kader', [{ h: 'NO', w: 22, a: 'c' }, { h: 'NAMA', w: 110 }, { h: 'POSYANDU', w: 80 }, { h: 'KELURAHAN', w: 70 }, { h: 'JENIS', w: 50 }, { h: 'BLN', w: 24, a: 'r' }, { h: 'HONOR', w: 62, a: 'r' }].concat(pot ? [{ h: 'POTONGAN', w: 54, a: 'r' }, { h: 'DITRANSFER', w: 62, a: 'r' }] : []),
      U.kd.map(function (k, i) { return [i + 1, k.nama.toUpperCase(), k.pos, k.kel, k.jenis, k.bulan, fp(k.bruto)].concat(pot ? [fp(k.pot), fp(k.bruto - k.pot)] : []); }));
  }
  if (opt.ttd) {
    if (K.y < 250 * sy) K.baru();
    K.teks('Palu, ' + tglId(), A4[0] - M - 40 * sx, K.y - 6, { al: 'c', s: 9.5 });
    var yb = K.y - 30 * sy;
    ttdBlok(K, 160 * sx, yb, 'Pejabat Pelaksana Teknis Kegiatan\nPPTK', c.pptk.nama, c.pptk.nip);
    ttdBlok(K, 435 * sx, yb, 'Bendahara Pengeluaran\n ', c.bendahara.nama, c.bendahara.nip);
    ttdBlok(K, A4[0] / 2, yb - 100 * sy, 'Mengetahui\nCAMAT PALU UTARA', c.camat.nama, c.camat.nip);
  }
}
function unduhRtPdf(tombol) {
  if (!H.rt.R) return Promise.resolve();
  var ops = [{ id: 'ttd', label: 'Sertakan kolom tanda tangan', ket: 'Camat, PPTK, dan bendahara di akhir dokumen', nilai: true },
    { id: 'pot', label: 'Sertakan potongan', ket: 'Kolom Potongan dan Rekap potongan hanya ikut bila dicentang', nilai: H.rt.pot },
    { id: 'kader', label: 'Sertakan rekap per kader', ket: 'Halaman tambahan, satu baris per kader', nilai: false }];
  var tanya0 = window.Kertas ? Kertas.pilih('Rentang ' + rtRentang() + '.', ops) : Promise.resolve({ k: 'A4', o: { ttd: true, pot: H.rt.pot, kader: false } });
  return tanya0.then(function (p) {
    if (!p) return; KRT = p.k; H.rt.pot = !!p.o.pot;
    var dl = window.Dlg ? Dlg.sibuk('Menyusun PDF…') : function () { }, sb = window.sibukTombol ? window.sibukTombol('Menyiapkan PDF…') : function () { };
    return pdfLib().then(function (L) {
      return L.PDFDocument.create().then(function (doc) {
        return Promise.all([doc.embedFont(L.StandardFonts.Helvetica), doc.embedFont(L.StandardFonts.HelveticaBold), doc.embedFont(L.StandardFonts.TimesRoman), doc.embedFont(L.StandardFonts.TimesRomanBold)]).then(function (f) {
          doc.setTitle(win('Rekap Honor ' + rtRentang())); doc.setCreator('Pantau Posyandu Kecamatan Palu Utara');
          pdfRekapTahunan(doc, L, { r: f[0], b: f[1], tr: f[2], tb: f[3] }, p.o);
          return doc.save();
        });
      });
    }).then(function (b) {
      var blob = new Blob([b], { type: 'application/pdf' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'Rekap Honor ' + rtRentang().replace(/[^\w ]+/g, '').replace(/\s+/g, ' ') + '.pdf'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      window.HONOR_PDF_TERAKHIR = { b: b, nama: 'Rekap Honor Tahunan' }; sb(); dl(); gambar();
    }).catch(function (er) { sb(); dl(); alert('PDF gagal dibuat: ' + er.message); });
  });
}
function buatPdf(jenis) {
  var t0 = performance.now(), sb = window.sibukTombol ? window.sibukTombol('Menyiapkan PDF…') : function () { }, dl = window.Dlg ? Dlg.sibuk('Menyusun PDF…', jenis === 'bf' ? { lama: true } : undefined) : function () { };
  var prog = function (n, tot) { if (dl.persen && tot) dl.persen(Math.round(n * 100 / tot), 'Mengambil bukti ' + n + ' dari ' + tot + ' dari Drive'); };
  return buatPdf0(jenis, prog).then(function (r) { if (window.perfCatat) perfCatat('Susun PDF honor: ' + jenis, t0, true); sb(); dl(); return r; }, function (er) { sb(); dl(); throw er; });
}
function buatPdf0(jenis, prog) {
  return pdfLib().then(function (L) {
    return L.PDFDocument.create().then(function (doc) {
      return Promise.all([doc.embedFont(L.StandardFonts.Helvetica), doc.embedFont(L.StandardFonts.HelveticaBold), doc.embedFont(L.StandardFonts.TimesRoman), doc.embedFont(L.StandardFonts.TimesRomanBold)]).then(function (f) {
        var F = { r: f[0], b: f[1], tr: f[2], tb: f[3] }, nama;
        doc.setTitle(win('Honor ' + H.per.label)); doc.setCreator('Pantau Posyandu Kecamatan Palu Utara');
        if (jenis === 'db') { pdfDaftarBayar(doc, L, F); nama = 'Daftar Bayar Honor'; }
        if (jenis === 'rk') { pdfRekap(doc, L, F); nama = 'Rekapitulasi Honor'; }
        if (jenis === 'kw') { pdfKwitansi(doc, L, F); nama = 'Kwitansi Honor'; }
        if (jenis === 'tf') { pdfTransfer(doc, L, F); nama = 'Daftar Transfer Honor'; }
        if (jenis === 'bf') return pdfBukti(doc, L, F, prog).then(function () { return doc.save(); }).then(function (b) { return { b: b, nama: 'Bukti Penerusan Honor' }; });
        if (jenis !== 'berkas') return doc.save().then(function (b) { return { b: b, nama: nama }; });
        pdfKwitansi(doc, L, F); pdfRekap(doc, L, F);
        var t = total();
        pdfPenanda(doc, L, F, 'DAFTAR BAYAR YANG SUDAH DITANDATANGANI', ['Sisipkan di sini daftar bayar asli bertanda tangan:'].concat(JENIS.filter(function (j) { return t.j[j].n; }).map(function (j) { return JN_PANJANG[j] + ' - ' + t.j[j].n + ' kader - Rp' + ang(t.j[j].bruto).replace(/,/g, '.'); })).concat(['Honor ' + H.per.label]));
        var sk = H.d.sk || {}, adaJ = JENIS.filter(function (j) { return t.j[j].n; });
        var ada = adaJ.filter(function (j) { return sk[j]; });
        if (ada.length) toast('Mengambil SK…');
        var ambilSemua = {}; ada.forEach(function (j) { ambilSemua[j] = skAmbil(j).then(function (u) { return { u: u }; }, function (er) { return { er: er }; }); });
        return adaJ.reduce(function (pr, j) {
          return pr.then(function () {
            if (!sk[j]) { pdfPenanda(doc, L, F, 'SK ' + JN_PANJANG[j].toUpperCase(), ['SK belum diunggah di aplikasi.', 'Sisipkan SK cetak di sini.']); return; }
            return ambilSemua[j].then(function (h) {
              if (h.er) throw h.er;
              return L.PDFDocument.load(h.u, { ignoreEncryption: true, updateMetadata: false }).then(function (s) { return doc.copyPages(s, s.getPageIndices()).then(function (pp) { pp.forEach(function (p) { doc.addPage(p); }); }); });
            }).catch(function (er) { pdfPenanda(doc, L, F, 'SK ' + JN_PANJANG[j].toUpperCase(), ['SK tidak bisa diambil: ' + er.message, 'Sisipkan SK cetak di sini.']); });
          });
        }, Promise.resolve()).then(function () { return doc.save({ useObjectStreams: false }); }).then(function (b) { return { b: b, nama: 'Berkas Pengajuan Honor' }; });
      });
    });
  });
}
function unduhPdf(jenis, tombol) {
  if (!window.Kertas) return unduhPdf0(jenis, tombol);
  var ket = { db: 'Daftar bayar.', rk: 'Rekapitulasi.', kw: 'Kwitansi.', tf: 'Daftar transfer (mendatar).', bf: 'Bukti penerusan honor (dua foto per halaman).', berkas: 'Halaman SK dan daftar bayar bertanda tangan tetap ukuran aslinya.' }[jenis] || '';
  return Kertas.pilih(ket).then(function (k) { if (!k) return; KRT = k; return unduhPdf0(jenis, tombol); });
}
function unduhPdf0(jenis, tombol) {
  if (tombol) { tombol.disabled = true; var lama = tombol.innerHTML; tombol.textContent = 'Menyiapkan…'; }
  return buatPdf(jenis).then(function (o) {
    var blob = new Blob([o.b], { type: 'application/pdf' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = o.nama + ' ' + H.per.label + '.pdf'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    if (jenis === 'db') tandaiDibuat();
    if (tombol) { tombol.disabled = false; tombol.innerHTML = lama; }
    window.HONOR_PDF_TERAKHIR = o;
  }).catch(function (er) { if (tombol) { tombol.disabled = false; tombol.innerHTML = lama; } alert('PDF gagal dibuat: ' + er.message); });
}

/* ---------- Arsip SIPD: modul penyimpanan arsip dimuat saat dibutuhkan ---------- */
var ARSIP_P = null;
function muatArsip() {
  if (window.ARSIP) return Promise.resolve(window.ARSIP);
  if (ARSIP_P) return ARSIP_P;
  var sc = document.querySelector('script[src^="pantau-honor.js"]'), v = sc ? ((sc.getAttribute('src').match(/[?&]v=([^&]+)/) || [])[1] || '') : '';
  ARSIP_P = new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = 'pantau-arsip.js' + (v ? '?v=' + v : '');
    s.onload = function () { window.ARSIP ? res(window.ARSIP) : (ARSIP_P = null, rej(new Error('Modul arsip tidak termuat'))); };
    s.onerror = function () { ARSIP_P = null; rej(new Error('Modul arsip belum bisa dimuat. Periksa internet lalu coba lagi.')); };
    document.head.appendChild(s);
  });
  return ARSIP_P;
}
window.addEventListener('arsip-berubah', function () { isiJumlahArsip(); });
function isiJumlahArsip() {
  setTimeout(function () {
    var n = document.querySelectorAll('[data-arsipn]'); if (!n.length) return;
    muatArsip().then(function (A) { return A.jumlah(); }).then(function (c) { document.querySelectorAll('[data-arsipn]').forEach(function (x) { x.textContent = c; }); }).catch(function () { document.querySelectorAll('[data-arsipn]').forEach(function (x) { x.textContent = '0'; }); });
  }, 30);
}

/* ---------- Gabung PDF untuk SIPD: scan berkas pengajuan bertanda tangan + scan laporan Posyandu, digabung di perangkat ---------- */
function mbSize(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function tik() { return new Promise(function (r) { setTimeout(r, 0); }); }
function detikTeks(d) { d = Math.max(1, Math.round(d)); return d < 60 ? d + ' detik' : Math.floor(d / 60) + ' menit ' + (d % 60) + ' detik'; }
async function mGabung() {
  var L; try { L = await pdfLib(); } catch (er) { alert(er.message); return; }
  var G = { A: [], B: [] }, uid = 0;
  var w = modal('Gabung PDF untuk SIPD',
    '<p class="mu sm">Berkas digabung di komputer Anda dan tidak diunggah ke mana pun. Hasilnya: berkas pengajuan bertanda tangan, lalu laporan Posyandu.</p>' +
    '<div class="gbs"><div class="gbh"><span class="gbn">1</span><b>Berkas pengajuan bertanda tangan</b></div><p class="mu sm">Hasil scan setelah ditandatangani Camat dan PPTK (sudah berisi SPM-LS, kwitansi, rekap, daftar bayar, dan SK).</p><div data-gl="A"></div>' +
    '<label class="bt out sm gbadd">+ Tambah berkas<input type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" data-gf="A"></label><span class="mu sm"> PDF, atau foto JPG/PNG bila scan terbagi beberapa berkas</span></div>' +
    '<div class="gbs"><div class="gbh"><span class="gbn">2</span><b>Laporan Posyandu</b></div><p class="mu sm">Satu berkas gabungan Balita, Lansia, dan Poskesdes. Dipasang sesudah berkas pengajuan.</p><div data-gl="B"></div>' +
    '<label class="bt out sm gbadd">+ Tambah berkas<input type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" data-gf="B"></label></div>' +
    '<div class="gbs"><div class="gbh"><span class="gbn">3</span><b>Simpan hasilnya ke</b></div>' +
    '<label class="svo"><input type="checkbox" data-sv="arsip" checked><span><b>Arsip Pantau</b> ' + ic('lock', 'ik') + '<small>Tersimpan di Chrome komputer ini, bisa dipanggil lagi. Menghapusnya butuh kata sandi admin.</small></span></label>' +
    '<label class="svo" data-svf hidden><input type="checkbox" data-sv="folder"><span><b>Salin ke folder</b><small data-svfn>Belum ada folder dipilih</small></span><button class="bt out sm" type="button" data-sv="pilih">Pilih folder</button></label>' +
    '<label class="svo"><input type="checkbox" data-sv="unduh"><span><b>Unduh juga</b><small>Simpan lewat unduhan Chrome seperti biasa.</small></span></label></div>' +
    '<div class="gbt" data-gt></div>', 'Gabung dan simpan', async function () {
    if (!G.A.length) throw new Error('Pilih dulu berkas pengajuan bertanda tangan (bagian 1).');
    if (!G.B.length) throw new Error('Pilih dulu laporan Posyandu (bagian 2).');
    var urut = G.A.concat(G.B), bad = urut.filter(function (x) { return x.err; });
    if (bad.length) throw new Error('Ada berkas yang tidak bisa dibaca: ' + bad[0].nama + '. Hapus dari daftar atau ganti.');
    var pil = { arsip: nilai(w, '[data-sv=arsip]'), folder: nilai(w, '[data-sv=folder]'), unduh: nilai(w, '[data-sv=unduh]') };
    if (!pil.arsip && !pil.folder && !pil.unduh) throw new Error('Pilih dulu tempat menyimpan hasilnya (bagian 3).');
    var AR = null, fh = null;
    if (pil.arsip || pil.folder) {
      try { AR = await muatArsip(); } catch (er) { throw new Error(er.message); }
      if (pil.folder) {
        fh = await AR.folderTersimpan();
        if (!fh) throw new Error('Belum ada folder dipilih. Klik “Pilih folder”, atau hilangkan centang “Salin ke folder”.');
        if (!(await AR.izinFolder(fh, true))) throw new Error('Izin ke folder belum diberikan. Klik “Pilih folder” lalu pilih foldernya lagi.');
      }
      if (pil.arsip) {
        var rg = await AR.ruang(), perk0 = urut.reduce(function (a, x) { return a + (x.ukuran || 0); }, 0);
        if (rg.kuota && rg.kuota - rg.pakai < perk0 * 1.2) throw new Error('Ruang penyimpanan Chrome tidak cukup untuk arsip ini (sisa sekitar ' + AR.mb(Math.max(0, rg.kuota - rg.pakai)) + '). Hapus arsip lama di “Arsip SIPD” atau kosongkan ruang di komputer.');
      }
    }
    var N = urut.reduce(function (a, x) { return a + x.hal; }, 0), dl = Dlg.sibuk('Menggabungkan PDF…', { lama: true }), t0 = Date.now(), selesaiHal = 0, jam = null;
    try {
      dl.persen(0, 'Menyiapkan berkas');
      var out = await L.PDFDocument.create();
      for (var i = 0; i < urut.length; i++) {
        var x = urut[i];
        if (x.doc) {
          var idx = x.doc.getPageIndices();
          for (var k = 0; k < idx.length; k += 10) {
            var pgs = await out.copyPages(x.doc, idx.slice(k, k + 10)); pgs.forEach(function (p) { out.addPage(p); });
            selesaiHal += pgs.length;
            var el = (Date.now() - t0) / 1000, sisa = el / selesaiHal * (N - selesaiHal) + el / selesaiHal * N * 0.25;
            dl.persen(selesaiHal / N * 85, 'Menyatukan halaman ' + selesaiHal + ' dari ' + N + (el > 2 ? ' · sekitar ' + detikTeks(sisa) + ' lagi' : ''));
            await tik();
          }
        } else {
          var img = x.jpg ? await out.embedJpg(x.bytes) : await out.embedPng(x.bytes), sk = Math.min(1, 595 / img.width), pg = out.addPage([img.width * sk, img.height * sk]);
          pg.drawImage(img, { x: 0, y: 0, width: img.width * sk, height: img.height * sk }); selesaiHal++;
          dl.persen(selesaiHal / N * 85, 'Menyatukan halaman ' + selesaiHal + ' dari ' + N); await tik();
        }
      }
      var tS = Date.now(), perk = Math.max(2000, (tS - t0) * 0.3);
      dl.persen(86, 'Menyimpan hasil, mohon tunggu');
      jam = setInterval(function () { var f = Math.min(0.97, (Date.now() - tS) / perk); dl.persen(86 + f * 12, 'Menyimpan hasil, mohon tunggu'); }, 300);
      await tik();
      var bytes = await out.save({ useObjectStreams: false }); clearInterval(jam); jam = null;
      dl.persen(100, 'Selesai'); await tik();
      var blob = new Blob([bytes], { type: 'application/pdf' }), nmF = 'Berkas Pengajuan dan Laporan ' + H.per.label + '.pdf', ukr = bytes.length, ket = [], gagal = [], tersimpan = false;
      bytes = null;
      var salin = false;
      if (pil.folder) { try { await AR.tulisFolder(fh, nmF, blob); salin = true; tersimpan = true; ket.push('disalin ke folder ' + fh.name); } catch (er) { gagal.push('Salinan ke folder gagal: ' + AR.pesanGalat(er)); } }
      if (pil.arsip) { try { await AR.simpan(H.per.id, H.per.label, nmF, blob, salin); tersimpan = true; ket.push('disimpan di Arsip Pantau'); } catch (er) { gagal.push('Arsip Pantau gagal: ' + AR.pesanGalat(er)); } }
      if (pil.unduh || !tersimpan) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nmF; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 8000); ket.push('diunduh');
      }
      window.GABUNG_TERAKHIR = { hal: N, bytes: ukr, detik: (Date.now() - t0) / 1000 };
      G.A = []; G.B = [];
      setTimeout(function () { alert('Selesai. ' + N + ' halaman, ' + mbSize(ukr) + '. Berkas ' + ket.join(', ') + '.' + (gagal.length ? '\n\n' + gagal.join('\n') + (pil.unduh || !tersimpan ? '' : '') : '')); }, 600);
    } catch (er) {
      throw new Error('Penggabungan gagal: ' + (er && er.message || er) + '. Berkas asli Anda tidak berubah. Coba tutup tab lain lalu ulangi.');
    } finally { if (jam) clearInterval(jam); dl(); }
  });
  var tot = w.querySelector('[data-gt]'), okb = w.querySelector('[data-mx=ok]');
  muatArsip().then(async function (A) {
    var row = w.querySelector('[data-svf]'), cb = w.querySelector('[data-sv=folder]'), tk = w.querySelector('[data-svfn]'), pb = w.querySelector('button[data-sv=pilih]');
    if (!A.dukungFolder) return;
    row.hidden = false;
    async function segar() { var h = await A.folderTersimpan(); tk.textContent = h ? 'Folder: ' + h.name : 'Belum ada folder dipilih'; pb.textContent = h ? 'Ganti folder' : 'Pilih folder'; return h; }
    var h0 = await segar(); cb.checked = !!h0;
    pb.addEventListener('click', async function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      try { var nh = await A.pilihFolder(); if (nh) { await A.izinFolder(nh, true); cb.checked = true; } await segar(); } catch (er) { alert('Folder tidak bisa dipilih: ' + er.message); }
    });
    cb.addEventListener('change', async function () {
      if (!cb.checked) return; var h = await A.folderTersimpan();
      if (!h) { try { var nh = await A.pilihFolder(); if (nh) await A.izinFolder(nh, true); } catch (er) { alert('Folder tidak bisa dipilih: ' + er.message); } h = await segar(); cb.checked = !!h; }
      else if (!(await A.izinFolder(h, true))) { alert('Izin ke folder belum diberikan.'); cb.checked = false; }
    });
  }).catch(function () {});
  function gambar() {
    ['A', 'B'].forEach(function (g) {
      w.querySelector('[data-gl=' + g + ']').innerHTML = G[g].map(function (x, i) {
        return '<div class="gbf' + (x.err ? ' bad' : '') + '"><span class="gnm" title="' + e(x.nama) + '">' + e(x.nama) + '</span><span class="gmt">' + (x.err ? e(x.err) : x.hal + ' hal · ' + mbSize(x.ukuran)) + '</span>' +
          (G[g].length > 1 ? '<button class="gib" type="button" data-gb="atas" data-g="' + g + '" data-i="' + i + '" aria-label="Naikkan"' + (i ? '' : ' disabled') + '>↑</button><button class="gib" type="button" data-gb="bawah" data-g="' + g + '" data-i="' + i + '" aria-label="Turunkan"' + (i < G[g].length - 1 ? '' : ' disabled') + '>↓</button>' : '') +
          '<button class="gib" type="button" data-gb="hapus" data-g="' + g + '" data-i="' + i + '" aria-label="Hapus">' + ic('x') + '</button></div>';
      }).join('');
    });
    var semua = G.A.concat(G.B), ok = semua.filter(function (x) { return !x.err; }), hal = ok.reduce(function (a, x) { return a + x.hal; }, 0), byt = ok.reduce(function (a, x) { return a + x.ukuran; }, 0);
    tot.innerHTML = semua.length ? '<b>Perkiraan hasil: ' + hal + ' halaman · ' + mbSize(byt) + '</b>' + (byt > 314572800 ? '<div class="warnb">Berkas sangat besar (di atas 300 MB). Tutup tab lain dulu supaya komputer tidak kehabisan memori.</div>' : '') : '<span class="mu sm">Belum ada berkas dipilih.</span>';
    okb.disabled = !G.A.length || !G.B.length;
  }
  async function baca(g, files) {
    var dl = Dlg.sibuk('Membaca berkas…', { lama: true });
    try {
      for (var i = 0; i < files.length; i++) {
        var f = files[i], x = { id: ++uid, nama: f.name, ukuran: f.size, hal: 0 };
        dl.info((files.length > 1 ? 'Berkas ' + (i + 1) + ' dari ' + files.length + ': ' : '') + f.name); if (files.length > 1) dl.persen(i / files.length * 100);
        await tik();
        try {
          var isImg = /\.(jpe?g|png)$/i.test(f.name) || /^image\/(jpeg|png)$/.test(f.type);
          if (isImg) { x.bytes = new Uint8Array(await f.arrayBuffer()); x.jpg = /jpe?g/i.test(f.name) || f.type === 'image/jpeg'; x.hal = 1; }
          else { x.doc = await L.PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false }); x.hal = x.doc.getPageCount(); }
        } catch (er) { x.err = 'Tidak bisa dibaca (rusak, terkunci, atau bukan PDF/JPG/PNG)'; x.doc = null; x.bytes = null; }
        G[g].push(x);
      }
    } finally { dl(); }
    gambar();
  }
  w.addEventListener('change', function (ev) { var i = ev.target.closest('[data-gf]'); if (!i || !i.files.length) return; var fs = Array.prototype.slice.call(i.files); i.value = ''; baca(i.dataset.gf, fs); });
  w.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-gb]'); if (!b) return; var g = b.dataset.g, i = +b.dataset.i, d = b.dataset.gb;
    if (d === 'hapus') G[g].splice(i, 1);
    else { var j = d === 'atas' ? i - 1 : i + 1; if (j < 0 || j >= G[g].length) return; var tmp = G[g][i]; G[g][i] = G[g][j]; G[g][j] = tmp; }
    gambar();
  });
  gambar();
}

/* ---------- menu bagian honor menempel di atas saat halaman digulir ---------- */
function tinggiAtas() {
  var a = document.querySelector('#v2 .tb'), b = document.querySelector('#v2 .htb'), el = a && a.offsetHeight ? a : (b && b.offsetHeight ? b : null);
  return el ? el.offsetHeight : 0;
}
function navTempel() { var n = document.querySelector('#v2 .hn .htabs'); return n && n.getBoundingClientRect().top <= tinggiAtas() + 1 && window.scrollY > 0 ? n : null; }
var TEMPEL_PASANG = false;
function tempelMenu() {
  var r = document.documentElement; r.style.setProperty('--hst', tinggiAtas() + 'px');
  if (!TEMPEL_PASANG) {
    TEMPEL_PASANG = true;
    var f = function () {
      var n = document.querySelector('#v2 .hn .htabs'); if (!n) return;
      document.documentElement.style.setProperty('--hst', tinggiAtas() + 'px');
      n.classList.toggle('st', !!navTempel());
    };
    window.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f);
  }
  var n = document.querySelector('#v2 .hn .htabs'); if (n) n.classList.toggle('st', !!navTempel());
}
function keAwalBagian(dulu) {
  /* bila menu sedang menempel, setelah pindah bagian halaman kembali ke awal bagian itu (tepat di bawah menu) */
  if (!dulu) return;
  var n = document.querySelector('#v2 .hn .htabs'); if (!n) return;
  window.scrollTo(0, Math.max(0, n.getBoundingClientRect().top + window.scrollY - tinggiAtas())); tempelMenu();
}
/* ---------- Rekap Tahunan: semua periode honor dalam satu rentang bulan ---------- */
H.rt = { dari: '', sampai: '', key: '', pers: null, R: null, muat: false, err: '', pot: false };
function fp(n) { return ang(n).replace(/,/g, '.'); }
function rtBulanDaftar() { var s = {}; ((H.d && H.d.daftar) || []).forEach(function (x) { (x.bulan || []).forEach(function (b) { s[b] = 1; }); }); return Object.keys(s).sort(); }
function rtTahun(thn) {
  var bl = rtBulanDaftar().filter(function (b) { return b.slice(0, 4) === String(thn); });
  if (!bl.length) return false; H.rt.dari = bl[0]; H.rt.sampai = bl[bl.length - 1]; return true;
}
function rtAwal() {
  if (H.rt.dari) return;
  var bl = rtBulanDaftar(), thn = new Date().getFullYear();
  if (!rtTahun(thn) && bl.length) rtTahun(bl[bl.length - 1].slice(0, 4));
}
function rtMuat() {
  var k0 = H.rt.dari + '|' + H.rt.sampai; if (H.rt.muat || H.rt.key === k0 || !H.rt.dari) return;
  H.rt.muat = true; H.rt.err = '';
  ambil('rekapan', { dari: H.rt.dari, sampai: H.rt.sampai }).then(function (r) { H.rt.pers = r.pers || []; H.rt.R = rtHitung(H.rt.pers); H.rt.key = k0; })
    .catch(function (er) { H.rt.err = er.message || String(er); H.rt.pers = null; H.rt.R = null; H.rt.key = k0; })
    .then(function () { H.rt.muat = false; if (H.tab === 'rt') gambar(); });
}
function rtRentang() { return blnLabel(H.rt.dari) + (H.rt.dari === H.rt.sampai ? '' : ' s.d. ' + blnLabel(H.rt.sampai)); }
/* Hanya periode yang sudah selesai dan terkunci masuk angka resmi; periode berjalan dicatat terpisah. */
function rtHitung(pers) {
  var R = { per: [], fin: 0, jalan: [], jenis: {}, kel: {}, pos: {}, kader: {}, pot: [], cat: [], tot: { n: 0, bruto: 0, pot: 0, tf: 0, bulan: 0 }, jl: { n: 0, bruto: 0, pot: 0 } }, uniq = {};
  JENIS.forEach(function (j) { R.jenis[j] = { j: j, ks: {}, kader: 0, bulan: 0, bruto: 0, pot: 0 }; });
  pers.forEach(function (p) {
    var potK = {}, nama = {}, paid = {}, tanpa = [], keluar = [];
    p.penerima.forEach(function (r) { nama[r.k] = r.nama; if (r.bayar) paid[r.k] = 1; });
    p.potongan.forEach(function (q) { if (paid[q.k]) potK[q.k] = (potK[q.k] || 0) + q.nom; });
    var row = { id: p.id, label: p.label, kunci: p.kunci, n: 0, bruto: 0, pot: 0, tf: 0, dana: p.danaTgl, serah: p.serahTgl, bulan: (p.bulan || []).length };
    p.penerima.forEach(function (r) {
      if (!r.bayar) { keluar.push(r.nama + (r.alasan ? ' (' + r.alasan + ')' : '')); return; }
      var b = r.nominal * r.bulan, q = potK[r.k] || 0; potK[r.k] = 0;
      row.n++; row.bruto += b; row.pot += q;
      if (!r.no || !r.nik) tanpa.push(r.nama);
      if (!p.kunci) return;
      var g = R.jenis[r.jenis]; if (g) { g.ks[r.k] = 1; g.bulan += r.bulan; g.bruto += b; g.pot += q; }
      var kl = R.kel[r.kel] = R.kel[r.kel] || { kel: r.kel, ks: {}, bruto: 0, pot: 0 }; kl.ks[r.k] = 1; kl.bruto += b; kl.pot += q;
      var pk = r.pos + '|' + r.kel, ps = R.pos[pk] = R.pos[pk] || { pos: r.pos, kel: r.kel, jenis: r.jenis, ks: {}, bruto: 0, pot: 0 }; ps.ks[r.k] = 1; ps.bruto += b; ps.pot += q;
      var kd = R.kader[r.k] = R.kader[r.k] || { k: r.k, nama: r.nama, pos: r.pos, kel: r.kel, jenis: r.jenis, no: '', per: {}, bulan: 0, bruto: 0, pot: 0 };
      kd.per[p.id] = (kd.per[p.id] || 0) + b; kd.bulan += r.bulan; kd.bruto += b; kd.pot += q; if (r.no) kd.no = r.no; uniq[r.k] = 1;
    });
    row.tf = row.bruto - row.pot; R.per.push(row);
    if (p.kunci) {
      R.fin++; R.tot.bruto += row.bruto; R.tot.pot += row.pot; R.tot.bulan += row.bulan;
      p.potongan.forEach(function (q) { if (paid[q.k]) R.pot.push({ per: p.label, nama: nama[q.k] || '', jenis: q.jenis, ket: ketBersih(q.ket), nom: q.nom, tujuan: q.tujuan === 'tunai' ? 'Tunai ke ' + q.ke : 'Diteruskan ke ' + q.ke }); });
    } else { R.jalan.push(row); R.jl.n += row.n; R.jl.bruto += row.bruto; R.jl.pot += row.pot; R.cat.push({ per: p.label, jenis: 'Belum final', isi: 'Periode belum selesai dan belum terkunci, tidak masuk angka resmi.' }); }
    if (tanpa.length) R.cat.push({ per: p.label, jenis: 'Tanpa nomor rekening atau NIK', isi: tanpa.join(', ') });
    if (keluar.length) R.cat.push({ per: p.label, jenis: 'Kader dikeluarkan dari pembayaran', isi: keluar.join(', ') });
  });
  R.tot.n = Object.keys(uniq).length; R.tot.tf = R.tot.bruto - R.tot.pot;
  JENIS.forEach(function (j) { R.jenis[j].kader = Object.keys(R.jenis[j].ks).length; });
  return R;
}
function rtUrut(R) {
  var jo = {}; JENIS.forEach(function (j, i) { jo[j] = i; });
  var kel = Object.keys(R.kel).sort().map(function (k) { var x = R.kel[k]; x.n = Object.keys(x.ks).length; return x; });
  var pos = Object.keys(R.pos).map(function (k) { var x = R.pos[k]; x.n = Object.keys(x.ks).length; return x; }).sort(function (a, b) { return (jo[a.jenis] - jo[b.jenis]) || a.kel.localeCompare(b.kel) || a.pos.localeCompare(b.pos); });
  var kd = Object.keys(R.kader).map(function (k) { return R.kader[k]; }).sort(function (a, b) { return (jo[a.jenis] - jo[b.jenis]) || a.kel.localeCompare(b.kel) || a.pos.localeCompare(b.pos) || a.nama.localeCompare(b.nama); });
  return { kel: kel, pos: pos, kd: kd };
}
function rtTgl(t) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(t || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (t || '–'); }
function vTahunan() {
  rtAwal();
  var k0 = H.rt.dari + '|' + H.rt.sampai, bl = rtBulanDaftar();
  if (H.rt.key !== k0) rtMuat();
  var opt = function (sel) { return bl.map(function (b) { return '<option value="' + b + '"' + (b === sel ? ' selected' : '') + '>' + blnLabel(b) + '</option>'; }).join(''); };
  var thn = String(new Date().getFullYear()), ada = H.rt.R && H.rt.key === k0;
  var h = '<section class="cd rtbar"><div class="hd"><div><h2>Rekap Tahunan Honor</h2><p class="mu sm">Semua hasil pembayaran honor dalam satu rentang. Hanya periode yang sudah selesai dan terkunci masuk angka resmi.</p></div></div>' +
    '<div class="rtf"><label>Dari<select data-rtd>' + opt(H.rt.dari) + '</select></label><label>Sampai<select data-rts>' + opt(H.rt.sampai) + '</select></label>' +
    '<button class="bt out sm" type="button" data-rty="' + thn + '">Tahun ini</button><button class="bt out sm" type="button" data-rty="' + (+thn - 1) + '">Tahun lalu</button><div class="sp"></div>' +
    '<label class="rtsw"><input type="checkbox" data-rtp' + (H.rt.pot ? ' checked' : '') + '><i></i><span>Sertakan potongan di unduhan<small>Mati: PDF dan Excel hanya berisi honor</small></span></label>' +
    '<button class="bt out sm" type="button" data-hx="rtxls"' + (ada ? '' : ' disabled') + '>' + ic('dl') + ' Excel</button><button class="bt pri sm" type="button" data-hx="rtpdf"' + (ada ? '' : ' disabled') + '>' + ic('dl') + ' PDF</button></div></section>';
  if (H.rt.err && H.rt.key === k0) return h + '<div class="info w">' + ic('alert') + e(H.rt.err) + '</div>';
  if (!ada) return h + skRekap();
  var R = H.rt.R, U = rtUrut(R);
  if (!R.per.length) return h + '<section class="cd"><p class="mu">Tidak ada periode honor pada rentang ini.</p></section>';
  h += '<div class="kp4"><div class="kp"><span>Total honor</span><b>' + rp(R.tot.bruto) + '</b><small>' + R.fin + ' periode terkunci · ' + R.tot.bulan + ' bulan</small></div>' +
    '<div class="kp"><span>Total potongan</span><b>' + rp(R.tot.pot) + '</b><small>diteruskan sesuai keterangan</small></div>' +
    '<div class="kp"><span>Ditransfer ke kader</span><b>' + rp(R.tot.tf) + '</b><small>setelah potongan</small></div>' +
    '<div class="kp"><span>Kader penerima</span><b>' + R.tot.n + '</b><small>' + (R.tot.bulan ? 'rata-rata ' + rp(R.tot.bruto / R.tot.bulan) + ' / bulan' : 'belum ada periode terkunci') + '</small></div></div>';
  var bd = function (x) { return '<span class="rtbd ' + (x.kunci ? 'ok' : 'y') + '">' + (x.kunci ? 'Selesai' : 'Belum final') + '</span>'; };
  h += '<section class="cd tblc"><div class="hd"><h2>Rekap per periode</h2></div><div class="tw" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Periode</th><th class="n">Kader</th><th class="n">Honor</th><th class="n">Potongan</th><th class="n">Ditransfer</th><th>Dana masuk</th><th>Status</th></tr></thead><tbody>' +
    R.per.map(function (x) { return '<tr><td>' + e(x.label) + '</td><td class="n">' + x.n + '</td><td class="n">' + rp(x.bruto) + '</td><td class="n">' + rp(x.pot) + '</td><td class="n">' + rp(x.tf) + '</td><td>' + e(rtTgl(x.dana)) + '</td><td>' + bd(x) + '</td></tr>'; }).join('') +
    '<tr class="rtj"><td>JUMLAH (terkunci)</td><td class="n"></td><td class="n">' + rp(R.tot.bruto) + '</td><td class="n">' + rp(R.tot.pot) + '</td><td class="n">' + rp(R.tot.tf) + '</td><td></td><td></td></tr>' +
    (R.jalan.length ? '<tr class="rtjl"><td>Belum final (tidak dihitung)</td><td class="n">' + R.jl.n + '</td><td class="n">' + rp(R.jl.bruto) + '</td><td class="n">' + rp(R.jl.pot) + '</td><td class="n">' + rp(R.jl.bruto - R.jl.pot) + '</td><td></td><td></td></tr>' : '') + '</tbody></table></div></section>';
  h += '<div class="g2e"><section class="cd tblc"><div class="hd"><h2>Per jenis kader</h2></div><div class="tw" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Jenis</th><th class="n">Kader</th><th class="n">Bulan</th><th class="n">Honor</th></tr></thead><tbody>' +
    JENIS.map(function (j) { var g = R.jenis[j]; return '<tr><td>' + e(JN_PANJANG[j]) + '</td><td class="n">' + g.kader + '</td><td class="n">' + g.bulan + '</td><td class="n">' + rp(g.bruto) + '</td></tr>'; }).join('') + '</tbody></table></div></section>' +
    '<section class="cd tblc"><div class="hd"><h2>Per kelurahan</h2></div><div class="tw" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Kelurahan</th><th class="n">Kader</th><th class="n">Honor</th></tr></thead><tbody>' +
    U.kel.map(function (x) { return '<tr><td>' + e(x.kel) + '</td><td class="n">' + x.n + '</td><td class="n">' + rp(x.bruto) + '</td></tr>'; }).join('') + '</tbody></table></div></section></div>';
  h += '<section class="cd tblc"><div class="hd"><h2>Per Posyandu</h2></div><div class="tw" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Posyandu</th><th>Kelurahan</th><th>Jenis</th><th class="n">Kader</th><th class="n">Honor</th></tr></thead><tbody>' +
    U.pos.map(function (x) { return '<tr><td>' + e(x.pos) + '</td><td>' + e(x.kel) + '</td><td>' + e(x.jenis) + '</td><td class="n">' + x.n + '</td><td class="n">' + rp(x.bruto) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  if (R.pot.length) h += '<section class="cd tblc"><div class="hd"><h2>Rekap potongan</h2><span class="mu sm">hanya di layar, ikut unduhan bila saklar potongan hidup</span></div><div class="tw" style="overflow-x:auto"><table class="tbl"><thead><tr><th>Periode</th><th>Kader</th><th>Jenis</th><th>Keterangan</th><th>Tujuan</th><th class="n">Jumlah</th></tr></thead><tbody>' +
    R.pot.map(function (x) { return '<tr><td>' + e(x.per) + '</td><td>' + e(x.nama) + '</td><td>' + e(x.jenis) + '</td><td>' + e(x.ket) + '</td><td>' + e(x.tujuan) + '</td><td class="n">' + rp(x.nom) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  if (R.cat.length) h += '<section class="cd"><div class="hd"><h2>Catatan</h2></div><ul class="rtcat">' + R.cat.map(function (x) { return '<li><b>' + e(x.per) + ' · ' + e(x.jenis) + '.</b> ' + e(x.isi) + '</li>'; }).join('') + '</ul></section>';
  return h;
}
function rtXls() {
  var R = H.rt.R; if (!R) return; var pot = H.rt.pot, U = rtUrut(R);
  var fin = R.per.filter(function (x) { return x.kunci; });
  var ring = [['REKAP HONOR KADER POSYANDU - KECAMATAN PALU UTARA'], ['Rentang', rtRentang()], ['Periode terkunci (dihitung)', R.fin], ['Periode belum final (tidak dihitung)', R.jalan.length], ['Jumlah bulan', R.tot.bulan], ['Kader penerima (unik)', R.tot.n], ['Total honor', R.tot.bruto]];
  if (pot) ring.push(['Total potongan', R.tot.pot], ['Ditransfer ke kader', R.tot.tf]);
  var hdP = ['Periode', 'Kader', 'Honor'].concat(pot ? ['Potongan', 'Ditransfer'] : []).concat(['Dana masuk', 'Status']);
  var r2 = [hdP]; R.per.forEach(function (x) { r2.push([x.label, x.n, x.bruto].concat(pot ? [x.pot, x.tf] : []).concat([rtTgl(x.dana), x.kunci ? 'Selesai' : 'Belum final'])); });
  r2.push(['JUMLAH (terkunci)', '', R.tot.bruto].concat(pot ? [R.tot.pot, R.tot.tf] : []).concat(['', '']));
  var r3 = [['Jenis', 'Kader', 'Bulan', 'Honor'].concat(pot ? ['Potongan', 'Ditransfer'] : [])]; JENIS.forEach(function (j) { var g = R.jenis[j]; r3.push([JN_PANJANG[j], g.kader, g.bulan, g.bruto].concat(pot ? [g.pot, g.bruto - g.pot] : [])); });
  var r4 = [['Kelurahan', 'Kader', 'Honor'].concat(pot ? ['Potongan', 'Ditransfer'] : [])]; U.kel.forEach(function (x) { r4.push([x.kel, x.n, x.bruto].concat(pot ? [x.pot, x.bruto - x.pot] : [])); });
  var r5 = [['Posyandu', 'Kelurahan', 'Jenis', 'Kader', 'Honor'].concat(pot ? ['Potongan', 'Ditransfer'] : [])]; U.pos.forEach(function (x) { r5.push([x.pos, x.kel, x.jenis, x.n, x.bruto].concat(pot ? [x.pot, x.bruto - x.pot] : [])); });
  var r6 = [['No', 'Nama', 'Posyandu', 'Kelurahan', 'Jenis', 'Nomor Rekening'].concat(fin.map(function (x) { return x.label; })).concat(['Bulan', 'Total honor']).concat(pot ? ['Potongan', 'Ditransfer'] : [])];
  U.kd.forEach(function (k, i) { r6.push([i + 1, k.nama, k.pos, k.kel, k.jenis, k.no].concat(fin.map(function (x) { return k.per[x.id] || ''; })).concat([k.bulan, k.bruto]).concat(pot ? [k.pot, k.bruto - k.pot] : [])); });
  var sh = [{ nama: 'Ringkasan', rows: ring, cols: [38, 22] }, { nama: 'Per periode', rows: r2, cols: [22, 8, 16, 14, 16, 14, 14] }, { nama: 'Per jenis', rows: r3, cols: [22, 8, 8, 16, 14, 16] }, { nama: 'Per kelurahan', rows: r4, cols: [24, 8, 16, 14, 16] },
    { nama: 'Per Posyandu', rows: r5, cols: [26, 24, 14, 8, 16, 14, 16] }, { nama: 'Per kader', rows: r6, cols: [5, 28, 22, 22, 12, 20].concat(fin.map(function () { return 16; })).concat([8, 16, 14, 16]) }];
  if (pot) { var r7 = [['Periode', 'Kader', 'Jenis', 'Keterangan', 'Tujuan', 'Jumlah']]; R.pot.forEach(function (x) { r7.push([x.per, x.nama, x.jenis, x.ket, x.tujuan, x.nom]); }); sh.push({ nama: 'Potongan', rows: r7, cols: [18, 26, 16, 30, 30, 14] }); }
  var r8 = [['Periode', 'Jenis catatan', 'Keterangan']]; R.cat.forEach(function (x) { r8.push([x.per, x.jenis, x.isi]); }); if (R.cat.length) sh.push({ nama: 'Catatan', rows: r8, cols: [18, 34, 90] });
  unduhXls('Rekap Honor ' + rtRentang().replace(/[^\w ]+/g, '').replace(/\s+/g, ' ') + '.xlsx', sh);
}
/* ---------- klik ---------- */
function pasang(ct) {
  if (ct._hn) return; ct._hn = true;
  ct.addEventListener('click', async function (ev) {
    var t = ev.target.closest('[data-hx],[data-ht],[data-rty],[data-hj],[data-hper],[data-hubah],[data-hbayar],[data-hrek],[data-hlihat],[data-hpot],[data-hfw],[data-hfwl],[data-hrf],[data-hbuka],[data-hhapus],[data-hperm]'); if (!t || !ct.contains(t)) return;
    var d = t.dataset; ev.preventDefault(); ev.stopPropagation();
    try {
      if (d.rty) { if (rtTahun(d.rty)) { H.rt.key = ''; gambar(); } else toast('Tidak ada periode honor di tahun ' + d.rty + '.'); return; }
      if (d.ht) { var tmp = !!navTempel(); if (d.ht === 'rt') H.rt.key = ''; H.tab = d.ht; H.view = ''; if (d.ht === 'rw') H.rw = null; gambar(); keAwalBagian(tmp); return; }
      if (d.hj) { H.jn = d.hj; return gambar(); }
      if (d.hrf) { H.rf = d.hrf; return gambar(); }
      if (d.hper) { H.view = ''; H.tab = 'r'; return muat(d.hper); }
      if (d.hubah) return mUbah(d.hubah);
      if (d.hbayar) return mBayar(d.hbayar);
      if (d.hrek) return mRek(d.hrek);
      if (d.hlihat) { H.lihat[d.hlihat] = !H.lihat[d.hlihat]; return gambar(); }
      if (d.hpot) return mPot(d.hpot);
      if (d.hfw) return mFw(d.hfw);
      if (d.hfwl) return mLihatFw(d.hfwl);
      if (d.hbuka) return mBukaKunci(d.hbuka, d.label);
      if (d.hperm) return mHapusPerm(d.hperm, d.label);
      if (d.hhapus) { if ((await tanya('Hapus periode Honor ' + d.label + '? Hanya bisa sebelum daftar bayar ditandatangani.'))) kirim({ op: 'hapus', per: d.hhapus }, 'Periode dihapus.').then(function () { return muat(); }).catch(gagal); return; }
      var x = d.hx;
      if (x.indexOf('tab:') === 0) { H.tab = x.slice(4); return gambar(); }
      switch (x) {
        case 'muatulang': H.err = ''; return muat(H.per && H.per.id);
        case 'semua': H.view = 'semua'; return gambar();
        case 'tutupsemua': H.view = ''; return gambar();
        case 'baru': return mBaru();
        case 'atur': return mAtur();
        case 'hp': return mHP();
        case 'tambah': return mTambah();
        case 'segarkan': if ((await tanya('Samakan daftar penerima dengan SK terbaru di Data Posyandu? Ubahan nominal yang sudah ada tetap dipakai.'))) kirim({ op: 'segarkan' }, 'Daftar disamakan dengan SK.').catch(gagal); return;
        case 'cetak': if ((await tanya(st().cetak ? 'Catat cetak ulang daftar bayar?' : 'Tandai daftar bayar sudah dicetak?'))) kirim({ op: 'langkah', l: 'cetak' }, 'Dicatat sudah dicetak.').catch(gagal); return;
        case 'ttd': return mTtd();
        case 'rekapok': if ((await tanya('Tandai rekap selesai? Total ' + rp(total().bruto) + '.'))) kirim({ op: 'langkah', l: 'rekap' }, 'Rekap selesai.').then(function () { H.tab = 'kw'; gambar(); }).catch(gagal); return;
        case 'kwok': var kw = kwDariForm(); if (!kw.tgl) { alert('Isi tanggal kwitansi'); return; } kirim({ op: 'langkah', l: 'kw', kw: kw }, 'Kwitansi disimpan.').then(function () { if (!st().berkas) { H.tab = 'bk'; gambar(); } }).catch(gagal); return;
        case 'berkasok': var cek = {}; Array.prototype.forEach.call(ct.querySelectorAll('[data-hcek]'), function (c) { cek[c.dataset.hcek] = c.checked; }); if (['kwitansi', 'rekap', 'daftar', 'sk'].some(function (k) { return !cek[k]; })) { alert('Centang keempat berkas dulu.'); return; } kirim({ op: 'langkah', l: 'berkas', cek: cek }, 'Berkas pengajuan lengkap.').catch(gagal); return;
        case 'setor': return mTgl('Tandai berkas sudah disetor ke DPPKAD?', '<p>Berkas pengajuan Honor ' + e(H.per.label) + ' (' + rp(total().bruto) + ') sudah Anda setor ke DPPKAD.</p>', 'Ya, sudah disetor', { op: 'langkah', l: 'setor' }, 'Dicatat sudah disetor.');
        case 'dana': return mDana();
        case 'potbaru': return mPot(null, 'potong');
        case 'terbaru': return mPot(null, 'teruskan');
        case 'potsalin': return mSalinPot();
        case 'potok': if ((await tanya((H.per.potongan || []).length ? 'Tandai potongan selesai dicatat? Daftar transfer memakai potongan ini.' : 'Tidak ada potongan pada periode ini?'))) kirim({ op: 'langkah', l: 'pot' }, 'Potongan selesai.').then(function () { H.tab = 'tf'; gambar(); }).catch(gagal); return;
        case 'serah': return mTgl('Tandai daftar transfer sudah diserahkan ke bendahara?', '<p>Daftar transfer Honor ' + e(H.per.label) + ' sudah Anda bawa ke bendahara. Transfer dilakukan oleh bendahara.</p>', 'Ya, sudah diserahkan', { op: 'langkah', l: 'serah' }, 'Dicatat sudah diserahkan.');
        case 'selesai': if ((await tanya('Selesaikan dan kunci periode Honor ' + H.per.label + '? Data tidak bisa diubah lagi kecuali kuncinya dibuka.'))) kirim({ op: 'langkah', l: 'selesai' }, 'Periode selesai dan terkunci.').then(function () { H.tab = 'r'; gambar(); }).catch(gagal); return;
        case 'mundur': return mMundur();
        case 'ambilrek': if ((await tanya('Pakai rekening terbaru dari Rekening Kader untuk daftar transfer periode ini?'))) kirim({ op: 'ambilrek' }, 'Rekening diperbarui.').catch(gagal); return;
        case 'pdfdb': return unduhPdf('db', t);
        case 'pdfrk': return unduhPdf('rk', t);
        case 'pdfkw': return unduhPdf('kw', t);
        case 'pdftf': return unduhPdf('tf', t);
        case 'pdfbf': return unduhPdf('bf', t);
        case 'pdfberkas': return unduhPdf('berkas', t);
        case 'gabung': return mGabung();
        case 'arsip': return muatArsip().then(function (A) { return A.dialog(); }).catch(function (er) { alert(er.message); });
        case 'xlsdb': return xlsDaftar();
        case 'xlsrk': return xlsRekap();
        case 'rtxls': return rtXls();
        case 'rtpdf': return unduhRtPdf(t);
        case 'xlstf': return xlsTransfer();
        case 'xlsrek': return xlsRek();
        case 'xlsrw': return xlsRiwayat();
      }
    } catch (er) { alert(er.message); }
  });
  ct.addEventListener('change', function (ev) {
    var t = ev.target, d = t.dataset;
    if (d.rtd !== undefined || d.rts !== undefined) { if (d.rtd !== undefined) H.rt.dari = t.value; else H.rt.sampai = t.value; if (H.rt.dari > H.rt.sampai) { if (d.rtd !== undefined) H.rt.sampai = H.rt.dari; else H.rt.dari = H.rt.sampai; } return gambar(); }
    if (d.rtp !== undefined) { H.rt.pot = !!t.checked; return; }
    if (d.hp !== undefined) { ev.stopPropagation(); H.tab = 'r'; return muat(t.value); }
    if (d.himpor !== undefined) { var f = t.files[0]; t.value = ''; if (f) imporRek(f); return; }
    if (d.hsk) { var f2 = t.files[0]; t.value = ''; if (!f2) return; var inf = { lastChild: document.createElement('span') }; toast('Mengunggah SK ' + d.hsk + '…'); Promise.resolve(PX.unggahSK(d.hsk, f2, inf)).then(function () { return muat(H.per && H.per.id); }); return; }
  });
  ct.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.id === 'hq') { H.q = t.value; clearTimeout(t._t); t._t = setTimeout(function () { gambar(); var q = $('hq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); }
    if (t.id === 'hrq') { H.rq = t.value; clearTimeout(t._t); t._t = setTimeout(function () { gambar(); var q = $('hrq'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 250); }
  });
}

window.HONOR = { render: render, terbilang: terbilang, _H: H, buatPdf: buatPdf, pra: pra };
})();
