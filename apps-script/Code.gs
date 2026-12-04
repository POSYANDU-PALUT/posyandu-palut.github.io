/**
 * Arsip Laporan Posyandu - Kecamatan Palu Utara
 * Tahap 1: data laporan dicatat ke Google Sheets (cepat).
 * Tahap 2: PDF disimpan ke Google Drive (Laporan Posyandu / Tahun / Bulan / Kelurahan / Posyandu)
 * lalu baris yang sama di Sheets diperbarui dengan link file.
 */
var NAMA_FOLDER = 'Laporan Posyandu';
var NAMA_SHEET  = 'Rekap Laporan Posyandu';
var MAKS_BYTE   = 25 * 1024 * 1024;
var KELURAHAN   = ['Kayumalue Ngapa','Kayumalue Pajeko','Mamboro','Mamboro Barat','Taipa'];
var JENIS       = ['Posyandu Balita','Posyandu Lansia'];
var BULAN       = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
var HEADER      = ['Nomor Laporan','Tanggal Kirim','Tahun','Bulan','Kelurahan','Posyandu','Jenis','Tanggal Kegiatan','Nama Kader','Versi','Nama File','Link File','Hasil Kegiatan','Status PDF','Kode QR'];
// Login aplikasi Pantau. Kata sandi TIDAK ditulis di kode ini (kode ini publik di GitHub). Sandi disimpan sebagai hash
// di Script Properties (PANTAU_SANDI_HASH), diatur dari menu Pengaturan di Pantau atau lewat fungsi periksaSandiAdmin().
var PANTAU_USER = 'admin';
var NAMA_PENGATURAN = 'pengaturan-pantau.json';
var ID_RE       = /^[A-Za-z0-9]{6,40}$/;

var TOKEN_BALAS = '';
var ID_AKTIF = '';
var AS_USER = '';
var MODE_TES = false;      // true bila permintaan membawa kode tes yang benar: semua data dibaca dan ditulis di folder TES (terpisah dari data asli)
var UJI_HASH = '30b31af050739ab03ff27e5b30667767cc2a39b050f925850d4d53c2366077c5';
var TES_AKHIR = false;     // kode tes benar tetapi sakelar mode tes di Pantau sudah mati: permintaan ditolak, aplikasi keluar dari mode tes
var PESAN_TES_AKHIR = 'Mode tes sudah berakhir. Aplikasi kembali ke data asli.';
var PESAN_PM = 'Aplikasi sedang dalam pemeliharaan. Mohon tunggu sebentar dan coba lagi nanti.';
var IZIN_TERIMA = false;   // akun penerima hanya boleh dipakai oleh aplikasi Terima   // admin kecamatan melihat sebagai operator kelurahan

/* ---------- mode tes dan pemeliharaan ---------- */
function kodeTesValid(k) {
  k = String(k || '').trim(); if (!k || k.length > 80) return false;
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'lp-uji:' + k, Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('') === UJI_HASH;
}
/** Cache bersama, tetapi kuncinya diberi awalan khusus bila mode tes, sehingga cache data asli tidak tercampur. */
function cacheSkr() {
  var c = CacheService.getScriptCache();
  if (!MODE_TES) return c;
  var P = 'TES_';
  return {
    get: function (k) { return c.get(P + k); },
    put: function (k, v, t) { return c.put(P + k, v, t); },
    remove: function (k) { return c.remove(P + k); },
    removeAll: function (ks) { return c.removeAll((ks || []).map(function (k) { return P + k; })); },
    getAll: function (ks) { var m = c.getAll((ks || []).map(function (k) { return P + k; })), o = {}; Object.keys(m).forEach(function (k) { o[k.slice(P.length)] = m[k]; }); return o; },
    putAll: function (o, t) { var m = {}; Object.keys(o).forEach(function (k) { m[P + k] = o[k]; }); return c.putAll(m, t); }
  };
}
/** Versi simpanan sementara. Dinaikkan setiap kali berkas pengaturan atau berkas honor berubah, sehingga simpanan lama otomatis tidak terpakai lagi. */
var VER_MEM = {};   // dibaca sekali per permintaan
function verCache(n) {
  var k = 'VER_' + n + (MODE_TES ? '_TES' : '');
  if (VER_MEM[k] !== undefined) return VER_MEM[k];
  try { VER_MEM[k] = PropertiesService.getScriptProperties().getProperty(k) || '0'; } catch (x) { return '0'; }
  return VER_MEM[k];
}
function naikVer(n) {
  try { var k = 'VER_' + n + (MODE_TES ? '_TES' : ''), lama = parseInt(verCache(n), 10) || 0, v = String(Math.max(Date.now(), lama + 1));
    PropertiesService.getScriptProperties().setProperty(k, v); VER_MEM[k] = v; } catch (x) {}
}

/* ===================== Penyimpanan cepat (11 Nov 2026) =====================
   Dulu satu kali simpan (mis. menandai langkah honor) mencari berkas di Drive berdasarkan nama, membaca ulang, lalu menulis
   satu per satu: 17-18 panggilan Drive berurutan, 10-15 detik. Sekarang:
   1) ID setiap berkas diingat di cache, jadi tidak perlu mencari berdasarkan nama lagi;
   2) isi berkas honor, catatan aktivitas, dan profil disimpan juga di cache SESUDAH berhasil ditulis ke Drive, jadi pembacaan tidak ke Drive;
   3) selama satu permintaan simpan, semua penulisan dikumpulkan lalu dikirim ke Drive BERSAMAAN sebelum jawaban dikirim
      (jawaban "berhasil" hanya dikirim bila semua sudah tertulis). Bila cara bersamaan tidak bisa, berkas ditulis satu per satu seperti dulu. */
var ANTRI = null, ANTRI_URUT = [], FID_MEM = {}, T_MULAI = 0, T_KUNCI = 0, VIA_F = false, INFO_TULIS = null;
function verRuang(ruang) { return verCache(ruang === 'H' ? 'H' : 'F'); }
function folderRuang(ruang) { return ruang === 'H' ? folderHonor() : induk(); }
function kunciFid(ruang, nb) { return 'fid_' + ruang + '_' + verRuang(ruang) + '_' + nb; }
function ingatFid(ruang, nb, id) { var k = kunciFid(ruang, nb); FID_MEM[k] = id; try { cacheSkr().put(k, id, 21600); } catch (x) {} }
function lupaFid(ruang, nb) { var k = kunciFid(ruang, nb); delete FID_MEM[k]; try { cacheSkr().remove(k); } catch (x) {} }
function fidTersimpan(ruang, nb) {
  var k = kunciFid(ruang, nb);
  if (FID_MEM[k]) return FID_MEM[k];
  var id = null; try { id = cacheSkr().get(k); } catch (x) {}
  if (id) FID_MEM[k] = id;
  return id;
}
/** Berkas (objek Drive) berdasarkan nama, lewat ID yang diingat bila ada. null bila belum ada. */
function berkasRuang(ruang, nb) {
  var id = fidTersimpan(ruang, nb);
  if (id === '-') return null;   // berkas honor yang belum pernah dibuat (semua penulisan honor lewat tulisTeks, jadi tanda ini selalu benar)
  if (id) { try { return DriveApp.getFileById(id); } catch (x) { lupaFid(ruang, nb); } }
  var it = folderRuang(ruang).getFilesByName(nb);
  if (!it.hasNext()) { if (ruang === 'H') ingatFid(ruang, nb, '-'); return null; }
  var f = it.next(); ingatFid(ruang, nb, f.getId()); return f;
}
/* Isi besar dipotong 30.000 huruf per bagian (batas cache 100 KB per nilai). */
function cacheAmbilTeks(k) {
  var c = cacheSkr(), v = c.get(k); if (v == null) return null;
  if (v.charAt(0) !== '#') return v;
  var n = parseInt(v.slice(1), 10), ks = []; for (var i = 0; i < n; i++) ks.push(k + '#' + i);
  var m = c.getAll(ks), out = ''; for (var j = 0; j < n; j++) { if (m[ks[j]] == null) return null; out += m[ks[j]]; }
  return out;
}
function cacheTaruhTeks(k, t) {
  var c = cacheSkr(), P = 30000;
  if (t.length <= P) { c.put(k, t, 21600); return; }
  var n = Math.ceil(t.length / P); if (n > 60) { c.remove(k); return; }
  var o = {}; for (var i = 0; i < n; i++) o[k + '#' + i] = t.slice(i * P, (i + 1) * P);
  c.putAll(o, 21600); c.put(k, '#' + n, 21600);
}
function cacheBuang(k) { try { cacheSkr().remove(k); } catch (x) {} }
/** Baca teks berkas: antrean permintaan ini, lalu cache, lalu Drive. ck = kunci cache (null = tanpa cache). */
function bacaTeks(ruang, nb, ck) {
  if (ANTRI && ANTRI[ruang + '|' + nb]) return ANTRI[ruang + '|' + nb].t;
  if (ck) { try { var v = cacheAmbilTeks(ck); if (v != null) return v; } catch (x) {} }
  var f = berkasRuang(ruang, nb); if (!f) return null;
  var t = f.getBlob().getDataAsString();
  if (ck) { try { cacheTaruhTeks(ck, t); } catch (x) { cacheBuang(ck); } }
  return t;
}
/** Tulis teks berkas. Di dalam permintaan simpan: dikumpulkan dulu (dikirim bersamaan di kirimAntri). */
function tulisTeks(ruang, nb, t, ck) {
  if (ANTRI) { var k = ruang + '|' + nb; if (!ANTRI[k]) ANTRI_URUT.push(k); ANTRI[k] = { ruang: ruang, nb: nb, t: t, ck: ck }; return; }
  tulisDrive(ruang, nb, t);
  if (ck) { try { cacheTaruhTeks(ck, t); } catch (x) { cacheBuang(ck); } }
}
function tulisDrive(ruang, nb, t) {
  var f = berkasRuang(ruang, nb);
  if (f) { f.setContent(t); return; }
  f = folderRuang(ruang).createFile(nb, t, MimeType.PLAIN_TEXT); ingatFid(ruang, nb, f.getId());
}
/** Kirim semua tulisan yang terkumpul ke Drive. Gagal = galat (jawaban menjadi "gagal"), cache berkas itu dibuang. */
function kirimAntri() {
  var q = ANTRI, urut = ANTRI_URUT; ANTRI = null; ANTRI_URUT = [];
  if (!q || !urut.length) return;
  var tugas = urut.map(function (k) { return q[k]; }), sisa = [], siap = [], c = cacheSkr();
  tugas.forEach(function (x) { var id = fidTersimpan(x.ruang, x.nb); if (id === '-') id = null; else if (!id) { try { var f = berkasRuang(x.ruang, x.nb); if (f) id = f.getId(); } catch (e) {} } if (id) siap.push({ x: x, id: id }); else sisa.push(x); });
  var paralel = false; try { paralel = !c.get('tulis_paralel_mati'); } catch (e) {}
  var t0 = Date.now(); INFO_TULIS = { m: paralel ? 'p' : 's', n: tugas.length, b: tugas.reduce(function (a, x) { return a + x.t.length; }, 0) };
  if (siap.length && paralel) {
    var gagal = siap;
    try {
      var tok = ScriptApp.getOAuthToken();
      var rs = UrlFetchApp.fetchAll(siap.map(function (g) {
        return { url: 'https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(g.id) + '?uploadType=media&supportsAllDrives=true&fields=id',
                 method: 'patch', contentType: 'text/plain; charset=utf-8', payload: g.x.t, headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true };
      }));
      gagal = siap.filter(function (g, i) { var k = rs[i] && rs[i].getResponseCode(); return !(k >= 200 && k < 300); });
      if (gagal.length) { var i0 = siap.indexOf(gagal[0]); try { INFO_TULIS.e = rs[i0].getResponseCode() + ' ' + String(rs[i0].getContentText()).slice(0, 160); } catch (e3) {} INFO_TULIS.m = 'c'; }
      if (gagal.length === siap.length) { try { c.put('tulis_paralel_mati', '1', 21600); } catch (e) {} }
    } catch (e) { gagal = siap; INFO_TULIS.m = 'c'; INFO_TULIS.e = String(e.message || e).slice(0, 160); try { c.put('tulis_paralel_mati', '1', 3600); } catch (e2) {} }
    siap = gagal;
  }
  siap.forEach(function (g) { sisa.push(g.x); });
  sisa.sort(function (a, b) { return /riwayat|log-aktivitas/.test(a.nb) - /riwayat|log-aktivitas/.test(b.nb); });   // data utama dulu, catatan belakangan
  var err = null;
  sisa.forEach(function (x) { if (err) return; try { tulisDrive(x.ruang, x.nb, x.t); } catch (e) { err = e; } });
  if (err) {
    tugas.forEach(function (x) { if (x.ck) cacheBuang(x.ck); });
    naikVer('H'); naikVer('F'); naikVer('PG'); PG_MEM = {};
    throw new Error('Gagal menyimpan ke Drive, coba lagi. (' + (err.message || err) + ')');
  }
  INFO_TULIS.w = Date.now() - t0;
  tugas.forEach(function (x) { if (x.ck) { try { cacheTaruhTeks(x.ck, x.t); } catch (e) { cacheBuang(x.ck); } } });
}
function batalAntri() { ANTRI = null; ANTRI_URUT = []; }
/** Jalankan sekali dari editor Apps Script (pilih izinkanAkses lalu Jalankan) untuk memberi izin menulis bersamaan ke Drive. */
function izinkanAkses() {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  try { CacheService.getScriptCache().removeAll(['tulis_paralel_mati', 'TES_tulis_paralel_mati']); } catch (x) {}
  var ok = r.getResponseCode() === 200;
  if (ok) {   // uji menulis sungguhan ke satu berkas kecil (isi sama), memakai jalur yang sama dengan aplikasi
    var f = berkasRuang('H', 'honor-indeks.json');
    if (f) { var u = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files/' + f.getId() + '?uploadType=media&supportsAllDrives=true&fields=id', { method: 'patch', contentType: 'text/plain; charset=utf-8', payload: f.getBlob().getDataAsString(), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
      if (u.getResponseCode() !== 200) { ok = false; r = u; } }
  }
  Logger.log(ok ? 'BERHASIL: izin sudah diberikan, penyimpanan cepat aktif.' : 'Belum berhasil (kode ' + r.getResponseCode() + '): ' + r.getContentText().slice(0, 300));
  return ok;
}
var PG_MEM = {};
/** Waktu selesai pemeliharaan (milidetik) bila sedang menyala, selain itu 0. */
function pemeliharaanSampai() {
  try {
    var o = JSON.parse(PropertiesService.getScriptProperties().getProperty('PEMELIHARAAN') || 'null');
    if (o && o.sampai > Date.now()) return o.sampai;
  } catch (x) {}
  return 0;
}
/** Dipakai doGet/doPost: true bila permintaan ini harus ditolak karena pemeliharaan. Admin utama dan perangkat penguji (kode tes) dikecualikan. */
function tertahanPemeliharaan(u, pw, bolehTanpaLogin) {
  var pm = MODE_TES ? 0 : pemeliharaanSampai();
  if (!pm) return 0;
  if (bolehTanpaLogin) return 0;
  if (u && pw) {
    var as0 = AS_USER; AS_USER = '';
    var w = null; try { w = masuk(u, pw); } catch (x) { w = null; }
    AS_USER = as0;
    if (w && w.peran === 'utama') return 0;
  }
  return pm;
}
function aturPemeliharaan(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh mengatur pemeliharaan'); }
  var jam = parseInt(d.jam, 10) || 0, props = PropertiesService.getScriptProperties();
  if (parseInt(d.tambah, 10) === 1) {
    var ada = pemeliharaanSampai(); if (!ada) throw new Error('Mode tes belum menyala');
    var sb = Math.min(ada + 3600000, Date.now() + 12 * 3600000);
    props.setProperty('PEMELIHARAAN', JSON.stringify({ sampai: sb, oleh: w.u }));
    catatLog(w.u, 'menambah 1 jam mode tes dan pemeliharaan');
    return simpanHasil({ ok: true, pemeliharaan: sb }, 'a');
  }
  if (jam <= 0) { props.deleteProperty('PEMELIHARAAN'); catatLog(w.u, 'mematikan mode tes dan pemeliharaan'); return simpanHasil({ ok: true, pemeliharaan: 0 }, 'a'); }
  if ([1, 3, 6].indexOf(jam) < 0) throw new Error('Lama pemeliharaan 1, 3, atau 6 jam');
  var sampai = Date.now() + jam * 3600000;
  props.setProperty('PEMELIHARAAN', JSON.stringify({ sampai: sampai, oleh: w.u }));
  catatLog(w.u, 'menyalakan mode tes dan pemeliharaan ' + jam + ' jam');
  return simpanHasil({ ok: true, pemeliharaan: sampai }, 'a');
}
var TES_MEM = null;
/** Folder data tes (di dalam folder utama). Saat baru dibuat, diisi salinan data Posyandu dan pengaturan supaya aplikasi langsung bisa dicoba. */
function indukTes() {
  if (TES_MEM) return TES_MEM;
  var asli = indukAsli(), it = asli.getFoldersByName('TES'), baru = !it.hasNext(), f = baru ? asli.createFolder('TES') : it.next();
  if (baru) {
    var ai = asli.getFiles();
    while (ai.hasNext()) {
      var x = ai.next(), n = x.getName();
      if (n === NAMA_POS || n === NAMA_PENGATURAN || /^pengaturan-pantau-.+\.json$/.test(n)) { try { x.makeCopy(n, f); } catch (e) {} }
    }
  }
  TES_MEM = f;
  return f;
}
function infoTes() {
  var r = { lap: 0, terima: 0 };
  try { var sh = lembar(); r.lap = Math.max(0, sh.getLastRow() - 1); } catch (x) {}
  try { var sl = bacaSetorLengkap(); Object.keys(sl.t).forEach(function (pr) { r.terima += Object.keys(sl.t[pr]).length; }); } catch (x) {}
  return r;
}
function kosongkanTes(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh mengosongkan data tes'); }
  if (!MODE_TES) throw new Error('Nyalakan mode tes di Pantau dan di perangkat ini dulu');
  var asli = indukAsli(), it = asli.getFoldersByName('TES');
  while (it.hasNext()) it.next().setTrashed(true);
  var props = PropertiesService.getScriptProperties(), sid = props.getProperty('SHEET_ID_TES');
  if (sid) { try { DriveApp.getFileById(sid).setTrashed(true); } catch (x) {} props.deleteProperty('SHEET_ID_TES'); }
  TES_MEM = null; HFOLD_MEM = null; PG_MEM = {}; props.setProperty('STAMP_TES', String(Date.now())); props.setProperty('VER_PG_TES', String(Date.now())); props.setProperty('VER_H_TES', String(Date.now())); props.setProperty('VER_F_TES', String(Date.now())); VER_MEM = {}; FID_MEM = {};
  return simpanHasil({ ok: true, tes: infoTes() }, 'a');
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  AS_USER = String(p.as || '').toLowerCase();
  MODE_TES = kodeTesValid(p.tes); TES_AKHIR = MODE_TES && !pemeliharaanSampai();   // MODE_TES tetap menyala agar awalan cache hasil konsisten; TES_AKHIR menolak permintaan
  var cb = /^[A-Za-z0-9_]{1,40}$/.test(String(p.cb || '')) ? String(p.cb) : '';
  var hasil = { ok: true, pesan: 'Arsip Laporan Posyandu aktif' };
  var cache = cacheSkr();
  var tahan = (p.aksi === 'cek' || p.aksi === 'hasil' || p.aksi === 'daftarpos' || !p.aksi) ? 0 : tertahanPemeliharaan(p.u, p.p, false);
  if (TES_AKHIR && p.aksi !== 'cek' && p.aksi !== 'hasil') {
    hasil = { ok: false, tesmati: true, pesan: PESAN_TES_AKHIR };
  } else if (tahan) {
    hasil = { ok: false, pemeliharaan: tahan, pesan: PESAN_PM };
  } else if (p.aksi === 'cek' && ID_RE.test(String(p.id))) {
    hasil = { ok: cache.get('lp_' + p.id + '_' + parseInt(p.i, 10)) != null };
  } else if (p.aksi === 'hasil' && ID_RE.test(String(p.id)) && (p.tag === 'c' || p.tag === 's' || p.tag === 'a')) {
    var v = cache.get('hasil_' + p.tag + '_' + p.id);
    hasil = v ? JSON.parse(v) : { ok: false, tunggu: true };
  }
  else if (p.aksi === 'daftarpos') {
    // Publik (untuk aplikasi kader): nama, kelurahan, jenis, dan nama kader aktif sesuai SK. Nomor HP tidak ikut.
    var ps = bacaPengaturan(PANTAU_USER, true);
    hasil = { ok: true, list: bacaPos().filter(function (x) { return x.aktif !== false; })
      .map(function (x) {
        return { nama: x.nama, kel: x.kel, jenis: x.jenis,
                 kader: (x.kader || []).filter(function (k) { return k.aktif !== false; }).map(function (k) { return { nama: k.nama, jabatan: k.jabatan }; }) };
      }), info: ps.pengumuman, infoTgl: ps.pengumumanTgl, wa: ps.wa, batas: ps.batas, bb: ps.bb || {}, pemeliharaan: MODE_TES ? 0 : pemeliharaanSampai() };
  }
  else if (p.aksi === 'posyandu') {
    if (masuk(p.u, p.p)) {
      var w0 = masuk(p.u, p.p);
      hasil = { ok: true, list: bacaPos().filter(function (x) { return w0.peran !== 'admin' || x.kel === w0.kel; }),
                sk: bacaPengaturan(PANTAU_USER, true).sk, kel: w0.kel || '', fitur: ['alias'] };
    } else {
      hasil = gagalLogin();
    }
  }
  else if (p.aksi === 'daftar') {
    var w1 = masuk(p.u, p.p);
    if (w1) {
      hasil = daftarLaporan(w1.peran === 'admin' ? w1.kel : '');
      hasil.peran = w1.peran; hasil.kel = w1.kel || ''; hasil.st = bacaStamp();
    } else {
      hasil = gagalLogin();
    }
  }
  else if (p.aksi === 'profil') {
    var w2 = masuk(p.u, p.p);
    if (w2) {
      var c = bacaPengaturan(w2.u), bs = bacaPengaturan(PANTAU_USER);
      hasil = { ok: true, cepat: 1, nama: c.nama, nip: c.nip, jabatan: c.jabatan, unit: c.unit, foto: c.foto, gaya: c.gaya || '',
                banners: bs.banners, batas: bs.batas, batasKel: bs.batasKel, bb: bs.bb || {}, sk: bs.sk, pejabat: bs.pejabat || {}, pengumuman: bs.pengumuman, wa: bs.wa, fisik: bs.fisik, peran: w2.peran, kel: w2.kel || '' };
      if (w2.peran === 'utama') { hasil.admins = daftarAdmin(); hasil.ruang = bacaRuang(); hasil.penerima = infoPenerima(); hasil.pemeliharaan = pemeliharaanSampai(); if (MODE_TES) hasil.tes = infoTes(); }
      hasil.modeTes = MODE_TES;
    } else {
      hasil = gagalLogin();
    }
  }
  else if (p.aksi === 'ubah') {
    // Pemeriksaan ringan untuk Pantau: hanya menjawab apakah ada perubahan data sejak terakhir.
    if (masuk(p.u, p.p)) hasil = { ok: true, st: bacaStamp() };
    else hasil = gagalLogin();
  }
  else if (p.aksi === 'cadangan') {
    var w4 = masuk(p.u, p.p);
    if (w4 && w4.peran === 'utama') hasil = { ok: true, cadangan: daftarCadangan() };
    else if (w4) hasil = { ok: false, pesan: 'Hanya admin utama yang boleh melihat cadangan' };
    else hasil = gagalLogin();
  }
  else if (p.aksi === 'setoran') {
    // Status penyerahan laporan ke kecamatan untuk satu bulan (hanya setelah login).
    var w6 = masuk(p.u, p.p);
    if (!w6) hasil = gagalLogin();
    else if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(String(p.per || ''))) hasil = { ok: false, pesan: 'Bulan tidak valid' };
    else { var sj = bacaSetorLengkap(); hasil = { ok: true, per: String(p.per), data: sj.d[String(p.per)] || {}, via: sj.t[String(p.per)] || {} }; }
  }
  else if (p.aksi === 'tcari') { hasil = terimaCari(p); }
  else if (p.aksi === 'trekap') { hasil = terimaRekap(p); }
  else if (p.aksi === 'tterima' || p.aksi === 'tbatal' || p.aksi === 'tmanual') { hasil = terimaGet(p); }
  else if (p.aksi === 'tlembar') { hasil = terimaLembarCari(p); }
  else if (p.aksi === 'tlterima') { hasil = terimaLembarGet(p); }
  else if (p.aksi === 'ttukar') { hasil = terimaTukarKunci(p); }
  else if (p.aksi === 'lembarkel') { hasil = lembarKelurahan(p); }
  else if (p.aksi === 'honor') { try { hasil = honorGet(p); } catch (er) { hasil = { ok: false, pesan: String(er.message || er) }; } }
  else if (p.aksi === 'hp') { try { hasil = hpGet(p); } catch (er) { hasil = { ok: false, pesan: String(er.message || er) }; } }
  else if (p.aksi === 'pdf') {
    // Unduh PDF laporan (hanya setelah login). Operator hanya boleh laporan kelurahannya.
    var w5 = masuk(p.u, p.p);
    if (w5) hasil = ambilPdf(String(p.n || ''), w5);
    else hasil = gagalLogin();
  }
  else if (p.aksi === 'log') {
    var w3 = masuk(p.u, p.p);
    if (w3 && w3.peran === 'utama') {
      var zl = Session.getScriptTimeZone();
      hasil = { ok: true, log: bacaLog().map(function (x) { return { t: Utilities.formatDate(new Date(x.t), zl, 'dd/MM/yyyy HH:mm'), u: x.u, a: x.a }; }) };
    } else {
      Utilities.sleep(1200);
      hasil = { ok: false, login: false, pesan: 'Hanya admin utama yang boleh melihat catatan perubahan' };
    }
  }
  var teks = JSON.stringify(hasil);
  if (cb) return ContentService.createTextOutput(cb + '(' + teks + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(teks).setMimeType(ContentService.MimeType.JSON);
}

/** Login Pantau: hanya cocok dengan hash yang tersimpan. Bila belum ada hash sama sekali, login ditolak (jalankan periksaSandiAdmin sekali). */
function hashSandi(t) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'pantau|' + String(t), Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}
function sandiBenar(u, p) {
  if (String(u || '') !== PANTAU_USER) return false;
  var h = PropertiesService.getScriptProperties().getProperty('PANTAU_SANDI_HASH');
  return h ? hashSandi(p) === h : false;
}
/** Jalankan dari editor Apps Script. Bila sandi admin sudah diganti: hanya melapor. Bila belum: membuat sandi sementara acak,
 *  menyimpannya sebagai hash, dan menampilkannya SEKALI di Log eksekusi (ganti segera lewat Pantau > Pengaturan). */
function periksaSandiAdmin() {
  var sp = PropertiesService.getScriptProperties();
  if (sp.getProperty('PANTAU_SANDI_HASH')) { Logger.log('AMAN: sandi admin sudah diganti dan tersimpan sebagai hash. Tidak ada yang diubah.'); return 'aman'; }
  var huruf = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', t = '';
  for (var i = 0; i < 12; i++) t += huruf.charAt(Math.floor(Math.random() * huruf.length));
  sp.setProperty('PANTAU_SANDI_HASH', hashSandi(t));
  Logger.log('Sandi admin BELUM pernah diganti. Sandi sementara dibuat. Masuk ke Pantau dengan pengguna "admin" dan sandi: ' + t + '  (segera ganti di Pantau > Pengaturan; sandi ini tidak disimpan di mana pun).');
  return 'sementara';
}
/** Admin tambahan (maksimal 5): nama pengguna dan hash kata sandi di Script Properties. */
var MAKS_ADMIN = 5;
function bacaAdmin() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PANTAU_ADMINS') || '{}'); } catch (x) { return {}; }
}
/** Akun penerima aplikasi Terima Posyandu (maksimal 10): [{u, h (hash), nama, buat}]. Hanya bisa scan dan konfirmasi penerimaan.
 *  Format lama (satu akun {u,h,nama}) otomatis dibaca sebagai daftar berisi satu akun. */
var MAKS_PENERIMA = 10;
function daftarPenerima() {
  var o; try { o = JSON.parse(PropertiesService.getScriptProperties().getProperty('PANTAU_PENERIMA') || '{}'); } catch (x) { o = {}; }
  if (Array.isArray(o.list)) return o.list;
  return o && o.u ? [{ u: o.u, h: o.h, nama: o.nama || '', buat: 0 }] : [];
}
function simpanPenerima(list) { PropertiesService.getScriptProperties().setProperty('PANTAU_PENERIMA', JSON.stringify({ list: list })); }
function cariPenerima(k) { var l = daftarPenerima(); for (var i = 0; i < l.length; i++) if (l[i].u === k) return l[i]; return null; }
function bacaPakai() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PANTAU_PENERIMA_PAKAI') || '{}'); } catch (x) { return {}; } }
/** Catat kapan petugas terakhir memakai aplikasi (paling sering sekali tiap 10 menit, agar cepat). */
function catatPakai(u) {
  try {
    var g = bacaPakai(), now = Date.now();
    if (g[u] && now - g[u] < 600000) return;
    g[u] = now; PropertiesService.getScriptProperties().setProperty('PANTAU_PENERIMA_PAKAI', JSON.stringify(g));
  } catch (x) {}
}
function bacaKelAdmin() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PANTAU_ADMIN_KEL') || '{}'); } catch (x) { return {}; }
}
function simpanKelAdmin(a) { PropertiesService.getScriptProperties().setProperty('PANTAU_ADMIN_KEL', JSON.stringify(a)); }
function simpanAdmin(a) { PropertiesService.getScriptProperties().setProperty('PANTAU_ADMINS', JSON.stringify(a)); }
function hashAdmin(k, p) { return hashSandi(k + '|' + String(p || '')); }
function berkasProfil(u) { return (!u || u === PANTAU_USER) ? NAMA_PENGATURAN : 'pengaturan-pantau-' + u + '.json'; }
/** Masuk sebagai admin utama atau admin tambahan. Hasil: {u, peran} atau null. Salah berulang akan mengunci akun bertahap. */
function masuk(u, p) {
  u = String(u || ''); KUNCI_INFO = null; GAGAL_PESAN = '';
  var k = kunciAkun(u), dikenal = akunDikenal(k);
  if (dikenal) { var kd = statusKunci(k); if (kd) { KUNCI_INFO = kd; return null; } }
  var w = null;
  if (u === PANTAU_USER) { if (sandiBenar(u, p)) w = { u: u, peran: 'utama' }; }
  else {
    var a = bacaAdmin(), pn = a[k] ? null : cariPenerima(k);
    if (a[k] && a[k] === hashAdmin(k, p)) w = { u: k, peran: 'admin', kel: bacaKelAdmin()[k] || '-' };
    else if (pn && pn.h === hashAdmin(k, p)) w = { u: k, peran: 'terima', nama: pn.nama || 'Operator Kecamatan' };
  }
  if (w) {
    if (dikenal) hapusGagal(k);
    if (w.peran === 'terima' && !IZIN_TERIMA) return null;   // akun penerima tidak berlaku untuk aplikasi lain
    // Hanya admin kecamatan yang boleh masuk sebagai operator kelurahan (tanpa kata sandi operator).
    if (w.peran === 'utama' && AS_USER && AS_USER !== PANTAU_USER && bacaAdmin()[AS_USER]) w = { u: AS_USER, peran: 'admin', kel: bacaKelAdmin()[AS_USER] || '-' };
    return w;
  }
  if (dikenal) { catatGagal(k); }
  return null;
}
// ===================== Kunci login bertahap =====================
// Salah kata sandi 5 kali: terkunci 5 menit; 10 kali: 10 menit; 15 kali: 15 menit; 20 kali: terkunci sampai dibuka admin kecamatan.
// Akun admin utama tidak pernah terkunci permanen (maksimal 60 menit), agar tidak bisa dikunci oleh orang lain.
var KUNCI_INFO = null, GAGAL_PESAN = '';
function bacaGagal() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('PANTAU_GAGAL') || '{}'); } catch (x) { return {}; } }
function simpanGagal(g) { PropertiesService.getScriptProperties().setProperty('PANTAU_GAGAL', JSON.stringify(g)); }
function kunciAkun(u) { return u === PANTAU_USER ? PANTAU_USER : String(u || '').toLowerCase(); }
function akunDikenal(k) { return k === PANTAU_USER || !!bacaAdmin()[k] || !!cariPenerima(k); }
function statusKunci(k) {
  var e = bacaGagal()[k];
  if (!e) return null;
  if (e.perm && k !== PANTAU_USER) return { permanen: true, menit: 0 };
  if (e.sampai && e.sampai > Date.now()) return { permanen: false, menit: Math.ceil((e.sampai - Date.now()) / 60000) };
  return null;
}
function hapusGagal(k) { var g = bacaGagal(); if (g[k]) { delete g[k]; simpanGagal(g); } }
function catatGagal(k) {
  var g = bacaGagal(), now = Date.now(), e = g[k] || { n: 0, t: 0 };
  if (!e.perm && e.t && now - e.t > 24 * 3600000) e.n = 0;
  e.n++; e.t = now;
  if (e.n >= 20) {
    if (k === PANTAU_USER) { if (e.n % 5 === 0) e.sampai = now + 60 * 60000; }
    else e.perm = true;
  } else if (e.n % 5 === 0) e.sampai = now + (e.n / 5) * 5 * 60000;
  g[k] = e; simpanGagal(g);
  var kd = statusKunci(k);
  if (kd) { KUNCI_INFO = kd; return; }
  var sisa = 5 - (e.n % 5);
  if (k !== PANTAU_USER && e.n >= 15) GAGAL_PESAN = '. Peringatan: akun terkunci permanen setelah ' + (20 - e.n) + ' kali salah lagi';
  else if (sisa <= 2) GAGAL_PESAN = '. Sisa ' + sisa + ' percobaan sebelum dikunci sementara';
}
/** Jawaban untuk login yang gagal (salah sandi atau sedang terkunci). */
function gagalLogin() {
  if (TRM_K_SALAH) { TRM_K_SALAH = false; return { ok: false, login: false, pesan: 'Akses HP ini tidak berlaku lagi. Minta tautan akses baru ke admin kecamatan.' }; }
  if (KUNCI_INFO) {
    return { ok: false, login: false, kunci: true, permanen: !!KUNCI_INFO.permanen,
             pesan: KUNCI_INFO.permanen ? 'Akun terkunci karena terlalu banyak salah memasukkan kata sandi. Hubungi admin kecamatan untuk membuka aplikasi.'
                                        : 'Terlalu banyak salah memasukkan kata sandi. Coba lagi dalam ' + KUNCI_INFO.menit + ' menit.' };
  }
  Utilities.sleep(1200);
  return { ok: false, login: false, pesan: 'Nama pengguna atau kata sandi salah' + GAGAL_PESAN };
}
/** Darurat: jalankan dari editor Apps Script untuk membuka semua akun yang terkunci (termasuk admin utama). */
function bukaSemuaKunci() { simpanGagal({}); }

/** Daftar petugas penerima beserta kunci, terakhir dipakai, dan jumlah laporan yang sudah diterimanya. */
function infoPenerima() {
  var pakai = bacaPakai(), jml = {};
  try {
    var sl = bacaSetorLengkap();
    Object.keys(sl.t).forEach(function (pr) { Object.keys(sl.t[pr]).forEach(function (id) { var by = sl.t[pr][id].by; if (by && (sl.d[pr] || {})[id]) jml[by] = (jml[by] || 0) + 1; }); });
  } catch (x) {}
  return daftarPenerima().map(function (q) { return { u: q.u, nama: q.nama || '', kunci: statusKunci(q.u), buat: q.buat || 0, pakai: pakai[q.u] || 0, jml: jml[q.u] || 0, hp: q.hp === 'iphone' ? 'iphone' : 'android', perangkat: trmJumlah(q.u) }; });
}
/** Periksa sandi admin utama di server (untuk tindakan penting). Salah berulang ikut menghitung kunci login. */
function cekKonfirmasi(w, k) {
  var x = masuk(w.u, String(k || ''));
  if (!x) { Utilities.sleep(1200); throw new Error('Sandi tidak cocok'); }
}
function daftarAdmin() {
  var a = bacaAdmin();
  return Object.keys(a).sort().map(function (k) { var c = bacaPengaturan(k, true); return { u: k, nama: c.nama, nip: c.nip, kel: bacaKelAdmin()[k] || '', kunci: statusKunci(k) }; });
}
/** Hanya admin utama: tambah, hapus, atau ganti kata sandi admin tambahan. */
function kelola(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh mengelola admin'); }
  var a = bacaAdmin(), nu = String(d.nu || '').toLowerCase().trim(), ns = String(d.ns || '');
  if (d.op === 'penerima' || d.op === 'hapuspenerima') {
    var lp = daftarPenerima(), ip = -1; lp.forEach(function (q, i) { if (q.u === nu) ip = i; });
    if (d.op === 'hapuspenerima') {
      if (ip < 0) throw new Error('Petugas penerima tidak ditemukan');
      var nmh = lp[ip].nama || nu; lp.splice(ip, 1); simpanPenerima(lp); hapusGagal(nu); trmCabut(nu);
      catatLog(w.u, 'menghapus petugas penerima ' + nmh + ' (' + nu + ')');
    } else {
      if (!/^[a-z0-9]{3,20}$/.test(nu)) throw new Error('Nama pengguna 3-20 huruf kecil atau angka');
      if (nu === PANTAU_USER.toLowerCase() || a[nu]) throw new Error('Nama pengguna itu sudah dipakai akun lain');
      var nmp = bersih(d.nama, 40);
      if (!nmp) throw new Error('Isi nama petugas penerima');
      if (ip < 0 && lp.length >= MAKS_PENERIMA) throw new Error('Petugas penerima sudah penuh (maksimal ' + MAKS_PENERIMA + ')');
      if (ns) {
        if (ns.length < 6 || ns.length > 60) throw new Error('Kata sandi minimal 6 karakter');
      } else if (ip < 0) throw new Error('Kata sandi minimal 6 karakter');
      var hpn = d.hp === 'iphone' ? 'iphone' : 'android';
      if (ip < 0) { lp.push({ u: nu, h: hashAdmin(nu, ns), nama: nmp, buat: Date.now(), hp: hpn }); catatLog(w.u, 'menambah petugas penerima ' + nmp + ' (' + nu + ')'); }
      else {
        var lamaNm = lp[ip].nama || '';
        if (ns) { lp[ip].h = hashAdmin(nu, ns); delete lp[ip].bk; trmCabut(nu); }
        lp[ip].nama = nmp;
        if (d.hp !== undefined) lp[ip].hp = hpn;
        catatLog(w.u, (ns ? 'membuat tautan akses baru untuk petugas penerima ' : 'mengubah nama petugas penerima ') + nmp + ' (' + nu + ')' + (lamaNm && lamaNm !== nmp ? ' dari ' + lamaNm : ''));
      }
      simpanPenerima(lp); hapusGagal(nu);
    }
    return simpanHasil({ ok: true, admins: daftarAdmin(), penerima: infoPenerima() }, 'a');
  }
  if (d.op !== 'daftar') {
    if (!/^[a-z0-9]{3,20}$/.test(nu)) throw new Error('Nama pengguna 3-20 huruf kecil atau angka');
    if (nu === PANTAU_USER.toLowerCase()) throw new Error('Nama pengguna itu dipakai admin utama');
  }
  if (d.op === 'tambah') {
    if (a[nu]) throw new Error('Nama pengguna sudah dipakai');
    if (Object.keys(a).length >= MAKS_ADMIN) throw new Error('Admin tambahan sudah penuh (maksimal ' + MAKS_ADMIN + ')');
    if (ns.length < 6 || ns.length > 60) throw new Error('Kata sandi minimal 6 karakter');
    var kl = String(d.kel || '');
    if (KELURAHAN.indexOf(kl) < 0) throw new Error('Pilih kelurahan untuk operator');
    a[nu] = hashAdmin(nu, ns); simpanAdmin(a);
    var km = bacaKelAdmin(); km[nu] = kl; simpanKelAdmin(km);
    var nm = bersih(d.nama, 40);
    if (nm) simpanPengaturan({ nama: nm, nip: '', jabatan: '', unit: '', foto: '' }, nu);
    catatLog(w.u, 'menambah operator ' + nu + ' (Kelurahan ' + kl + ')');
  } else if (d.op === 'sandi') {
    if (!a[nu]) throw new Error('Admin tidak ditemukan');
    if (ns.length < 6 || ns.length > 60) throw new Error('Kata sandi minimal 6 karakter');
    a[nu] = hashAdmin(nu, ns); simpanAdmin(a); hapusGagal(nu);
    catatLog(w.u, 'mengganti kata sandi operator ' + nu);
  } else if (d.op === 'kel') {
    if (!a[nu]) throw new Error('Admin tidak ditemukan');
    if (KELURAHAN.indexOf(String(d.kel || '')) < 0) throw new Error('Kelurahan tidak dikenal');
    var k2 = bacaKelAdmin(); k2[nu] = String(d.kel); simpanKelAdmin(k2);
    catatLog(w.u, 'memindahkan operator ' + nu + ' ke Kelurahan ' + d.kel);
  } else if (d.op === 'buka') {
    if (!a[nu] && !cariPenerima(nu)) throw new Error('Admin tidak ditemukan');
    hapusGagal(nu);
    catatLog(w.u, 'membuka kunci akun operator ' + nu);
  } else if (d.op === 'hapus') {
    if (!a[nu]) throw new Error('Admin tidak ditemukan');
    delete a[nu]; simpanAdmin(a); hapusGagal(nu);
    var k3 = bacaKelAdmin(); delete k3[nu]; simpanKelAdmin(k3);
    var it = induk().getFilesByName(berkasProfil(nu));
    while (it.hasNext()) it.next().setTrashed(true);
    PG_MEM = {}; naikVer('PG'); naikVer('F');
    catatLog(w.u, 'menghapus operator ' + nu);
  } else if (d.op !== 'daftar') {
    throw new Error('Perintah tidak dikenal');
  }
  return simpanHasil({ ok: true, admins: daftarAdmin(), penerima: infoPenerima() }, 'a');
}
/** Catatan aktivitas dan profil admin disimpan juga di cache (selalu ditulis lewat tulisTeks). Berkas lain dibaca dari Drive lewat ID yang diingat. */
function kunciR(nb) { return (nb === NAMA_LOG || nb === NAMA_PENGATURAN || /^pengaturan-pantau-.+\.json$/.test(nb)) ? 'rb_' + verCache('F') + '_' + nb : null; }
function bacaBerkas(nb) {
  try { var t = bacaTeks('R', nb, kunciR(nb)); if (t != null) return JSON.parse(t); } catch (x) {}
  return {};
}
/** Profil satu admin. Untuk admin utama ikut berisi pengaturan bersama: banner (maks 3), batas tanggal, SK. */
var GAYA_OK = ['klasik', 'baru', 'ceria', 'ios', 'kaca'];
function bacaPengaturanAsli(u) {
  var o = bacaBerkas(berkasProfil(u));
  var c = { nama: o.nama ? String(o.nama) : 'Admin Posyandu', nip: String(o.nip || ''), jabatan: String(o.jabatan || ''),
            unit: String(o.unit || ''), foto: String(o.foto || ''),
            gaya: GAYA_OK.indexOf(String(o.gaya || '')) >= 0 ? String(o.gaya) : '' };   // gaya tampilan Pantau yang dipilih akun ini ('' = belum memilih, tetap Klasik)
  if (!u || u === PANTAU_USER) {
    var bn = Array.isArray(o.banners) ? o.banners : (o.banner ? [o.banner] : []);
    c.banners = [String(bn[0] || ''), String(bn[1] || ''), String(bn[2] || '')];
    c.batas = parseInt(o.batas, 10) || 25;
    c.batasKel = parseInt(o.batasKel, 10) || 0;
    c.bb = bersihBB(o.bb, c.batas, c.batasKel);
    c.sk = (o.sk && typeof o.sk === 'object') ? o.sk : {};
    c.pejabat = (o.pejabat && typeof o.pejabat === 'object') ? o.pejabat : {};
    c.pengumuman = String(o.pengumuman || '');
    c.pengumumanTgl = String(o.pengumumanTgl || '');
    c.wa = String(o.wa || '');
    c.fisik = o.fisik === false ? false : (o.fisik === true ? true : null);   // masa peralihan: null = belum pernah diatur di server
  }
  return c;
}
/** Batas waktu per bulan laporan: { 'YYYY-MM': { k: 'YYYY-MM-DD' (batas kader), f: 'YYYY-MM-DD' (batas berkas fisik) } }.
    Bulan yang tidak ada di daftar tidak punya batas. Bila belum pernah diatur, bulan laporan yang sedang berjalan diisi dari angka tanggal lama (satu kali). */
function tglIsoValid(t) {
  var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(t || '')); if (!m) return false;
  var d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
}
function bersihBB(bb, batas, batasKel) {
  var out = {}, p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  if (bb && typeof bb === 'object' && !Array.isArray(bb)) {
    Object.keys(bb).sort().slice(-60).forEach(function (k) {
      var e = bb[k]; if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(k) || !e || !tglIsoValid(e.k) || !tglIsoValid(e.f)) return;
      out[k] = { k: String(e.k), f: String(e.f) };
    });
    return out;
  }
  var tz = Session.getScriptTimeZone(), nw = new Date(), y = +Utilities.formatDate(nw, tz, 'yyyy'), m = +Utilities.formatDate(nw, tz, 'MM'), h = +Utilities.formatDate(nw, tz, 'dd');
  var bt = parseInt(batas, 10) || 25, bf = parseInt(batasKel, 10) || Math.min(31, bt + 7);
  var my = y, mm = m; if (h <= bt) { mm--; if (mm < 1) { mm = 12; my--; } }
  var ny = mm === 12 ? my + 1 : my, nm = mm === 12 ? 1 : mm + 1, akhir = new Date(ny, nm, 0).getDate();
  out[my + '-' + p2(mm)] = { k: ny + '-' + p2(nm) + '-' + p2(Math.min(bt, akhir)), f: ny + '-' + p2(nm) + '-' + p2(Math.min(bf, akhir)) };
  return out;
}
/** Pengaturan dibaca sekali per permintaan dan disimpan sementara antar permintaan (dibuang otomatis saat ada perubahan).
 *  ringan = true: tanpa foto profil dan banner (cukup untuk pembacaan biasa); yang menyimpan perubahan harus memakai bentuk lengkap. */
function bacaPengaturan(u, ringan) {
  var k = String(u || PANTAU_USER), mk = k + (ringan ? '|r' : '');
  if (PG_MEM[mk] !== undefined) return JSON.parse(PG_MEM[mk]);
  var cache = cacheSkr(), pre = 'pg_' + verCache('PG') + '_' + k, c = null;
  try {
    var v = cache.get(pre);
    if (v) {
      c = JSON.parse(v);
      if (k === PANTAU_USER && c.bb === undefined) c = null;   // tembolok lama (sebelum ada batas per bulan)
      else if (!ringan) {
        var f = cache.get(pre + '_f'), b = [0, 1, 2].map(function (i) { return cache.get(pre + '_b' + i); });
        if (f === null || (c.banners && b.some(function (x) { return x === null; }))) c = null;
        else { c.foto = f.slice(1); if (c.banners) c.banners = b.map(function (x) { return x.slice(1); }); }
      }
    }
  } catch (x) { c = null; }
  if (!c) {
    c = bacaPengaturanAsli(u);
    var ringkas = JSON.parse(JSON.stringify(c)); ringkas.foto = ''; if (ringkas.banners) ringkas.banners = ['', '', ''];
    try { cache.put(pre, JSON.stringify(ringkas), 21600); } catch (x) {}
    try { cache.put(pre + '_f', 'x' + String(c.foto || ''), 21600); } catch (x) {}
    if (c.banners) c.banners.forEach(function (bn, i) { try { cache.put(pre + '_b' + i, 'x' + String(bn || ''), 21600); } catch (x) {} });
    if (ringan) c = ringkas;
  }
  PG_MEM[mk] = JSON.stringify(c);
  return c;
}
function simpanPengaturan(c, u) {
  var nb = berkasProfil(u);
  tulisTeks('R', nb, JSON.stringify(c), kunciR(nb));
  PG_MEM = {}; naikVer('PG');
  if (!u || u === PANTAU_USER) { try { cacheSkr().removeAll(['cfg_batas', 'nm_' + PANTAU_USER]); } catch (x) {} }
}
function cekGambar(s, maks) {
  s = String(s || '');
  if (!s) return '';
  if (s.length > maks) throw new Error('Foto terlalu besar');
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(s)) throw new Error('Format foto tidak valid');
  return s;
}
/** Ubah nama, foto profil, foto banner, atau kata sandi (wajib login). */
function atur(d) {
  var w = masuk(d.u, d.p);
  if (!w) { Utilities.sleep(1200); throw new Error('Kata sandi salah'); }
  var c = bacaPengaturan(w.u);
  if (d.nama !== undefined) {
    var n = bersih(d.nama, 40);
    if (!n) throw new Error('Nama tidak boleh kosong');
    c.nama = n;
  }
  if (d.nip !== undefined) c.nip = bersih(d.nip, 30).replace(/[^0-9 ]/g, '');
  if (d.foto !== undefined) c.foto = cekGambar(d.foto, 45000);
  if (d.jabatan !== undefined) c.jabatan = bersih(d.jabatan, 60);
  if (d.unit !== undefined) c.unit = bersih(d.unit, 80);
  if (d.gaya !== undefined) {
    var gy = String(d.gaya);
    if (GAYA_OK.indexOf(gy) < 0) throw new Error('Gaya tampilan tidak dikenal');
    c.gaya = gy;
  }
  if (d.bannerIdx !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah banner');
    var bi = parseInt(d.bannerIdx, 10);
    if (!(bi >= 0 && bi < 3)) throw new Error('Nomor banner tidak valid');
    c.banners[bi] = cekGambar(d.banner, 60000);
  }
  if (d.batas !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah batas waktu');
    var bt = parseInt(d.batas, 10);
    if (!(bt >= 1 && bt <= 31)) throw new Error('Batas tanggal 1 sampai 31');
    c.batas = bt;
  }
  if (d.batasKel !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah batas waktu kelurahan');
    var bk = parseInt(d.batasKel, 10);
    if (!(bk >= 1 && bk <= 31)) throw new Error('Batas tanggal 1 sampai 31');
    c.batasKel = bk;
  }
  if (d.bb !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah batas waktu');
    var eb = d.bb || {}, kb = String(eb.key || '');
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(kb)) throw new Error('Bulan laporan tidak valid');
    c.bb = bersihBB(c.bb || {}, c.batas, c.batasKel);
    if (eb.hapus === true || eb.hapus === 'true') { delete c.bb[kb]; }
    else {
      if (!tglIsoValid(eb.k) || !tglIsoValid(eb.f)) throw new Error('Isi tanggal batas kader dan batas berkas fisik dengan benar');
      if (String(eb.f) < String(eb.k)) throw new Error('Batas berkas fisik tidak boleh lebih awal dari batas kader');
      if (!c.bb[kb] && Object.keys(c.bb).length >= 60) throw new Error('Daftar batas terlalu banyak, hapus yang lama dulu');
      c.bb[kb] = { k: String(eb.k), f: String(eb.f) };
    }
  }
  if (d.pengumuman !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah pengumuman');
    var pbaru = String(d.pengumuman).replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (pbaru !== c.pengumuman) c.pengumumanTgl = pbaru ? Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') : '';
    c.pengumuman = pbaru;
  }
  if (d.wa !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah nomor bantuan');
    var nw = String(d.wa).replace(/[^0-9]/g, '');
    if (nw.indexOf('0') === 0) nw = '62' + nw.slice(1);
    if (nw && !/^\d{9,15}$/.test(nw)) throw new Error('Nomor WhatsApp tidak valid');
    c.wa = nw;
  }
  if (d.fisik !== undefined) {
    if (w.peran !== 'utama') throw new Error('Hanya admin utama yang boleh mengubah masa peralihan');
    cekKonfirmasi(w, d.konfirmasi);
    c.fisik = d.fisik === true || d.fisik === 'true' || d.fisik === 1 || d.fisik === '1';
  }
  if (d.sandiBaru !== undefined) {
    var sb = String(d.sandiBaru);
    if (sb.length < 6 || sb.length > 60) throw new Error('Kata sandi baru minimal 6 karakter');
    if (w.peran === 'utama') PropertiesService.getScriptProperties().setProperty('PANTAU_SANDI_HASH', hashSandi(sb));
    else { var ad = bacaAdmin(); ad[w.u] = hashAdmin(w.u, sb); simpanAdmin(ad); }
  }
  simpanPengaturan(c, w.u);
  var cl = [];
  if (d.nama !== undefined || d.nip !== undefined || d.jabatan !== undefined || d.unit !== undefined) cl.push('mengubah data profil');
  if (d.foto !== undefined) cl.push('mengubah foto profil');
  if (d.bannerIdx !== undefined) cl.push('mengubah banner ' + (parseInt(d.bannerIdx, 10) + 1));
  if (d.batas !== undefined) cl.push('mengubah batas waktu menjadi tanggal ' + c.batas);
  if (d.batasKel !== undefined) cl.push('mengubah batas waktu kelurahan mengantar laporan menjadi tanggal ' + c.batasKel);
  if (d.bb !== undefined) cl.push(d.bb && (d.bb.hapus === true || d.bb.hapus === 'true') ? 'menghapus batas waktu laporan ' + d.bb.key : 'mengatur batas waktu laporan ' + (d.bb && d.bb.key) + ': kader ' + (d.bb && d.bb.k) + ', berkas fisik ' + (d.bb && d.bb.f));
  if (d.pengumuman !== undefined) cl.push(c.pengumuman ? 'mengubah pengumuman untuk kader' : 'menghapus pengumuman untuk kader');
  if (d.wa !== undefined) cl.push(c.wa ? 'mengubah nomor WhatsApp bantuan' : 'menghapus nomor WhatsApp bantuan');
  if (d.fisik !== undefined) cl.push(c.fisik ? 'menghidupkan masa peralihan' : 'mematikan masa peralihan');
  if (d.sandiBaru !== undefined) cl.push('mengganti kata sandi');
  if (d.gaya !== undefined) cl.push('memilih gaya tampilan ' + c.gaya);
  if (cl.length) catatLog(w.u, cl.join(', '));
  return simpanHasil({ ok: true }, 'a');
}

/** Untuk aplikasi pemantau (hanya setelah login): data laporan beserta angka hasil kegiatan dan nama kader. */
function daftarLaporan(kel) {
  // Hasil disimpan sementara (dipotong per 80 KB) dan otomatis tidak terpakai begitu ada laporan baru (penanda STAMP berubah); paling lama 5 menit.
  var cache = cacheSkr(), pre = 'dl_' + bacaStamp() + '_' + (kel || '*');
  try {
    var jml = parseInt(cache.get(pre + '_n'), 10);
    if (jml > 0) {
      var ks = []; for (var q = 0; q < jml; q++) ks.push(cache.get(pre + '_' + q));
      if (ks.every(function (x) { return x !== null; })) { var oc = JSON.parse(ks.join('')); oc.waktu = Date.now(); return oc; }
    }
  } catch (x) {}
  var hasil = daftarLaporanAsli(kel);
  if (hasil && hasil.ok) {
    try {
      var js = JSON.stringify(hasil), np = Math.ceil(js.length / 80000);
      if (np <= 30) { for (var z = 0; z < np; z++) cache.put(pre + '_' + z, js.slice(z * 80000, (z + 1) * 80000), 300); cache.put(pre + '_n', String(np), 300); }
    } catch (x) {}
  }
  return hasil;
}
function daftarLaporanAsli(kel) {
  try {
    var sh = lembar(), n = sh.getLastRow();
    if (n < 2) return { ok: true, data: [], waktu: Date.now() };
    var zona = Session.getScriptTimeZone();
    var tgl = function (v) { return v instanceof Date ? Utilities.formatDate(v, zona, 'dd/MM/yyyy HH:mm:ss') : String(v == null ? '' : v); };
    var rows = sh.getRange(2, 1, n - 1, HEADER.length).getValues();
    var data = [];
    rows.forEach(function (r) {
      if (!r[0]) return;
      if (kel && String(r[4]) !== kel) return;
      data.push({ n: String(r[0]), tk: tgl(r[1]), thn: String(r[2]), bln: String(r[3]), kel: String(r[4]), pos: String(r[5]),
                  jenis: String(r[6]), tgl: tgl(r[7]), kader: String(r[8] || ''), hasil: String(r[12] || ''),
                  ver: parseInt(r[9], 10) || 1, pdf: String(r[13] || '') === 'PDF tersimpan' });
    });
    return { ok: true, data: data, waktu: Date.now() };
  } catch (err) {
    return { ok: false, pesan: String(err.message || err) };
  }
}

/** Ambil berkas PDF satu laporan dari Drive (tanpa membuat berkas dibagikan ke umum), dikirim sebagai base64. */
function ambilPdf(nomor, w) {
  try {
    var sh = lembar(), n = sh.getLastRow();
    if (n < 2 || !nomor) return { ok: false, pesan: 'Laporan tidak ditemukan' };
    var rows = sh.getRange(2, 1, n - 1, HEADER.length).getValues(), r = null;
    for (var i = rows.length - 1; i >= 0; i--) { if (String(rows[i][0]) === nomor) { r = rows[i]; break; } }
    if (!r) return { ok: false, pesan: 'Laporan tidak ditemukan' };
    if (w.peran === 'admin' && String(r[4]) !== w.kel) return { ok: false, pesan: 'Laporan ini bukan di kelurahan Anda' };
    var m = /\/d\/([A-Za-z0-9_-]+)/.exec(String(r[11] || ''));
    if (!m) return { ok: false, pesan: 'PDF laporan ini belum tersimpan di Drive' };
    var f = DriveApp.getFileById(m[1]);
    if (f.getSize() > 20 * 1024 * 1024) return { ok: false, pesan: 'Berkas PDF terlalu besar untuk diunduh dari sini' };
    return { ok: true, nama: f.getName(), b64: Utilities.base64Encode(f.getBlob().getBytes()) };
  } catch (err) {
    return { ok: false, pesan: 'PDF tidak bisa diambil: ' + String(err.message || err) };
  }
}

function doPost(e) {
  if (e && e.parameter && e.parameter.tg) return tgTerima(e);   // kiriman dari Telegram (bot bukti penerusan)
  var tag = 's'; T_MULAI = Date.now();
  try {
    var d = JSON.parse((e.parameter && e.parameter.data) ? e.parameter.data : e.postData.contents);
    VIA_F = d.via === 'f';
    AS_USER = String(d.as || '').toLowerCase();
    MODE_TES = kodeTesValid(d.tes); TES_AKHIR = MODE_TES && !pemeliharaanSampai() && d.aksi !== 'pemeliharaan' && d.aksi !== 'bagian';
    TOKEN_BALAS = String(d.t || '');
    ID_AKTIF = String(d.id || '');
    if (!ID_RE.test(ID_AKTIF)) throw new Error('ID tidak valid');
    var cache = cacheSkr();

    if (d.aksi === 'bagian') {
      if (String(d.isi).length > 95000) throw new Error('Potongan terlalu besar');
      cache.put('lp_' + d.id + '_' + parseInt(d.i, 10), String(d.isi), 21600);
      return jawab({ ok: true, i: d.i });
    }

    if (TES_AKHIR) return simpanHasil({ ok: false, tesmati: true, pesan: PESAN_TES_AKHIR }, d.aksi === 'catat' ? 'c' : (d.aksi === 'selesai' ? 's' : 'a'));
    if (d.aksi !== 'pemeliharaan') {
      var pmTahan = tertahanPemeliharaan(d.u, d.p, false);
      if (pmTahan) return simpanHasil({ ok: false, pemeliharaan: pmTahan, pesan: PESAN_PM }, d.aksi === 'catat' ? 'c' : (d.aksi === 'selesai' ? 's' : 'a'));
    }
    var kunci = LockService.getScriptLock();
    try {
      kunci.waitLock(30000); T_KUNCI = Date.now();
      if (d.aksi !== 'catat' && d.aksi !== 'selesai') {
        // Permintaan yang sama dikirim ulang (mis. jalur cadangan): jawab dengan hasil yang sudah ada, jangan dikerjakan dua kali.
        var lamaH = cache.get('hasil_a_' + ID_AKTIF);
        if (lamaH) { try { var lo = JSON.parse(lamaH); if (lo && lo.ok) { tag = 'a'; return jawab(lo); } } catch (x) {} }
      }
      ANTRI = {}; ANTRI_URUT = [];
      if (d.aksi === 'catat') { tag = 'c'; return catat(d, cache); }
      if (d.aksi === 'selesai') { tag = 's'; return selesai(d, cache); }
      if (d.aksi === 'atur') { tag = 'a'; return atur(d); }
      if (d.aksi === 'kelola') { tag = 'a'; return kelola(d); }
      if (d.aksi === 'pos') { tag = 'a'; return simpanPos(d); }
      if (d.aksi === 'nomor') { tag = 'a'; return simpanNomor(d); }
      if (d.aksi === 'setor') { tag = 'a'; return catatSetor(d); }
      if (d.aksi === 'lembar') { tag = 'a'; return buatLembar(d); }
      if (d.aksi === 'bukalaporan') { tag = 'a'; return bukaLaporan(d); }
      if (d.aksi === 'pejabat') { tag = 'a'; return simpanPejabat(d); }
      if (d.aksi === 'terima') { tag = 'a'; return terimaKonfirmasi(d); }
      if (d.aksi === 'terimabatal') { tag = 'a'; return terimaBatal(d); }
      if (d.aksi === 'terimamanual') { tag = 'a'; return terimaManual(d); }
      if (d.aksi === 'sk') { tag = 'a'; return simpanSk(d, cache); }
      if (d.aksi === 'cadang') { tag = 'a'; return cadangSekarang(d); }
      if (d.aksi === 'pulih') { tag = 'a'; return pulihkanPos(d); }
      if (d.aksi === 'ruang') { tag = 'a'; return perbaruiRuang(d); }
      if (d.aksi === 'pemeliharaan') { tag = 'a'; return aturPemeliharaan(d); }
      if (d.aksi === 'kosongkantes') { tag = 'a'; return kosongkanTes(d); }
      if (d.aksi === 'honor') { tag = 'a'; return honorPost(d); }
      if (d.aksi === 'hp') { tag = 'a'; return hpPost(d); }
      throw new Error('Aksi tidak dikenal');
    } finally {
      try { kunci.releaseLock(); } catch (x) {}
    }
  } catch (err) {
    return simpanHasil({ ok: false, pesan: String(err.message || err) }, tag);
  }
}

function validasi(d) {
  var v = { kel: String(d.kelurahan || ''), jenis: String(d.jenis || ''), pos: bersih(d.posyandu, 120),
            bln: String(d.bulan || ''), thn: parseInt(d.tahun, 10) };
  if (KELURAHAN.indexOf(v.kel) < 0) throw new Error('Kelurahan tidak dikenal');
  if (JENIS.indexOf(v.jenis) < 0) throw new Error('Jenis laporan tidak dikenal');
  if (!v.pos) throw new Error('Nama posyandu kosong');
  if (BULAN.indexOf(v.bln) < 0) throw new Error('Bulan tidak valid');
  if (!(v.thn >= 2024 && v.thn <= 2100)) throw new Error('Tahun tidak valid');
  v.nBln = BULAN.indexOf(v.bln) + 1;
  v.kodeBln = (v.nBln < 10 ? '0' : '') + v.nBln;
  return v;
}

function nomorBaru(sh, v) {
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues() : [];
  var versi = 1;
  rows.forEach(function (r) { if (r[2] == v.thn && r[3] == v.bln && r[4] == v.kel && r[5] == v.pos && r[6] == v.jenis) versi++; });
  var urut = rows.filter(function (r) { return r[2] == v.thn && r[3] == v.bln; }).length + 1;
  return { nomor: 'LP-' + v.thn + '-' + v.kodeBln + '-' + ('000' + urut).slice(-3), versi: versi };
}

function catat(d, cache) {
  var ada = cache.get('info_' + d.id);
  if (ada) return simpanHasil(JSON.parse(ada), 'c');
  var v = validasi(d); cekKunciLaporan(v);
  var sh = lembar(), nb = nomorBaru(sh, v);
  sh.appendRow([nb.nomor, new Date(), v.thn, v.bln, v.kel, v.pos, v.jenis, bersih(d.tanggalKegiatan, 120),
                bersih(d.kader, 900), nb.versi, '', '', bersih(d.hasilText, 800), 'PDF menunggu', String(d.id || '')]);
  sentuhStamp(); sentuhStampLap();
  var info = { ok: true, nomor: nb.nomor, versi: nb.versi };
  cache.put('info_' + d.id, JSON.stringify(info), 21600);
  return simpanHasil(info, 'c');
}

function selesai(d, cache) {
  var prev = cache.get('hasil_s_' + d.id);
  if (prev && JSON.parse(prev).ok) return jawab(JSON.parse(prev));
  var v = validasi(d), n = parseInt(d.n, 10), bagian = [], kunciCache = [];
  if (!(n >= 1 && n <= 400)) throw new Error('Jumlah potongan tidak valid');
  for (var i = 0; i < n; i++) {
    var k = 'lp_' + d.id + '_' + i, s = cache.get(k);
    if (s == null) throw new Error('Potongan ' + (i + 1) + ' tidak ditemukan, coba kirim lagi');
    bagian.push(s); kunciCache.push(k);
  }
  var bytes = Utilities.base64Decode(bagian.join(''));
  if (!bytes.length || bytes.length > MAKS_BYTE) throw new Error('Ukuran PDF tidak sesuai');
  if (bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70) throw new Error('Berkas bukan PDF');

  var sh = lembar(), infoTeks = cache.get('info_' + d.id), info = infoTeks ? JSON.parse(infoTeks) : null;
  if (!info) cekKunciLaporan(v);
  var nb = info ? { nomor: info.nomor, versi: info.versi } : nomorBaru(sh, v);
  var folder = anak(anak(anak(anak(induk(), String(v.thn)), v.kodeBln + '-' + v.bln), v.kel), v.pos);
  var nama = nb.nomor + ' ' + v.jenis + ' ' + v.pos + ' ' + v.bln + ' ' + v.thn + (nb.versi > 1 ? ' v' + nb.versi : '') + '.pdf';
  var file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', nama));

  var baris = 0;
  if (info && sh.getLastRow() > 1) {
    var kol = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var r = kol.length - 1; r >= 0; r--) { if (kol[r][0] === nb.nomor) { baris = r + 2; break; } }
  }
  if (baris) {
    sh.getRange(baris, 11, 1, 2).setValues([[nama, file.getUrl()]]);
    sh.getRange(baris, 14).setValue('PDF tersimpan');
  } else {
    sh.appendRow([nb.nomor, new Date(), v.thn, v.bln, v.kel, v.pos, v.jenis, bersih(d.tanggalKegiatan, 120),
                  bersih(d.kader, 900), nb.versi, nama, file.getUrl(), bersih(d.hasilText, 800), 'PDF tersimpan', String(d.id || '')]);
  }
  cache.removeAll(kunciCache);
  sentuhStamp(); sentuhStampLap();
  return simpanHasil({ ok: true, nomor: nb.nomor, versi: nb.versi }, 's');
}

function simpanHasil(o, tag) {
  if (o && o.ok === false) batalAntri();
  else { try { kirimAntri(); } catch (e) { o = { ok: false, pesan: String(e.message || e) }; } }
  if (ID_RE.test(ID_AKTIF)) {
    try { cacheSkr().put('hasil_' + tag + '_' + ID_AKTIF, JSON.stringify(o), 21600); } catch (x) {}
  }
  return jawab(o);
}

/** Penanda perubahan data (waktu terakhir ada laporan atau data Posyandu yang berubah). */
function kunciStamp() { return MODE_TES ? 'STAMP_TES' : 'STAMP_DATA'; }
/** Penanda khusus isi lembar laporan (naik hanya saat laporan baru dikirim), supaya pembacaan seluruh lembar tidak diulang tiap ada penerimaan. */
function kunciStampLap() { return MODE_TES ? 'STAMP_LAP_TES' : 'STAMP_LAP'; }
function bacaStampLap() { return PropertiesService.getScriptProperties().getProperty(kunciStampLap()) || '0'; }
function sentuhStampLap() { try { var lama = parseInt(bacaStampLap(), 10) || 0; PropertiesService.getScriptProperties().setProperty(kunciStampLap(), String(Math.max(Date.now(), lama + 1))); } catch (x) {} }
function bacaStamp() { return PropertiesService.getScriptProperties().getProperty(kunciStamp()) || '0'; }
function sentuhStamp() { try { var lama = parseInt(bacaStamp(), 10) || 0; PropertiesService.getScriptProperties().setProperty(kunciStamp(), String(Math.max(Date.now(), lama + 1))); } catch (x) {} }

function jawab(o) {
  o.t = TOKEN_BALAS; if (T_MULAI) o.sv = Date.now() - T_MULAI;
  if (T_MULAI && T_KUNCI) { o.svx = { a: T_KUNCI - T_MULAI }; if (INFO_TULIS) { for (var kx in INFO_TULIS) o.svx[kx] = INFO_TULIS[kx]; } }
  if (VIA_F) return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  var teks = JSON.stringify(o).replace(/</g, '\\u003c');
  return HtmlService.createHtmlOutput('<script>window.top.postMessage(' + teks + ',"*");</script>');
}
function bersih(s, maks) { return String(s == null ? '' : s).replace(/[\\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maks || 120); }

var INDUK_MEM = null;
function induk() { return MODE_TES ? indukTes() : indukAsli(); }
function indukAsli() {
  if (INDUK_MEM) return INDUK_MEM;
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('FOLDER_ID');
  if (id) { try { INDUK_MEM = DriveApp.getFolderById(id); return INDUK_MEM; } catch (x) { INDUK_MEM = null; } }
  var it = DriveApp.getFoldersByName(NAMA_FOLDER);
  var f = it.hasNext() ? it.next() : DriveApp.createFolder(NAMA_FOLDER);
  try { props.setProperty('FOLDER_ID', f.getId()); } catch (x) {}
  INDUK_MEM = f;
  return f;
}
/** Baca berkas JSON kecil dengan cache sementara. Kunci cache memuat penanda perubahan data, jadi otomatis baru setiap ada perubahan. */
/** Simpan teks besar di simpanan sementara: di atas 90.000 huruf dipotong 60.000 huruf (maksimal 30 potong). Semua potong ditulis bersamaan. */
function cachePutBesar(cache, k, s, ttl) {
  if (s.length < 90000) { cache.put(k, s, ttl); return; }
  var np = Math.ceil(s.length / 60000);
  if (np > 30) return;
  var o = {};
  for (var z = 0; z < np; z++) o[k + '#' + z] = s.slice(z * 60000, (z + 1) * 60000);
  o[k + '#n'] = np + ':' + s.length;
  cache.putAll(o, ttl);
}
/** Kebalikan cachePutBesar. Bila ada potong yang hilang atau panjangnya tidak cocok: null (baca ulang dari Drive). */
function cacheGetBesar(cache, k) {
  var v = cache.get(k); if (v) return v;
  var h = cache.get(k + '#n'); if (!h) return null;
  var a = String(h).split(':'), np = parseInt(a[0], 10) || 0, len = parseInt(a[1], 10) || 0;
  if (!np || np > 30) return null;
  var ks = []; for (var z = 0; z < np; z++) ks.push(k + '#' + z);
  var g = cache.getAll(ks), t = '';
  for (z = 0; z < np; z++) { if (g[ks[z]] == null) return null; t += g[ks[z]]; }
  return t.length === len ? t : null;
}
function bacaBerkasCepat(nb) {
  var cache = cacheSkr(), k = 'bk_' + nb + '_' + bacaStamp();
  try { var v = cacheGetBesar(cache, k); if (v) return JSON.parse(v); } catch (x) {}
  var o = bacaBerkas(nb);
  if (ANTRI && ANTRI['R|' + nb]) return o;   // belum tertulis ke Drive: jangan disimpan sementara
  try { cachePutBesar(cache, k, JSON.stringify(o), 900); } catch (x) {}
  return o;
}
/** Batas tanggal pengumpulan laporan (disimpan sementara; dihapus saat pengaturan admin utama berubah). */
function bacaBatas() {
  var cache = cacheSkr();
  try { var v = cache.get('cfg_batas'); if (v) return parseInt(v, 10) || 25; } catch (x) {}
  var b = bacaPengaturan(PANTAU_USER, true).batas;
  try { cache.put('cfg_batas', String(b), 21600); } catch (x) {}
  return b;
}
function anak(p, nama) {
  var it = p.getFoldersByName(nama);
  return it.hasNext() ? it.next() : p.createFolder(nama);
}
function lembar() {
  var props = PropertiesService.getScriptProperties(), kp = MODE_TES ? 'SHEET_ID_TES' : 'SHEET_ID', id = props.getProperty(kp), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (x) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(MODE_TES ? NAMA_SHEET + ' (TES)' : NAMA_SHEET);
    props.setProperty(kp, ss.getId());
    var f = DriveApp.getFileById(ss.getId());
    induk().addFile(f); DriveApp.getRootFolder().removeFile(f);
  }
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() === 0 || sh.getRange(1, HEADER.length).getValue() !== HEADER[HEADER.length - 1]) {
    sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold').setBackground('#0a7a35').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Jalankan sekali dari editor agar Google meminta izin akses Drive dan Sheets. */
function aktifkan() { lembar(); induk(); }


// ===================== Data Posyandu (sumber utama nama Posyandu) =====================
var NAMA_POS = 'data-posyandu.json';
function bacaPos() {
  var o = bacaBerkasCepat(NAMA_POS);
  return Array.isArray(o.list) ? o.list : [];
}
function kunciPos(kel, jenis, nama) {
  return [kel, jenis, String(nama || '').toLowerCase().replace(/posyandu/g, '').replace(/[^a-z0-9]/g, '').replace(/bougenv[a-z]*/, 'bougenvil')].join('|');
}
/** Nama lama sebuah Posyandu (bila pernah ganti nama): laporan lama tetap dikenali lewat nama ini. */
function cariLap(lap, x) {
  var r = lap[kunciPos(x.kel, x.jenis, x.nama)];
  if (r) return r;
  var al = Array.isArray(x.alias) ? x.alias : [];
  for (var i = 0; i < al.length; i++) { r = lap[kunciPos(x.kel, x.jenis, al[i])]; if (r) return r; }
  return null;
}
/** Rapikan dan periksa seluruh daftar sebelum disimpan. */
function bersihPos(arr) {
  if (!Array.isArray(arr)) throw new Error('Data tidak valid');
  if (arr.length > 100) throw new Error('Maksimal 100 Posyandu');
  var pakai = {}, kunci = {}, out = [];
  arr.forEach(function (x, i) {
    var nama = bersih(x.nama, 60), kel = String(x.kel || ''), jenis = String(x.jenis || '');
    if (!nama) throw new Error('Baris ' + (i + 1) + ': nama Posyandu kosong');
    if (KELURAHAN.indexOf(kel) < 0) throw new Error(nama + ': kelurahan tidak dikenal');
    if (JENIS.indexOf(jenis) < 0) throw new Error(nama + ': jenis tidak dikenal');
    var k = kunciPos(kel, jenis, nama);
    if (kunci[k]) throw new Error('Posyandu ganda: ' + nama + ' (' + kel + ', ' + jenis + ')');
    kunci[k] = 1;
    var id = String(x.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
    if (!id || pakai[id]) id = 'p' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    pakai[id] = 1;
    var kader = (Array.isArray(x.kader) ? x.kader : []).slice(0, 15).map(function (q) {
      return { nama: bersih(q.nama, 60), jabatan: bersih(q.jabatan, 20), aktif: q.aktif !== false };
    }).filter(function (q) { return q.nama; });
    out.push({ id: id, nama: nama, kel: kel, jenis: jenis, alamat: bersih(x.alamat, 120), puskesmas: bersih(x.puskesmas, 40),
               ketua: bersih(x.ketua, 60), hp: String(x.hp || '').replace(/[^0-9+ \-]/g, '').slice(0, 20),
               jadwal: bersih(x.jadwal, 80), aktif: x.aktif !== false, kader: kader,
               hpJenis: x.hpJenis === 'perwakilan' ? 'perwakilan' : 'ketua', hpNama: bersih(x.hpNama, 60),
               alias: (Array.isArray(x.alias) ? x.alias : []).map(function (a) { return bersih(a, 60); }).filter(function (a) { return a && kunciPos(kel, jenis, a) !== k; }).slice(0, 5) });
  });
  return out;
}
/** Hanya admin utama: simpan seluruh daftar Posyandu. */
function simpanPos(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh mengubah data Posyandu'); }
  if (d.konfirmasi !== undefined) cekKonfirmasi(w, d.konfirmasi);
  var lama = bacaPos(), list = bersihPos(d.list), teks = JSON.stringify({ list: list, tgl: Date.now() }), f = induk(), it = f.getFilesByName(NAMA_POS);
  if (it.hasNext()) it.next().setContent(teks); else f.createFile(NAMA_POS, teks, MimeType.PLAIN_TEXT);
  sentuhStamp();
  try { catatLog(w.u, ringkasPos(lama, list)); } catch (x) {}
  return simpanHasil({ ok: true, list: list }, 'a');
}
/** Admin utama atau operator: ubah nomor HP ketua atau perwakilan satu Posyandu. Operator hanya untuk kelurahannya. */
function simpanNomor(d) {
  var w = masuk(d.u, d.p);
  if (!w) { Utilities.sleep(1200); throw new Error('Silakan masuk lagi'); }
  var lama = bacaPos(), id = String(d.pid || ''), ix = -1;
  lama.forEach(function (x, i) { if (x.id === id) ix = i; });
  if (ix < 0) throw new Error('Posyandu tidak ditemukan. Minta admin kecamatan menyimpan daftar Posyandu terlebih dahulu');
  var p = lama[ix];
  if (w.peran !== 'utama' && p.kel !== w.kel) throw new Error('Posyandu ini bukan di kelurahan Anda');
  var hp = String(d.hp || '').replace(/[^0-9+ \-]/g, '').slice(0, 20);
  if (hp && hp.replace(/[^0-9]/g, '').length < 9) throw new Error('Nomor HP terlalu pendek');
  p.hp = hp;
  p.hpJenis = d.hpJenis === 'perwakilan' ? 'perwakilan' : 'ketua';
  p.hpNama = p.hpJenis === 'perwakilan' ? bersih(d.hpNama, 60) : '';
  var teks = JSON.stringify({ list: lama, tgl: Date.now() }), f = induk(), it = f.getFilesByName(NAMA_POS);
  if (it.hasNext()) it.next().setContent(teks); else f.createFile(NAMA_POS, teks, MimeType.PLAIN_TEXT);
  sentuhStamp();
  catatLog(w.u, (hp ? 'mengisi' : 'menghapus') + ' nomor HP ' + p.jenis + ' ' + p.nama + ' (' + p.kel + ')');
  return simpanHasil({ ok: true, list: lama.filter(function (x) { return w.peran === 'utama' || x.kel === w.kel; }) }, 'a');
}
/** Hanya admin utama: simpan berkas PDF SK (Balita atau Lansia) yang dikirim berpotong-potong. */
function simpanSk(d, cache) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh mengunggah SK'); }
  var jenis = String(d.jenis || '');
  if (jenis !== 'Balita' && jenis !== 'Lansia' && jenis !== 'Poskesdes') throw new Error('Jenis SK tidak dikenal');
  var n = parseInt(d.n, 10), bagian = [], kunciCache = [];
  if (!(n >= 1 && n <= 130)) throw new Error('Jumlah potongan tidak valid');
  for (var i = 0; i < n; i++) {
    var k = 'lp_' + d.id + '_' + i, s = cache.get(k);
    if (s == null) throw new Error('Potongan ' + (i + 1) + ' tidak ditemukan, coba unggah lagi');
    bagian.push(s); kunciCache.push(k);
  }
  var bytes = Utilities.base64Decode(bagian.join(''));
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw new Error('Ukuran SK maksimal 10 MB');
  if (bytes[0] !== 37 || bytes[1] !== 80 || bytes[2] !== 68 || bytes[3] !== 70) throw new Error('Berkas bukan PDF');
  var folder = anak(induk(), 'SK'), nama = (jenis === 'Poskesdes' ? 'SK Kader Poskesdes' : 'SK Posyandu ' + jenis) + '.pdf', lama = folder.getFilesByName(nama);
  while (lama.hasNext()) lama.next().setTrashed(true);
  var file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', nama));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var c = bacaPengaturan(PANTAU_USER);
  c.sk[jenis] = { id: file.getId(), tgl: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm'), ukuran: bytes.length };
  simpanPengaturan(c, PANTAU_USER);
  cache.removeAll(kunciCache);
  catatLog(w.u, 'mengunggah SK Posyandu ' + jenis + ' (' + (Math.round(bytes.length / 104857.6) / 10) + ' MB)');
  return simpanHasil({ ok: true, sk: c.sk }, 'a');
}


// ===================== Penyerahan laporan ke kecamatan =====================
var NAMA_SETOR = 'setoran-laporan.json';
/** Bentuk data: d = { "2026-10": { "idPosyandu": "2026-11-03" } }, t = { "2026-10": { "idPosyandu": { nomor, kode, oleh, jam, ts } } } (t hanya untuk yang dikonfirmasi lewat aplikasi Terima). */
function bacaSetorLengkap() {
  var o = bacaBerkasCepat(NAMA_SETOR);
  return { d: (o && o.d && typeof o.d === 'object') ? o.d : {}, t: (o && o.t && typeof o.t === 'object') ? o.t : {} };
}
function bacaSetor() { return bacaSetorLengkap().d; }
function tulisSetor(dd, tt) {
  var ks = Object.keys(dd).sort();
  while (ks.length > 24) { var k0 = ks.shift(); delete dd[k0]; delete tt[k0]; }
  tulisTeks('R', NAMA_SETOR, JSON.stringify({ d: dd, t: tt }), null);
  sentuhStamp();
}
/** Hanya admin utama: catat (atau batalkan) penyerahan laporan satu atau beberapa Posyandu untuk satu bulan. */
function catatSetor(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin kecamatan yang boleh mencatat penyerahan laporan'); }
  var per = String(d.per || '');
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(per)) throw new Error('Bulan tidak valid');
  var ids = Array.isArray(d.ids) ? d.ids : [];
  if (!ids.length || ids.length > 100) throw new Error('Pilih Posyandu terlebih dahulu');
  var tgl = String(d.tgl || '');
  if (tgl && !/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(tgl)) throw new Error('Tanggal tidak valid');
  var sl = bacaSetorLengkap(), semua = sl.d, tt = sl.t, m = semua[per] || {}, n = 0;
  ids.forEach(function (id) {
    id = String(id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
    if (!id) return;
    if (tgl) m[id] = tgl; else delete m[id];
    if (tt[per]) delete tt[per][id];
    n++;
  });
  semua[per] = m;
  tulisSetor(semua, tt);
  catatLog(w.u, (tgl ? 'mencatat ' + n + ' Posyandu sudah menyerahkan laporan ' : 'membatalkan penyerahan laporan ' + n + ' Posyandu ') + per);
  return simpanHasil({ ok: true, per: per, data: m }, 'a');
}


// ===================== Alur kelurahan: lembar pengantar dan kunci laporan =====================
// Kelurahan membuat lembar pengantar (satu per kelurahan per bulan). Laporan yang ikut diantar dikunci agar kader tidak bisa
// mengirim ulang sampai kelurahan membuka kembali. Kode lembar (huruf besar) dipindai di aplikasi Terima: semua laporan
// pada lembar tercatat diterima sekaligus.
var NAMA_LEMBAR = 'lembar-pengantar.json';
var NAMA_KUNCI = 'kunci-laporan.json';
function bacaKunciLap() { var o = bacaBerkasCepat(NAMA_KUNCI); return (o && o.K && typeof o.K === 'object') ? o.K : {}; }
function tulisKunciLap(K) {
  tulisTeks('R', NAMA_KUNCI, JSON.stringify({ K: K }), null);
  sentuhStamp();
}
function bacaLembarSemua() { var o = bacaBerkasCepat(NAMA_LEMBAR); return (o && o.L && typeof o.L === 'object') ? o.L : {}; }
function tulisLembarSemua(L) {
  var ks = Object.keys(L).sort(function (a, b) { return (L[a].ts || 0) - (L[b].ts || 0); });
  while (ks.length > 120) delete L[ks.shift()];
  tulisTeks('R', NAMA_LEMBAR, JSON.stringify({ L: L }), null);
  sentuhStamp();
}
function kodeLembarBaru() {
  var h = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = 'L';
  for (var i = 0; i < 10; i++) s += h.charAt(Math.floor(Math.random() * h.length));
  return s;
}
function adaKodeLembar(k) { return /^L[A-Z0-9]{10}$/.test(String(k || '')); }
function kunciLap(per, kel, jenis, nama) { return per + '|' + kunciPos(kel, jenis, nama); }
/** Laporan terbaru tiap Posyandu untuk satu bulan: { kunciPos: {nomor, kode, versi, pdf} }. */
function laporanPeriode(per) {
  var out = {}, sh = lembar(), n = sh.getLastRow();
  if (n > 1) sh.getRange(2, 1, n - 1, HEADER.length).getValues().forEach(function (x) {
    if (kodePeriode(x[2], x[3]) !== per) return;
    var k = kunciPos(String(x[4]), String(x[6]), String(x[5])), v = parseInt(x[9], 10) || 1;
    if (!out[k] || v >= out[k].versi) out[k] = { nomor: String(x[0]), kode: String(x[14] || ''), versi: v, pdf: String(x[13] || '') === 'PDF tersimpan' };
  });
  return out;
}
/** Dipanggil saat kader mengirim laporan: tolak bila laporan bulan itu sudah dicetak oleh kelurahan. */
function cekKunciLaporan(v) {
  var per = kodePeriode(v.thn, v.bln);
  if (per && bacaKunciLap()[kunciLap(per, v.kel, v.jenis, v.pos)]) {
    throw new Error('Laporan bulan ini sudah dicetak oleh pihak kelurahan, sehingga tidak bisa dikirim ulang. Hubungi pihak kelurahan untuk membuka kembali.');
  }
}
function masukKelurahan(d) {
  var w = masuk(d.u, d.p);
  if (!w || (w.peran !== 'admin' && w.peran !== 'utama')) { Utilities.sleep(1200); throw new Error('Silakan masuk lagi'); }
  var kel = w.peran === 'admin' ? w.kel : String(d.kel || '');
  if (KELURAHAN.indexOf(kel) < 0) throw new Error('Kelurahan tidak dikenal');
  return { w: w, kel: kel };
}
function periodeValid(per) { per = String(per || ''); if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(per)) throw new Error('Bulan tidak valid'); return per; }
function denganKunci(fn) {
  var kunci = LockService.getScriptLock();
  try { kunci.waitLock(20000); } catch (x) { throw new Error('Server sedang sibuk, coba lagi'); }
  try { return fn(); } finally { try { kunci.releaseLock(); } catch (x) {} }
}
/** POST (kelurahan atau admin kecamatan): buat lembar pengantar satu bulan. Status tiap Posyandu ditetapkan saat ini. */
function buatLembar(d) {
  var m = masukKelurahan(d), w = m.w, kel = m.kel, per = periodeValid(d.per);
  var tahan = {}; (Array.isArray(d.tahan) ? d.tahan : []).forEach(function (x) { tahan[String(x || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12)] = true; });
  return denganKunci(function () {
    var sl = bacaSetorLengkap(), L = bacaLembarSemua(), K = bacaKunciLap(), lap = laporanPeriode(per);
    var pos = bacaPos().filter(function (x) { return x.aktif !== false && x.kel === kel; })
      .sort(function (a, b) { return a.jenis.localeCompare(b.jenis) || a.nama.localeCompare(b.nama); });
    var items = pos.map(function (x) {
      var r = cariLap(lap, x), st;
      if ((sl.d[per] || {})[x.id]) st = 'diterima';
      else if (!r) st = 'belum';
      else if (!r.pdf) st = 'pdfbelum';
      else if (tahan[x.id]) st = 'tahan';
      else st = 'ikut';
      return { pid: x.id, nama: x.nama, jenis: x.jenis, st: st, nomor: r ? r.nomor : '', kode: r ? r.kode : '', versi: r ? r.versi : 0 };
    });
    var ikut = items.filter(function (x) { return x.st === 'ikut'; });
    if (!ikut.length) throw new Error('Belum ada laporan yang bisa diantar. Laporan harus sudah dikirim kader dan PDF-nya tersimpan.');
    var zona = Session.getScriptTimeZone(), now = new Date(), kode = kodeLembarBaru();
    // lembar lama untuk kelurahan dan bulan yang sama dinyatakan diganti; kuncinya dilepas lalu dipasang ulang sesuai lembar baru
    Object.keys(L).forEach(function (k) {
      var o = L[k]; if (o.kel !== kel || o.per !== per || o.ganti) return;
      o.ganti = kode;
      Object.keys(K).forEach(function (kk) { if (K[kk] === k) delete K[kk]; });
    });
    items.forEach(function (x) {
      if (x.st === 'ikut' || (x.st === 'diterima' && x.nomor)) { var q = pos.filter(function (y) { return y.id === x.pid; })[0]; K[kunciLap(per, q.kel, q.jenis, q.nama)] = kode; }
    });
    var oleh = namaOperator(w);
    L[kode] = { kode: kode, kel: kel, per: per, bln: BULAN[parseInt(per.slice(5), 10) - 1], thn: per.slice(0, 4),
                tgl: Utilities.formatDate(now, zona, 'yyyy-MM-dd'), jam: Utilities.formatDate(now, zona, 'HH:mm'), oleh: oleh, ts: now.getTime(),
                pj: (bacaPengaturan(PANTAU_USER).pejabat || {})[kel] || null,
                items: items, ganti: '', diterima: null };
    tulisLembarSemua(L); tulisKunciLap(K);
    catatLog(w.u, 'membuat lembar pengantar ' + kel + ' ' + per + ' (' + ikut.length + ' laporan) [' + kode + ']');
    return simpanHasil({ ok: true, lembar: L[kode] }, 'a');
  });
}
/** POST (kelurahan atau admin kecamatan): ubah data pejabat yang tampil di kolom tanda tangan lembar pengantar. Lembar lama tidak berubah. */
function simpanPejabat(d) {
  var m = masukKelurahan(d), w = m.w, kel = m.kel;
  return denganKunci(function () {
    var c = bacaPengaturan(PANTAU_USER);
    if (!c.pejabat || typeof c.pejabat !== 'object') c.pejabat = {};
    if (d.hapus === true || d.hapus === 'true' || d.hapus === 1 || d.hapus === '1') { delete c.pejabat[kel]; }
    else {
      var jab = bersih(d.jabatan, 60), nama = bersih(d.nama, 60), nip = String(d.nip || '').replace(/[^0-9 ]/g, '').trim().slice(0, 30);
      if (!jab || !nama) throw new Error('Isi jabatan dan nama');
      c.pejabat[kel] = { jabatan: jab, nama: nama, nip: nip };
    }
    simpanPengaturan(c, PANTAU_USER);
    catatLog(w.u, (d.hapus ? 'mengembalikan data pejabat lembar pengantar ke bawaan: ' : 'mengubah data pejabat lembar pengantar: ') + kel);
    return simpanHasil({ ok: true, pejabat: c.pejabat }, 'a');
  });
}
/** POST: buka kembali satu laporan yang sudah dikunci, agar kader bisa mengirim ulang. */
function bukaLaporan(d) {
  var m = masukKelurahan(d), w = m.w, kel = m.kel, per = periodeValid(d.per);
  var pid = String(d.pid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12), alasan = bersih(d.alasan, 120);
  if (alasan.length < 3) throw new Error('Tulis alasan membuka kembali laporan');
  return denganKunci(function () {
    var x = bacaPos().filter(function (q) { return q.id === pid && q.kel === kel; })[0];
    if (!x) throw new Error('Posyandu tidak ditemukan di kelurahan ini');
    var sl = bacaSetorLengkap();
    if ((sl.d[per] || {})[pid]) throw new Error('Laporan ini sudah diterima kecamatan. Batalkan dulu penerimaannya lewat Koreksi di aplikasi Terima.');
    var K = bacaKunciLap(), kk = kunciLap(per, x.kel, x.jenis, x.nama);
    if (!K[kk]) return simpanHasil({ ok: true, per: per, pid: pid }, 'a');
    delete K[kk]; tulisKunciLap(K);
    catatLog(w.u, 'membuka kembali laporan ' + x.jenis + ' ' + x.nama + ' (' + x.kel + ') ' + per + '. Alasan: ' + alasan);
    return simpanHasil({ ok: true, per: per, pid: pid }, 'a');
  });
}
/** Keterangan lembar beserta keadaan terbarunya (sudah diterima, dibuka kembali, diganti). */
function lembarLengkap(o, sl, K) {
  var pos = bacaPos(), byId = {}; pos.forEach(function (x) { byId[x.id] = x; });
  var hasil = JSON.parse(JSON.stringify(o));
  hasil.items.forEach(function (it) {
    var q = byId[it.pid]; it.terima = statusTerima(o.per, it.pid, sl);
    it.dibuka = !!(it.st === 'ikut' && q && K[kunciLap(o.per, q.kel, q.jenis, q.nama)] !== o.kode && !it.terima);
  });
  return hasil;
}
/** GET (kelurahan atau admin kecamatan): lembar satu kelurahan untuk satu bulan beserta laporan yang terkunci. */
function lembarKelurahan(p) {
  var m;
  try { m = masukKelurahan(p); } catch (err) { return { ok: false, login: false, pesan: String(err.message || err) }; }
  var per; try { per = periodeValid(p.per); } catch (err) { return { ok: false, pesan: String(err.message || err) }; }
  var L = bacaLembarSemua(), K = bacaKunciLap(), sl = bacaSetorLengkap(), daftar = [], kunciPid = {};
  Object.keys(L).forEach(function (k) { if (L[k].kel === m.kel && L[k].per === per) daftar.push(lembarLengkap(L[k], sl, K)); });
  daftar.sort(function (a, b) { return b.ts - a.ts; });
  bacaPos().forEach(function (x) { if (x.kel === m.kel) { var v = K[kunciLap(per, x.kel, x.jenis, x.nama)]; if (v) kunciPid[x.id] = v; } });
  return { ok: true, per: per, kel: m.kel, lembar: daftar.slice(0, 5), kunci: kunciPid };
}
/** GET (aplikasi Terima): cari lembar pengantar dari kodenya. */
function terimaLembarCari(p) {
  var w = masukTerima(p.u, p.p, p.kk);
  if (!w) return gagalLogin();
  if (!adaKodeLembar(p.k)) return { ok: true, ada: false };
  var o = bacaLembarSemua()[String(p.k)];
  if (!o) return { ok: true, ada: false };
  return { ok: true, ada: true, lembar: lembarLengkap(o, bacaSetorLengkap(), bacaKunciLap()), oleh: namaOperator(w) };
}
/** GET (aplikasi Terima): konfirmasi penerimaan semua laporan pada lembar (dikurangi yang tidak dicentang petugas). */
function terimaLembarGet(p) {
  var w = masukTerima(p.u, p.p, p.kk);
  if (!w) return gagalLogin();
  if (!adaKodeLembar(p.k)) return { ok: false, pesan: 'Kode lembar tidak dikenal' };
  var ids = {}; String(p.ids || '').split(',').forEach(function (x) { x = x.replace(/[^A-Za-z0-9]/g, '').slice(0, 12); if (x) ids[x] = true; });
  try {
    return denganKunci(function () {
      var L = bacaLembarSemua(), o = L[String(p.k)];
      if (!o) throw new Error('Lembar tidak ditemukan');
      if (o.ganti) throw new Error('Lembar ini sudah diganti dengan lembar yang lebih baru. Minta pihak kelurahan menyerahkan lembar yang terbaru.');
      var sl = bacaSetorLengkap(), K = bacaKunciLap(), zona = Session.getScriptTimeZone(), now = new Date(), oleh = namaOperator(w);
      var lap = laporanPeriode(o.per), pos = bacaPos(), byId = {}; pos.forEach(function (x) { byId[x.id] = x; });
      var baru = 0, lewati = [];
      sl.d[o.per] = sl.d[o.per] || {}; sl.t[o.per] = sl.t[o.per] || {};
      o.items.forEach(function (it) {
        if (it.st !== 'ikut' || !ids[it.pid] || sl.d[o.per][it.pid]) return;
        var q = byId[it.pid], r = q ? cariLap(lap, q) : null;
        if (!q || !r || r.nomor !== it.nomor) { lewati.push(it.nama + ': laporan berubah setelah lembar dibuat'); return; }
        if (K[kunciLap(o.per, q.kel, q.jenis, q.nama)] !== o.kode) { lewati.push(it.nama + ': laporan sudah dibuka kembali'); return; }
        sl.d[o.per][it.pid] = Utilities.formatDate(now, zona, 'yyyy-MM-dd');
        sl.t[o.per][it.pid] = { nomor: it.nomor, kode: it.kode, oleh: oleh, by: w.u, jam: Utilities.formatDate(now, zona, 'HH:mm'), ts: now.getTime(), lembar: o.kode };
        baru++;
      });
      if (baru) tulisSetor(sl.d, sl.t);
      if (baru && !o.diterima) { o.diterima = { tgl: Utilities.formatDate(now, zona, 'yyyy-MM-dd'), jam: Utilities.formatDate(now, zona, 'HH:mm'), oleh: oleh, ts: now.getTime() }; tulisLembarSemua(L); }
      if (baru) catatLog(w.u, 'menerima lembar pengantar ' + o.kel + ' ' + o.per + ': ' + baru + ' laporan [' + o.kode + ']');
      return { ok: true, baru: baru, lewati: lewati, lembar: lembarLengkap(o, sl, K) };
    });
  } catch (err) {
    return { ok: false, pesan: String(err.message || err) };
  }
}

// ===================== Aplikasi Terima Posyandu (scan QR laporan fisik) =====================
/** Masuk untuk aplikasi Terima: admin kecamatan atau akun penerima. Operator kelurahan ditolak. */
/* ---------- kunci perangkat petugas penerima (menggantikan kata sandi yang tersimpan di HP) ---------- */
var TRM_PROP = 'PANTAU_TRM_KUNCI', TRM_MAKS = 3, TRM_K_SALAH = false;
function trmDaftar() { try { var l = JSON.parse(PropertiesService.getScriptProperties().getProperty(TRM_PROP) || '[]'); return Array.isArray(l) ? l : []; } catch (x) { return []; } }
function trmSimpan(l) { PropertiesService.getScriptProperties().setProperty(TRM_PROP, JSON.stringify(l)); }
function trmHash(k) { return hashSandi('trm|' + k); }
/** Cabut semua kunci perangkat seorang petugas (tautan akses baru atau petugas dihapus). */
function trmCabut(u) { var l = trmDaftar(), b = l.filter(function (x) { return x.u !== u; }); if (b.length !== l.length) trmSimpan(b); }
function trmJumlah(u) { return trmDaftar().filter(function (x) { return x.u === u; }).length; }
/** Setelah tautan dipakai di sebuah HP, kata sandi di tautan dibuat tidak berlaku (tautan sekali pakai). */
function trmBakarSandi(u) {
  var l = daftarPenerima();
  for (var i = 0; i < l.length; i++) {
    if (l[i].u === u && l[i].bk) { l[i].h = hashAdmin(u, hpAcak(24, HP_ABJAD)); delete l[i].bk; simpanPenerima(l); return; }
  }
}
/** Masuk dengan kunci perangkat. Hasil {u, peran, nama} atau null. */
function terimaMasukKunci(k) {
  k = String(k || '');
  if (!/^[0-9a-f]{64}$/.test(k)) { Utilities.sleep(800); return null; }
  var h = trmHash(k), l = trmDaftar();
  for (var i = 0; i < l.length; i++) {
    if (l[i].h === h) {
      var pn = cariPenerima(l[i].u);
      if (!pn) { Utilities.sleep(800); return null; }
      if (pn.bk) { try { trmBakarSandi(pn.u); } catch (x) {} }
      catatPakai(pn.u);
      return { u: pn.u, peran: 'terima', nama: pn.nama || 'Operator Kecamatan' };
    }
  }
  Utilities.sleep(800); return null;
}
/** GET aksi ttukar: tukar nama pengguna dan sandi petugas dengan kunci perangkat (dikirim sekali; server menyimpan sidiknya saja). bakar=1: tautan jadi sekali pakai. */
function terimaTukarKunci(p) {
  var w = masukTerima(p.u, p.p);
  if (!w) return gagalLogin();
  if (w.peran !== 'terima') return { ok: true, k: '' };   // admin utama tetap memakai sandi
  var kunci = LockService.getScriptLock();
  try { kunci.waitLock(15000); } catch (x) { return { ok: false, pesan: 'Server sedang sibuk, coba lagi' }; }
  try {
    var semua = trmDaftar(), saya = semua.filter(function (x) { return x.u === w.u; });
    while (saya.length >= TRM_MAKS) { var tua = saya.shift(); semua = semua.filter(function (x) { return x.id !== tua.id; }); }
    var k = hpAcak(64, '0123456789abcdef'), id = hpAcak(6, HP_ABJAD);
    semua.push({ u: w.u, id: id, h: trmHash(k), buat: Date.now() });
    trmSimpan(semua);
    if (String(p.bakar) === '1') {
      var l = daftarPenerima();
      for (var i = 0; i < l.length; i++) if (l[i].u === w.u) { l[i].bk = 1; simpanPenerima(l); break; }
    }
    catatLog(w.u, 'HP baru tersambung ke aplikasi Terima' + (String(p.bakar) === '1' ? ' (tautan akses sekali pakai)' : ''));
    return { ok: true, k: k, id: id, nama: w.nama || '' };
  } finally { try { kunci.releaseLock(); } catch (x) {} }
}
function masukTerima(u, p, kk) {
  IZIN_TERIMA = true;
  TRM_K_SALAH = false;
  if (kk) {
    var wk = terimaMasukKunci(kk);
    if (!wk) { TRM_K_SALAH = true; KUNCI_INFO = null; GAGAL_PESAN = ''; }
    return wk;
  }
  var w = masuk(u, p);
  if (w && w.peran !== 'utama' && w.peran !== 'terima') return null;
  if (w && w.peran === 'terima') catatPakai(w.u);
  return w;
}
function namaOperator(w) {
  if (w.peran === 'terima') return w.nama || w.u;
  var cache = cacheSkr(), k = 'nm_' + w.u, utama = (w.u === PANTAU_USER);
  if (utama) { try { var v = cache.get(k); if (v) return v; } catch (x) {} }
  var n = bacaPengaturan(w.u, true).nama || w.u;
  if (utama) { try { cache.put(k, n, 21600); } catch (x) {} }
  return n;
}
function kodePeriode(thn, bln) { var m = BULAN.indexOf(String(bln)) + 1; return m ? thn + '-' + (m < 10 ? '0' : '') + m : ''; }
/** Indeks lembar laporan: c = { kode: nomor baris }, m = { 'tahun|bulan|kelurahan|pos|jenis': versi tertinggi }. Hanya membaca kolom yang perlu, disimpan 15 menit per penanda lembar. */
function indeksLaporan() {
  var cache = cacheSkr(), ck = 'ix_' + bacaStampLap();
  try { var v = cacheGetBesar(cache, ck); if (v) return JSON.parse(v); } catch (x) {}
  var ix = { c: {}, m: {}, ada: true }, sh = lembar(), n = sh.getLastRow();
  if (n >= 2) {
    var a = sh.getRange(2, 3, n - 1, 5).getValues(), b = sh.getRange(2, 10, n - 1, 1).getValues(), c = sh.getRange(2, 15, n - 1, 1).getValues();
    for (var i = 0; i < a.length; i++) {
      var kd = String(c[i][0] || ''); if (kd) ix.c[kd] = i + 2;
      var km = a[i].join('|'), vv = parseInt(b[i][0], 10) || 1;
      if (!ix.m[km] || vv > ix.m[km]) ix.m[km] = vv;
    }
  }
  try { cachePutBesar(cache, ck, JSON.stringify(ix), 900); } catch (x) {}
  return ix;
}
/** Cari laporan berdasarkan kode QR. Hasil: null atau keterangan lengkap beserta status penerimaannya. */
function infoLaporanKode(kode) {
  kode = String(kode || '');
  if (!ID_RE.test(kode)) return null;
  var cache = cacheSkr(), ck = 'ik_' + kode + '_' + bacaStamp();
  try { var cv = cache.get(ck); if (cv) return JSON.parse(cv); } catch (x) {}
  /* isi baris laporan dicari sekali per penanda lembar laporan (tidak berubah saat ada penerimaan) */
  var kb = 'ib_' + kode + '_' + bacaStampLap(), r = null, maks = 0;
  try { var bv = cache.get(kb); if (bv) { var bo = JSON.parse(bv); r = bo.r; maks = bo.maks; } } catch (x) {}
  if (!r) {
    /* indeks kode (kode -> nomor baris, dan versi tertinggi tiap Posyandu) dibuat sekali per penanda lembar, jadi hanya satu baris yang dibaca */
    var ix = indeksLaporan(), rn = ix.c[kode], sh = null, baris = null;
    if (rn) {
      sh = lembar();
      try { baris = sh.getRange(rn, 1, 1, HEADER.length).getValues()[0]; } catch (x) { baris = null; }
      if (!baris || String(baris[14] || '') !== kode) baris = null;   // baris bergeser (diubah manual): baca penuh
    }
    if (baris) { r = baris; maks = ix.m[[baris[2], baris[3], baris[4], baris[5], baris[6]].join('|')] || 1; }
    else {
      if (!rn && ix.ada) return null;
      sh = sh || lembar();
      var n = sh.getLastRow();
      if (n < 2) return null;
      var rows = sh.getRange(2, 1, n - 1, HEADER.length).getValues();
      for (var i = 0; i < rows.length; i++) { if (String(rows[i][14] || '') === kode) { r = rows[i]; break; } }
      if (!r) return null;
      var rr = r;
      rows.forEach(function (x) { if (x[2] == rr[2] && x[3] == rr[3] && x[4] == rr[4] && x[5] == rr[5] && x[6] == rr[6]) maks = Math.max(maks, parseInt(x[9], 10) || 1); });
    }
    r = [r[0], '', r[2], r[3], r[4], r[5], r[6], '', r[8], r[9], '', '', '', '', r[14]];
    try { cache.put(kb, JSON.stringify({ r: r, maks: maks }), 900); } catch (x) {}
  }
  var per = kodePeriode(r[2], r[3]), kp = kunciPos(String(r[4]), String(r[6]), String(r[5])), pid = '', nmPos = '';
  bacaPos().forEach(function (x) {
    if (pid) return;
    var cocok = kunciPos(x.kel, x.jenis, x.nama) === kp || (Array.isArray(x.alias) ? x.alias : []).some(function (a) { return kunciPos(x.kel, x.jenis, a) === kp; });
    if (cocok) { pid = x.id; nmPos = x.nama; }
  });
  var o = { nomor: String(r[0]), versi: parseInt(r[9], 10) || 1, versiTerbaru: maks, pos: String(r[5]), kel: String(r[4]), jenis: String(r[6]),
            kader: String(r[8] || ''), bln: String(r[3]), thn: String(r[2]), per: per, pid: pid, kode: kode, terima: null };
  if (pid && per) o.terima = statusTerima(per, pid);
  try { cache.put(ck, JSON.stringify(o), 120); } catch (x) {}
  return o;
}
function statusTerima(per, pid, sl) {
  sl = sl || bacaSetorLengkap();
  var tgl = (sl.d[per] || {})[pid];
  if (!tgl) return null;
  var t = (sl.t[per] || {})[pid];
  return { tgl: tgl, jam: t ? t.jam : '', oleh: t ? t.oleh : '', nomor: t ? t.nomor : '', via: t ? (t.via || 'qr') : 'manual', alasan: t && t.alasan ? t.alasan : '' };
}
/** GET: cari laporan dari kode QR (hanya untuk aplikasi Terima). */
function terimaCari(p) {
  var w = masukTerima(p.u, p.p, p.kk);
  if (!w) return gagalLogin();
  var o = infoLaporanKode(p.k);
  return o ? { ok: true, ada: true, lap: o, oleh: namaOperator(w) } : { ok: true, ada: false };
}
/** GET: daftar Posyandu beserta status penerimaan satu bulan, dan riwayat penerimaan terbaru. */
function terimaRekap(p) {
  var w = masukTerima(p.u, p.p, p.kk);
  if (!w) return gagalLogin();
  var per = /^20\d\d-(0[1-9]|1[0-2])$/.test(String(p.per || '')) ? String(p.per) : '';
  var batas = bacaBatas();
  if (!per) {   // bulan yang sedang ditunggu: sampai tanggal batas, laporan bulan sebelumnya
    var nw = new Date(), y0 = nw.getFullYear(), m0 = nw.getMonth();
    if (nw.getDate() <= batas) { m0--; if (m0 < 0) { m0 = 11; y0--; } }
    per = y0 + '-' + (m0 + 1 < 10 ? '0' : '') + (m0 + 1);
  }
  var cache = cacheSkr(), ck = 'rk_' + per + '_' + batas + '_' + bacaStamp(), hasil = null;
  if (!p.fresh) { try { var cv = cache.get(ck); if (cv) hasil = JSON.parse(cv); } catch (x) {} }
  if (!hasil) {
    hasil = hitungRekap(per, batas);
    try { var s = JSON.stringify(hasil); if (s.length < 90000) cache.put(ck, s, 120); } catch (x) {}
  }
  hasil.oleh = namaOperator(w); hasil.peran = w.peran;
  return hasil;
}
function hitungRekap(per, batas) {
  var pos = bacaPos(), sl = bacaSetorLengkap(), ada = {}, ver = {}, kod = {}, nmr = {}, kdr = {};
  var cache = cacheSkr(), kb = 'rs_' + per + '_' + bacaStampLap(), ps = null;
  try { var bv = cache.get(kb); if (bv) ps = JSON.parse(bv); } catch (x) {}
  if (!ps) {
    ps = { ada: {}, ver: {}, kod: {}, nmr: {}, kdr: {} };
    var sh = lembar(), n = sh.getLastRow();
    if (n > 1 && per) {
      sh.getRange(2, 1, n - 1, HEADER.length).getValues().forEach(function (x) {
        if (kodePeriode(x[2], x[3]) !== per) return;
        var k = kunciPos(String(x[4]), String(x[6]), String(x[5])), v = parseInt(x[9], 10) || 1;
        ps.ada[k] = true;
        if (v >= (ps.ver[k] || 0)) { ps.ver[k] = v; ps.kod[k] = String(x[14] || ''); ps.nmr[k] = String(x[0]); ps.kdr[k] = String(x[8] || '').slice(0, 900); }
      });
    }
    try { var sj = JSON.stringify(ps); if (sj.length < 90000) cache.put(kb, sj, 900); } catch (x) {}
  }
  ada = ps.ada; ver = ps.ver; kod = ps.kod; nmr = ps.nmr; kdr = ps.kdr;
  var list = pos.filter(function (x) { return x.aktif !== false; }).map(function (x) {
    var k = kunciPos(x.kel, x.jenis, x.nama), st = per ? statusTerima(per, x.id, sl) : null;
    (Array.isArray(x.alias) ? x.alias : []).forEach(function (a) { var ka = kunciPos(x.kel, x.jenis, a); if (!ada[k] && ada[ka]) k = ka; });
    return { pid: x.id, nama: x.nama, kel: x.kel, jenis: x.jenis, dibuat: !!ada[k], versi: ver[k] || 0, terima: st, kd: kod[k] || '', nm: nmr[k] || '', kr: kdr[k] || '' };
  });
  var byId = {}; pos.forEach(function (x) { byId[x.id] = x; });
  var riw = [];
  Object.keys(sl.t).forEach(function (pr) {
    Object.keys(sl.t[pr]).forEach(function (id) {
      var t = sl.t[pr][id], x = byId[id]; if (!x || !(sl.d[pr] || {})[id]) return;
      riw.push({ pos: x.nama, kel: x.kel, jenis: x.jenis, per: pr, tgl: sl.d[pr][id], jam: t.jam, oleh: t.oleh, nomor: t.nomor, via: t.via || 'qr', ts: t.ts || 0 });
    });
  });
  riw.sort(function (a, b) { return b.ts - a.ts; });
  return { ok: true, per: per, list: list, riwayat: riw.slice(0, 15), batas: batas };
}
/** POST: konfirmasi penerimaan satu laporan fisik. Satu laporan hanya bisa dikonfirmasi satu kali. */
function terimaKonfirmasi(d) {
  var w = masukTerima(d.u, d.p, d.kk);
  if (!w) { Utilities.sleep(1200); throw new Error('Silakan masuk lagi'); }
  return simpanHasil(terimaKonfirmasiInti(d, w), 'a');
}
function terimaKonfirmasiInti(d, w) {
  var o = infoLaporanKode(d.k);
  if (!o) throw new Error('Laporan tidak ditemukan');
  if (!o.pid || !o.per) throw new Error('Posyandu ' + o.pos + ' tidak ada di Data Posyandu, jadi penerimaan belum bisa dicatat. Minta admin kecamatan memeriksa Data Posyandu.');
  if (o.terima) return { ok: true, sudah: true, lap: o };
  var zona = Session.getScriptTimeZone(), now = new Date(), sl = bacaSetorLengkap();
  var oleh = namaOperator(w);
  sl.d[o.per] = sl.d[o.per] || {}; sl.t[o.per] = sl.t[o.per] || {};
  sl.d[o.per][o.pid] = Utilities.formatDate(now, zona, 'yyyy-MM-dd');
  sl.t[o.per][o.pid] = { nomor: o.nomor, kode: o.kode, oleh: oleh, by: w.u, jam: Utilities.formatDate(now, zona, 'HH:mm'), ts: now.getTime() };
  tulisSetor(sl.d, sl.t);
  catatLog(w.u, 'menerima laporan fisik ' + o.jenis + ' ' + o.pos + ' (' + o.kel + ') ' + o.bln + ' ' + o.thn + ' [' + o.nomor + ']');
  o.terima = statusTerima(o.per, o.pid);
  return { ok: true, sudah: false, lap: o };
}
/** POST: koreksi, batalkan penerimaan yang salah konfirmasi (alasan wajib, tercatat di catatan perubahan). */
function terimaBatal(d) {
  var w = masukTerima(d.u, d.p, d.kk);
  if (!w) { Utilities.sleep(1200); throw new Error('Silakan masuk lagi'); }
  return simpanHasil(terimaBatalInti(d, w), 'a');
}
function terimaBatalInti(d, w) {
  var per = String(d.per || ''), pid = String(d.pid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12), alasan = bersih(d.alasan, 120);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(per) || !pid) throw new Error('Data tidak valid');
  if (alasan.length < 3) throw new Error('Tulis alasan koreksi');
  var sl = bacaSetorLengkap();
  if (!(sl.d[per] || {})[pid]) throw new Error('Penerimaan ini sudah tidak tercatat');
  var x = bacaPos().filter(function (q) { return q.id === pid; })[0], t = (sl.t[per] || {})[pid];
  delete sl.d[per][pid]; if (sl.t[per]) delete sl.t[per][pid];
  tulisSetor(sl.d, sl.t);
  catatLog(w.u, 'KOREKSI: membatalkan penerimaan laporan ' + (x ? x.jenis + ' ' + x.nama + ' (' + x.kel + ')' : pid) + ' ' + per + (t ? ' [' + t.nomor + ' oleh ' + t.oleh + ']' : '') + '. Alasan: ' + alasan);
  return { ok: true, per: per, pid: pid };
}
/** Catat penerimaan laporan fisik TANPA QR untuk satu atau beberapa Posyandu (alasan wajib, nama petugas tercatat, tidak bisa ganda). */
function terimaManualInti(d, w) {
  var per = String(d.per || ''), alasan = bersih(d.alasan, 120);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(per)) throw new Error('Bulan tidak valid');
  if (alasan.length < 3) throw new Error('Tulis alasan, misalnya: laporan diserahkan tanpa QR');
  var ids = [], seen = {};
  String(d.ids || '').split(',').forEach(function (x) { x = x.replace(/[^A-Za-z0-9]/g, '').slice(0, 12); if (x && !seen[x]) { seen[x] = true; ids.push(x); } });
  if (!ids.length) throw new Error('Pilih minimal satu Posyandu');
  if (ids.length > 40) throw new Error('Maksimal 40 Posyandu sekali catat');
  var sl = bacaSetorLengkap(), zona = Session.getScriptTimeZone(), now = new Date(), oleh = namaOperator(w), byId = {};
  bacaPos().forEach(function (x) { if (x.aktif !== false) byId[x.id] = x; });
  sl.d[per] = sl.d[per] || {}; sl.t[per] = sl.t[per] || {};
  var baru = [], sudah = [], asing = 0;
  ids.forEach(function (id) {
    var x = byId[id]; if (!x) { asing++; return; }
    if (sl.d[per][id]) { sudah.push(x.nama); return; }
    sl.d[per][id] = Utilities.formatDate(now, zona, 'yyyy-MM-dd');
    sl.t[per][id] = { nomor: '', kode: '', oleh: oleh, by: w.u, jam: Utilities.formatDate(now, zona, 'HH:mm'), ts: now.getTime(), via: 'tanpaqr', alasan: alasan };
    baru.push(x.nama + ' (' + x.kel + ' ' + x.jenis + ')');
  });
  if (baru.length) {
    tulisSetor(sl.d, sl.t);
    catatLog(w.u, 'menerima laporan fisik TANPA QR ' + per + ': ' + baru.join('; ') + '. Alasan: ' + alasan);
  }
  var hasil = ids.filter(function (id) { return byId[id]; }).map(function (id) { return { pid: id, terima: statusTerima(per, id, sl) }; });
  return { ok: true, per: per, baru: baru.length, sudah: sudah, asing: asing, hasil: hasil };
}
function terimaManual(d) {
  var w = masukTerima(d.u, d.p, d.kk);
  if (!w) { Utilities.sleep(1200); throw new Error('Silakan masuk lagi'); }
  return simpanHasil(terimaManualInti(d, w), 'a');
}
/** GET: konfirmasi atau koreksi penerimaan dalam satu langkah (lebih cepat dari POST). Tetap memakai kunci agar tidak bentrok. */
function terimaGet(p) {
  var w = masukTerima(p.u, p.p, p.kk);
  if (!w) return gagalLogin();
  var kunci = LockService.getScriptLock();
  try { kunci.waitLock(20000); } catch (x) { return { ok: false, pesan: 'Server sedang sibuk, coba lagi' }; }
  try {
    var d = { u: p.u, p: p.p, k: p.k, per: p.per, pid: p.pid, alasan: p.alasan, ids: p.ids };
    if (p.aksi === 'tmanual') return terimaManualInti(d, w);
    return p.aksi === 'tbatal' ? terimaBatalInti(d, w) : terimaKonfirmasiInti(d, w);
  } catch (err) {
    return { ok: false, pesan: String(err.message || err) };
  } finally {
    try { kunci.releaseLock(); } catch (x) {}
  }
}


// ===================== Cadangan data =====================
var NAMA_CADANGAN = 'Cadangan';
var SIMPAN_CADANGAN = 8;
function folderCadangan() { return anak(induk(), NAMA_CADANGAN); }
function kodeTgl() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function hapusNama(f, nama) { var it = f.getFilesByName(nama); while (it.hasNext()) it.next().setTrashed(true); }
/** Simpan satu cadangan: berkas data (Posyandu, pengaturan, operator, catatan) dan salinan Google Sheets. Hanya 8 terakhir yang disimpan. */
function buatCadangan(oleh) {
  var f = folderCadangan(), kode = kodeTgl(), nama = 'cadangan-data-' + kode + '.json';
  var ops = Object.keys(bacaAdmin()).sort().map(function (u) { return { u: u, kel: bacaKelAdmin()[u] || '', profil: bacaBerkas(berkasProfil(u)) }; });
  var isi = JSON.stringify({ versi: 2, tgl: new Date().toISOString(), oleh: String(oleh || ''), posyandu: bacaPos(), pengaturan: bacaBerkas(NAMA_PENGATURAN), operator: ops, setoran: bacaSetor(), log: bacaLog(), honor: bacaSemuaHonor() });
  hapusNama(f, nama);
  f.createFile(nama, isi, MimeType.PLAIN_TEXT);
  var sid = PropertiesService.getScriptProperties().getProperty(MODE_TES ? 'SHEET_ID_TES' : 'SHEET_ID'), ns = 'cadangan-rekap-' + kode;
  if (sid) { try { var sf = DriveApp.getFileById(sid); hapusNama(f, ns); sf.makeCopy(ns, f); } catch (x) {} }
  ['cadangan-data-', 'cadangan-rekap-'].forEach(function (awal) {
    var arr = [], it = f.getFiles();
    while (it.hasNext()) { var x = it.next(); if (x.getName().indexOf(awal) === 0) arr.push(x); }
    arr.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
    arr.slice(SIMPAN_CADANGAN).forEach(function (x) { x.setTrashed(true); });
  });
  return nama;
}
/** Semua berkas folder Honor (pengaturan, indeks, tiap periode, rekening, tujuan, riwayat) dibaca langsung dari Drive: { 'honor-2026-10.json': {...}, ... }. */
function bacaSemuaHonor() {
  var out = {}, it = folderHonor().getFiles();
  while (it.hasNext()) {
    var x = it.next(), n = x.getName();
    if (!/\.json$/.test(n)) continue;
    try { out[n] = JSON.parse(x.getBlob().getDataAsString()); } catch (e) { out[n] = { _rusak: true, teks: x.getBlob().getDataAsString() }; }
  }
  return out;
}
/** Jalankan dari editor Apps Script bila berkas honor hilang atau rusak: mengembalikan semua berkas honor dari cadangan terbaru yang memuatnya.
 *  Keadaan sekarang dicadangkan dulu. Argumen (opsional): tanggal cadangan 'yyyy-MM-dd'. */
function pulihkanHonor(tgl) {
  var daftar = daftarCadangan(), pilih = null;
  for (var i = 0; i < daftar.length && !pilih; i++) {
    if (tgl && daftar[i].tgl !== tgl) continue;
    try { var o = JSON.parse(DriveApp.getFileById(daftar[i].id).getBlob().getDataAsString()); if (o.honor && Object.keys(o.honor).length) pilih = { d: daftar[i], honor: o.honor }; } catch (e) {}
  }
  if (!pilih) { Logger.log('Tidak ada cadangan yang memuat data honor. Jalankan cadangSekarang dari Pantau dulu.'); return 'tidak ada'; }
  // Cadangan satu hari memakai satu nama berkas; jangan menimpa cadangan baik hari ini dengan keadaan yang rusak.
  if (pilih.d.tgl !== kodeTgl()) buatCadangan('sebelum pemulihan honor');
  var n = 0;
  Object.keys(pilih.honor).forEach(function (nb) {
    var v = pilih.honor[nb]; if (v && v._rusak) return;
    tulisDrive('H', nb, JSON.stringify(v)); n++;
  });
  naikVer('H');
  buatCadangan('sesudah pemulihan honor');
  catatLog('sistem', 'memulihkan ' + n + ' berkas honor dari cadangan ' + pilih.d.tgl);
  Logger.log('Selesai: ' + n + ' berkas honor dipulihkan dari cadangan ' + pilih.d.tgl);
  return n;
}
function daftarCadangan() {
  var f = folderCadangan(), it = f.getFiles(), out = [];
  while (it.hasNext()) {
    var x = it.next(), n = x.getName();
    if (n.indexOf('cadangan-data-') === 0) out.push({ id: x.getId(), tgl: n.replace('cadangan-data-', '').replace('.json', ''), ukuran: x.getSize() });
  }
  out.sort(function (a, b) { return a.tgl < b.tgl ? 1 : -1; });
  return out;
}
/** Dijalankan otomatis setiap Minggu dini hari (lihat aktifkanCadangan). */
function cadangMingguan() {
  buatCadangan('otomatis');
  try { hitungRuang(); } catch (x) {}
  catatLog('sistem', 'cadangan mingguan tersimpan');
}
/** Jalankan SEKALI dari editor Apps Script untuk memasang cadangan otomatis tiap Minggu pukul 02.00. */
function aktifkanCadangan() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cadangMingguan') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cadangMingguan').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(2).create();
  buatCadangan('pemasangan');
}
function cadangSekarang(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh membuat cadangan'); }
  buatCadangan(w.u);
  catatLog(w.u, 'membuat cadangan data');
  return simpanHasil({ ok: true, cadangan: daftarCadangan() }, 'a');
}
/** Pulihkan daftar Posyandu dari satu cadangan. Keadaan sebelumnya disimpan dulu sebagai cadangan baru. */
function pulihkanPos(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh memulihkan data'); }
  var id = String(d.berkas || ''), ada = daftarCadangan().filter(function (x) { return x.id === id; })[0];
  if (!ada) throw new Error('Cadangan tidak ditemukan');
  var o = JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString());
  var list = bersihPos(o.posyandu);
  buatCadangan('sebelum pemulihan');
  var teks = JSON.stringify({ list: list, tgl: Date.now() }), f = induk(), it = f.getFilesByName(NAMA_POS);
  if (it.hasNext()) it.next().setContent(teks); else f.createFile(NAMA_POS, teks, MimeType.PLAIN_TEXT);
  sentuhStamp();
  catatLog(w.u, 'memulihkan data Posyandu dari cadangan ' + ada.tgl);
  return simpanHasil({ ok: true, list: list, cadangan: daftarCadangan() }, 'a');
}


// ===================== Ruang Google Drive =====================
function bacaRuang() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('RUANG_CACHE') || 'null'); } catch (x) { return null; } }
/** Hitung ruang yang dipakai folder aplikasi (PDF laporan, SK, cadangan, data lain) dan kuota Drive. Hasil disimpan sementara. */
function hitungRuang() {
  var mulai = Date.now(), r = { pdf: 0, sk: 0, cadangan: 0, lain: 0, nPdf: 0, sebagian: false };
  function jalan(folder, kat) {
    var fi = folder.getFiles();
    while (fi.hasNext()) {
      if (Date.now() - mulai > 25000) { r.sebagian = true; return; }
      var x = fi.next(); r[kat] += x.getSize(); if (kat === 'pdf') r.nPdf++;
    }
    var fo = folder.getFolders();
    while (fo.hasNext()) { jalan(fo.next(), kat); if (r.sebagian) return; }
  }
  var akar = induk(), fa = akar.getFiles();
  while (fa.hasNext()) r.lain += fa.next().getSize();
  var fs = akar.getFolders();
  while (fs.hasNext()) {
    var sub = fs.next(), nm = sub.getName();
    jalan(sub, nm === 'SK' ? 'sk' : nm === NAMA_CADANGAN ? 'cadangan' : /^\d{4}$/.test(nm) ? 'pdf' : 'lain');
    if (r.sebagian) break;
  }
  try { r.pakai = DriveApp.getStorageUsed(); r.batas = DriveApp.getStorageLimit(); } catch (x) { r.pakai = 0; r.batas = 0; }
  r.tgl = Date.now();
  PropertiesService.getScriptProperties().setProperty('RUANG_CACHE', JSON.stringify(r));
  return r;
}
function perbaruiRuang(d) {
  var w = masuk(d.u, d.p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Hanya admin utama yang boleh melihat ruang Drive'); }
  return simpanHasil({ ok: true, ruang: hitungRuang() }, 'a');
}


// ===================== Catatan perubahan =====================
var NAMA_LOG = 'log-aktivitas.json';
function bacaLog() {
  var o = bacaBerkas(NAMA_LOG);
  return Array.isArray(o.l) ? o.l : [];
}
/** Catat satu perubahan (maksimal 300 terakhir). Kegagalan mencatat tidak boleh menggagalkan perubahan itu sendiri. */
function catatLog(user, teks) {
  try {
    var l = bacaLog();
    l.unshift({ t: Date.now(), u: String(user || ''), a: String(teks || '').slice(0, 300) });
    l = l.slice(0, 300);
    tulisTeks('R', NAMA_LOG, JSON.stringify({ l: l }), kunciR(NAMA_LOG));
  } catch (x) {}
}
/** Ringkasan perbedaan daftar Posyandu lama dan baru. */
function ringkasPos(lama, baru) {
  var m = {}, o = {}, tambah = [], hapus = [], ubah = [], nonaktif = [], aktif = [];
  lama.forEach(function (x) { m[x.id] = x; });
  baru.forEach(function (x) {
    o[x.id] = 1;
    var y = m[x.id], nm = x.nama + ' (' + x.kel + ')';
    if (!y) { tambah.push(nm); return; }
    if (y.aktif !== false && x.aktif === false) nonaktif.push(nm);
    else if (y.aktif === false && x.aktif !== false) aktif.push(nm);
    else if (JSON.stringify(y) !== JSON.stringify(x)) ubah.push(nm);
  });
  lama.forEach(function (x) { if (!o[x.id]) hapus.push(x.nama + ' (' + x.kel + ')'); });
  var bag = [], daftar = function (a) { return a.slice(0, 4).join(', ') + (a.length > 4 ? ' dan ' + (a.length - 4) + ' lainnya' : ''); };
  if (tambah.length) bag.push('menambah ' + daftar(tambah));
  if (hapus.length) bag.push('menghapus ' + daftar(hapus));
  if (nonaktif.length) bag.push('menonaktifkan ' + daftar(nonaktif));
  if (aktif.length) bag.push('mengaktifkan ' + daftar(aktif));
  if (ubah.length) bag.push('mengubah data ' + daftar(ubah));
  return bag.length ? 'Data Posyandu: ' + bag.join('; ') : 'Menyimpan data Posyandu (tanpa perubahan)';
}

/* ===================== Administrasi Honor Kader (hanya admin utama) =====================
 * Semua data di folder Drive "Honor" (di dalam folder utama; mode tes memakai folder TES/Honor).
 *   honor-pengaturan.json  nominal bawaan, penandatangan, isian kwitansi, daftar kader Poskesdes
 *   honor-indeks.json      daftar periode (ringkas)
 *   honor-<YYYY-MM>.json   satu periode (bulan mulai); data periode tidak tercampur
 *   honor-rekening.json    rekening dan NIK kader (privat, tidak pernah dibagikan)
 *   honor-tujuan.json      tujuan potongan yang tersimpan
 *   honor-riwayat.json     riwayat perubahan (siapa, kapan, nilai lama dan baru)
 * Tahapan dihitung dari isian st (bukan disimpan sebagai angka), jadi tidak bisa melompat.
 */
var H_JENIS = ['Balita', 'Lansia', 'Poskesdes'];
var H_KEL_URUT = ['Mamboro', 'Mamboro Barat', 'Taipa', 'Kayumalue Pajeko', 'Kayumalue Ngapa'];
var H_LANGKAH = ['dbt', 'cetak', 'ttd', 'rekap', 'kw', 'berkas', 'setor', 'dana', 'pot', 'serah', 'selesai'];
var H_NAMA_LANGKAH = { dbt: 'Daftar bayar dibuat', cetak: 'Daftar bayar dicetak', ttd: 'Daftar bayar sudah ditandatangani', rekap: 'Rekapitulasi dibuat', kw: 'Kwitansi dibuat',
  berkas: 'Berkas pengajuan lengkap', setor: 'Berkas disetor ke DPPKAD', dana: 'Dana masuk rekening kantor', pot: 'Potongan selesai dicatat', serah: 'Daftar transfer diserahkan ke bendahara', selesai: 'Administrasi honor selesai' };
var H_MAKS_NOM = 10000000;

var HFOLD_MEM = null;
function folderHonor() { if (!HFOLD_MEM) HFOLD_MEM = anak(induk(), 'Honor'); return HFOLD_MEM; }
/** Berkas honor dibaca dari simpanan sementara bila ada (versi 'H' naik setiap ada tulis/hapus, jadi tidak pernah basi). Berkas besar (>90 KB) tetap dibaca langsung. */
function kunciH(nb) { return 'hb_' + verCache('H') + '_' + nb; }
function hBaca(nb, def) {
  try { var t = bacaTeks('H', nb, kunciH(nb)); if (t != null) return JSON.parse(t); } catch (x) {}
  return def;
}
function hTulis(nb, o) { tulisTeks('H', nb, JSON.stringify(o), kunciH(nb)); }
function hInt(v, def) { var n = parseInt(v, 10); return isFinite(n) ? n : def; }
function hTeks(s, maks) { return String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maks || 120); }
function hNorm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function hKunci(posId, nama) { return String(posId) + '|' + hNorm(nama); }
function hWaktu(t) { return Utilities.formatDate(new Date(t || Date.now()), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm'); }
function hUtama(u, p) {
  var w = masuk(u, p);
  if (!w || w.peran !== 'utama') { Utilities.sleep(1200); throw new Error('Modul honor hanya untuk admin kecamatan'); }
  return w;
}

/* ---------- pengaturan ---------- */
function hCfg() {
  var c = hBaca('honor-pengaturan.json', {}) || {}, n = c.nominal || {}, t = c.ttd || {}, k = c.kw || {};
  function org(o) { o = o || {}; return { nama: hTeks(o.nama, 80), nip: hTeks(o.nip, 30) }; }
  return {
    nominal: { Balita: hInt(n.Balita, 250000), Lansia: hInt(n.Lansia, 150000), Poskesdes: hInt(n.Poskesdes, 100000) },
    ttd: { pptk: org(t.pptk), bendahara: org(t.bendahara), camat: org(t.camat) },
    kw: {
      tahunAnggaran: hTeks(k.tahunAnggaran, 10),
      sumber: hTeks(k.sumber || 'PAD', 40),
      kodeRek: hTeks(k.kodeRek || '7.01.03.2.06.0007.5.1.02.02.001.00014', 80),
      program: hTeks(k.program || 'Pemberdayaan Masyarakat Desa dan Kelurahan', 200),
      kegiatan: hTeks(k.kegiatan || 'Pemberdayaan dan Kesejahteraan Keluarga Tingkat Kecamatan dan Kelurahan', 200),
      subKegiatan: hTeks(k.subKegiatan || 'Penumbuhan Kesadaran Keluarga dalam Peningkatan Derajat Kesehatan Keluarga dengan Menerapkan Perilaku Hidup Bersih dan Sehat', 300),
      belanja: hTeks(k.belanja || 'Jasa Tenaga Kesehatan.', 120),
      dari: hTeks(k.dari || 'CAMAT PALU UTARA', 80),
      penerima: hTeks(k.penerima, 60)
    },
    poskesdes: (Array.isArray(c.poskesdes) ? c.poskesdes : []).map(function (x) {
      return { id: hTeks(x.id, 20), nama: hTeks(x.nama, 80), pos: hTeks(x.pos, 80), kel: hTeks(x.kel, 40), aktif: x.aktif !== false };
    }).filter(function (x) { return x.id && x.nama; })
  };
}
function hSimpanCfg(d, w) {
  var lama = hCfg(), c = d.cfg || {}, baru = { nominal: {}, ttd: {}, kw: {}, poskesdes: [] };
  H_JENIS.forEach(function (j) {
    var v = hInt(c.nominal && c.nominal[j], lama.nominal[j]);
    if (!(v >= 0 && v <= H_MAKS_NOM)) throw new Error('Nominal ' + j + ' tidak valid');
    baru.nominal[j] = v;
  });
  ['pptk', 'bendahara', 'camat'].forEach(function (r) {
    var o = (c.ttd && c.ttd[r]) || lama.ttd[r];
    baru.ttd[r] = { nama: hTeks(o.nama, 80), nip: hTeks(o.nip, 30).replace(/[^0-9 ]/g, '') };
  });
  Object.keys(lama.kw).forEach(function (k) { baru.kw[k] = hTeks(c.kw && c.kw[k] !== undefined ? c.kw[k] : lama.kw[k], k === 'subKegiatan' ? 300 : 200); });
  var ids = {};
  (Array.isArray(c.poskesdes) ? c.poskesdes : lama.poskesdes).forEach(function (x, i) {
    var nm = hTeks(x.nama, 80); if (!nm) return;
    var id = hTeks(x.id, 20) || ('k' + Date.now().toString(36) + i);
    if (ids[id]) id = id + i; ids[id] = 1;
    var kel = hTeks(x.kel, 40); if (KELURAHAN.indexOf(kel) < 0) throw new Error('Kelurahan kader Poskesdes ' + nm + ' tidak dikenal');
    baru.poskesdes.push({ id: id, nama: nm, pos: hTeks(x.pos, 80), kel: kel, aktif: x.aktif !== false });
  });
  if (baru.poskesdes.length > 100) throw new Error('Maksimal 100 kader Poskesdes');
  hTulis('honor-pengaturan.json', baru);
  var beda = [];
  H_JENIS.forEach(function (j) { if (lama.nominal[j] !== baru.nominal[j]) beda.push('nominal ' + j + ' ' + lama.nominal[j] + ' → ' + baru.nominal[j]); });
  if (lama.poskesdes.length !== baru.poskesdes.length) beda.push('kader Poskesdes ' + lama.poskesdes.length + ' → ' + baru.poskesdes.length);
  hCatat(w, '', 'Pengaturan honor diubah', beda.join('; '), '');
  return baru;
}

/* ---------- riwayat ---------- */
function hCatat(w, per, teks, lama, baruV) {
  try {
    // Riwayat dibagi dua supaya setiap simpan hanya menulis berkas kecil: honor-riwayat.json (300 terbaru) dan
    // honor-riwayat-arsip.json (yang lebih lama, ditulis sekali tiap ±100 perubahan). Total tetap 3000 entri seperti dulu.
    var l = hBaca('honor-riwayat.json', []) || [];
    l.unshift({ t: Date.now(), u: w ? w.u : '', per: per || '', a: hTeks(teks, 300), l: hTeks(lama, 300), b: hTeks(baruV, 300) });
    if (l.length > 400) {
      var ar = hBaca('honor-riwayat-arsip.json', []) || [];
      hTulis('honor-riwayat-arsip.json', l.slice(300).concat(ar).slice(0, 2700));
      l = l.slice(0, 300);
    }
    hTulis('honor-riwayat.json', l);
  } catch (x) {}
  try { catatLog(w ? w.u : '', 'Honor: ' + hTeks(teks, 200)); } catch (x) {}
}

/* ---------- calon penerima dari SK (Data Posyandu) + Poskesdes ---------- */
function hCalon(cfg) {
  var out = [], pos = bacaPos();
  if (!pos.length) throw new Error('Data Posyandu belum disimpan. Buka menu Posyandu lalu simpan daftar dari SK dulu.');
  pos.forEach(function (p) {
    if (p.aktif === false) return;
    var j = p.jenis === 'Posyandu Lansia' ? 'Lansia' : 'Balita';
    (p.kader || []).forEach(function (k) {
      if (k.aktif === false || !hTeks(k.nama, 80)) return;
      out.push({ k: hKunci(p.id, k.nama), nama: hTeks(k.nama, 80), pos: hTeks(p.nama, 80), posId: String(p.id), kel: p.kel, jenis: j });
    });
  });
  cfg.poskesdes.forEach(function (k) { if (k.aktif) out.push({ k: 'K|' + k.id, nama: k.nama, pos: k.pos, posId: 'K', kel: k.kel, jenis: 'Poskesdes' }); });
  var ur = function (x) { var i = H_KEL_URUT.indexOf(x.kel); return i < 0 ? 9 : i; };
  var idx = {}; out.forEach(function (x, i) { idx[x.k] = i; });
  out.sort(function (a, b) { return H_JENIS.indexOf(a.jenis) - H_JENIS.indexOf(b.jenis) || ur(a) - ur(b) || idx[a.k] - idx[b.k]; });
  var lihat = {};
  return out.filter(function (x) { if (lihat[x.k]) return false; lihat[x.k] = 1; return true; });
}

/* ---------- periode ---------- */
function hBulanLabel(ym) { var p = String(ym).split('-'); return BULAN[(+p[1]) - 1] + ' ' + p[0]; }
function hDaftarBulan(mulai, n) {
  var p = String(mulai).split('-'), y = +p[0], m = (+p[1]) - 1, out = [];
  for (var i = 0; i < n; i++) { var mm = m + i, yy = y + Math.floor(mm / 12); mm = mm % 12; out.push(yy + '-' + (mm < 9 ? '0' : '') + (mm + 1)); }
  return out;
}
function hLabel(bulan) {
  if (bulan.length === 1) return hBulanLabel(bulan[0]);
  var a = hBulanLabel(bulan[0]).split(' '), b = hBulanLabel(bulan[bulan.length - 1]).split(' ');
  return (a[1] === b[1] ? a[0] : a.join(' ')) + ' s.d. ' + b.join(' ');
}
function hIndeks() { var l = hBaca('honor-indeks.json', []); return Array.isArray(l) ? l : []; }
function hBacaPer(id) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(String(id || ''))) throw new Error('Periode tidak valid');
  var o = hBaca('honor-' + id + '.json', null);
  if (!o || !o.id) throw new Error('Periode honor ' + id + ' tidak ditemukan');
  return o;
}
function hBruto(r) { return r.bayar === false ? 0 : r.nominal * r.bulan; }
function hTotal(per) {
  var t = { n: 0, bruto: 0, pot: 0, jenis: {} };
  H_JENIS.forEach(function (j) { t.jenis[j] = { n: 0, bruto: 0, pot: 0 }; });
  var potK = {}; (per.potongan || []).forEach(function (p) { potK[p.k] = (potK[p.k] || 0) + p.nom; });
  per.penerima.forEach(function (r) {
    if (r.bayar === false) return;
    var b = hBruto(r), pt = potK[r.k] || 0, g = t.jenis[r.jenis];
    t.n++; t.bruto += b; t.pot += pt; g.n++; g.bruto += b; g.pot += pt;
  });
  return t;
}
function hTahap(per) {
  var st = per.st || {}, n = 1;
  for (var i = 0; i < H_LANGKAH.length; i++) { if (st[H_LANGKAH[i]]) n = i + 2; else break; }
  return n;   // 1 = periode dibuat; 12 = selesai (langkah ke-11 terpenuhi)
}
function hRingkas(per) {
  var t = hTotal(per);
  return { id: per.id, label: per.label, n: per.n, bulan: per.bulan, tahap: hTahap(per), kunci: !!(per.st && per.st.selesai), kader: t.n, bruto: t.bruto, pot: t.pot, dibuat: per.dibuat };
}
function hSimpanPer(per) {
  hTulis('honor-' + per.id + '.json', per);
  var l = hIndeks().filter(function (x) { return x.id !== per.id; });
  l.push(hRingkas(per)); l.sort(function (a, b) { return a.id < b.id ? 1 : -1; });
  hTulis('honor-indeks.json', l);
}
function hBuat(d, w) {
  var cfg = hCfg(), mulai = String(d.mulai || ''), n = hInt(d.n, 1);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(mulai)) throw new Error('Bulan mulai tidak valid');
  if (!(n >= 1 && n <= 12)) throw new Error('Jumlah bulan 1 sampai 12');
  var bulan = hDaftarBulan(mulai, n), nom = {};
  H_JENIS.forEach(function (j) { var v = hInt(d.nominal && d.nominal[j], cfg.nominal[j]); if (!(v >= 0 && v <= H_MAKS_NOM)) throw new Error('Nominal ' + j + ' tidak valid'); nom[j] = v; });
  hIndeks().forEach(function (x) {
    (x.bulan || []).forEach(function (b) { if (bulan.indexOf(b) >= 0) throw new Error(hBulanLabel(b) + ' sudah dibayar di periode Honor ' + x.label + '. Periode tidak bisa dibuat (mencegah bayar ganda).'); });
  });
  var per = { v: 1, id: mulai, mulai: mulai, n: n, bulan: bulan, label: hLabel(bulan), nominal: nom, dibuat: Date.now(), oleh: w.u, st: {}, kw: {}, cek: {}, ulang: [], potongan: [],
    penerima: hCalon(cfg).map(function (x) { return { k: x.k, nama: x.nama, pos: x.pos, posId: x.posId, kel: x.kel, jenis: x.jenis, nominal: nom[x.jenis], bulan: n, bayar: true, alasan: '' }; }) };
  if (!per.penerima.length) throw new Error('Belum ada kader aktif di Data Posyandu');
  hSimpanPer(per);
  var t = hTotal(per);
  hCatat(w, per.id, 'Periode Honor ' + per.label + ' dibuat: ' + t.n + ' kader, Rp' + t.bruto, '', 'Balita ' + nom.Balita + ', Lansia ' + nom.Lansia + ', Poskesdes ' + nom.Poskesdes);
  return per;
}
function hHapusPer(d, w) {
  var per = hBacaPer(d.per);
  if (per.st.ttd) throw new Error('Periode yang daftar bayarnya sudah ditandatangani tidak bisa dihapus');
  var it = folderHonor().getFilesByName('honor-' + per.id + '.json'); while (it.hasNext()) it.next().setTrashed(true);
  naikVer('H');
  hTulis('honor-indeks.json', hIndeks().filter(function (x) { return x.id !== per.id; }));
  hCatat(w, per.id, 'Periode Honor ' + per.label + ' dihapus (belum ditandatangani)', '', '');
}
/** Hapus permanen periode yang sudah ditandatangani/terkunci (misalnya periode uji coba). Wajib ketik "HAPUS <PERIODE>" dan alasan. Jejaknya tetap di Riwayat. */
function hHapusPermanen(d, w) {
  var per = hBacaPer(d.per);
  if (hTeks(d.ketik, 80).toUpperCase() !== 'HAPUS ' + per.label.toUpperCase()) throw new Error('Ketik persis: HAPUS ' + per.label.toUpperCase());
  if (!hTeks(d.alasan, 200)) throw new Error('Tulis alasan penghapusan');
  var it = folderHonor().getFilesByName('honor-' + per.id + '.json'); while (it.hasNext()) it.next().setTrashed(true);
  naikVer('H');
  hTulis('honor-indeks.json', hIndeks().filter(function (x) { return x.id !== per.id; }));
  hCatat(w, per.id, 'Periode Honor ' + per.label + ' DIHAPUS PERMANEN (alasan: ' + hTeks(d.alasan, 150) + ')', 'ada', 'dihapus');
}
/** Perubahan penerima: sebelum ditandatangani bebas; sesudahnya wajib konfirmasi + alasan, dan dokumen dibuat ulang. */
function hBolehUbahPenerima(per, d) {
  if (per.st.selesai) throw new Error('Periode sudah selesai dan terkunci. Buka kunci dulu.');
  if (per.st.setor) throw new Error('Berkas sudah disetor ke DPPKAD. Mundurkan tahap dulu bila memang harus diubah.');
  if (per.st.ttd) {
    if (d.yakin !== true) throw new Error('Daftar bayar sudah ditandatangani. Perubahan perlu konfirmasi.');
    if (!hTeks(d.alasan, 200)) throw new Error('Tulis alasan perubahan');
    return true;
  }
  return false;
}
function hSetelahUbahTtd(per, w, teks) {
  ['ttd', 'rekap', 'kw', 'berkas'].forEach(function (k) { delete per.st[k]; });
  delete per.st.cetak; per.cek = {};
  per.ulang = ['Daftar Bayar (cetak dan tanda tangan ulang)', 'Rekapitulasi', 'Kwitansi'];
  hCatat(w, per.id, 'Setelah ditandatangani: ' + teks + '. Dokumen harus dibuat ulang: Daftar Bayar, Rekapitulasi, Kwitansi', '', '');
}
function hBaris(d, w) {
  var per = hBacaPer(d.per), sudah = hBolehUbahPenerima(per, d), r = null;
  per.penerima.forEach(function (x) { if (x.k === d.k) r = x; });
  if (!r) throw new Error('Kader tidak ditemukan di periode ini');
  var u = d.ubah || {}, catat = [];
  if (u.nominal !== undefined) {
    var v = hInt(u.nominal, -1); if (!(v >= 0 && v <= H_MAKS_NOM)) throw new Error('Nominal tidak valid');
    if (v !== r.nominal) { catat.push(['nominal ' + r.nama, r.nominal, v]); r.nominal = v; }
  }
  if (u.bulan !== undefined) {
    var b = hInt(u.bulan, -1); if (!(b >= 1 && b <= per.n)) throw new Error('Jumlah bulan 1 sampai ' + per.n);
    if (b !== r.bulan) { catat.push(['jumlah bulan ' + r.nama, r.bulan, b]); r.bulan = b; }
  }
  if (u.bayar !== undefined) {
    var by = u.bayar !== false;
    if (!by && !hTeks(u.alasan || d.alasan, 200)) throw new Error('Tulis alasan kader tidak dibayar');
    if (by !== (r.bayar !== false)) { catat.push(['status dibayar ' + r.nama, r.bayar !== false ? 'dibayar' : 'tidak', by ? 'dibayar' : 'tidak']); r.bayar = by; r.alasan = by ? '' : hTeks(u.alasan || d.alasan, 200); }
  }
  if (u.nama !== undefined) {
    var nm = hTeks(u.nama, 80); if (!nm) throw new Error('Nama kosong');
    if (nm !== r.nama) { catat.push(['nama', r.nama, nm]); r.nama = nm; }
  }
  if (!catat.length) return per;
  if (!r.bayar) per.potongan = (per.potongan || []).filter(function (p) { return p.k !== r.k; });
  catat.forEach(function (c) { hCatat(w, per.id, 'Ubah ' + c[0] + (d.alasan ? ' (alasan: ' + hTeks(d.alasan, 150) + ')' : ''), c[1], c[2]); });
  if (sudah) hSetelahUbahTtd(per, w, catat.map(function (c) { return c[0]; }).join(', '));
  hSimpanPer(per);
  return per;
}
function hTambah(d, w) {
  var per = hBacaPer(d.per), sudah = hBolehUbahPenerima(per, d), cfg = hCfg();
  var j = String(d.jenis || ''); if (H_JENIS.indexOf(j) < 0) throw new Error('Jenis tidak dikenal');
  var nm = hTeks(d.nama, 80), pos = hTeks(d.pos, 80), kel = hTeks(d.kel, 40);
  if (!nm || !pos) throw new Error('Isi nama dan Posyandu');
  if (KELURAHAN.indexOf(kel) < 0) throw new Error('Kelurahan tidak dikenal');
  var nom = hInt(d.nominal, per.nominal[j]); if (!(nom >= 0 && nom <= H_MAKS_NOM)) throw new Error('Nominal tidak valid');
  var posId = 'T' + hNorm(pos + kel).slice(0, 20), k = hKunci(posId, nm);
  var calon = hCalon(cfg).filter(function (x) { return hNorm(x.nama) === hNorm(nm) && hNorm(x.pos) === hNorm(pos) && x.jenis === j; })[0];
  if (calon) { k = calon.k; posId = calon.posId; }
  if (per.penerima.some(function (x) { return x.k === k; })) throw new Error(nm + ' sudah ada di daftar periode ini (mencegah bayar ganda)');
  per.penerima.push({ k: k, nama: nm, pos: pos, posId: posId, kel: kel, jenis: j, nominal: nom, bulan: per.n, bayar: true, alasan: '', tambahan: true });
  hCatat(w, per.id, 'Tambah kader ' + nm + ' (' + j + ', ' + pos + ')' + (d.alasan ? ' — alasan: ' + hTeks(d.alasan, 150) : ''), '', 'Rp' + nom);
  if (sudah) hSetelahUbahTtd(per, w, 'tambah kader ' + nm);
  hSimpanPer(per);
  return per;
}
/** Samakan daftar penerima dengan SK terbaru (hanya sebelum ditandatangani). Ubahan nominal/bulan yang ada tetap dipakai. */
function hSegarkan(d, w) {
  var per = hBacaPer(d.per);
  if (per.st.ttd) throw new Error('Daftar bayar sudah ditandatangani; daftar tidak disamakan otomatis');
  var lama = {}; per.penerima.forEach(function (x) { lama[x.k] = x; });
  var baru = hCalon(hCfg()).map(function (x) { var o = lama[x.k]; return o ? Object.assign(o, { nama: x.nama, pos: x.pos, kel: x.kel }) : { k: x.k, nama: x.nama, pos: x.pos, posId: x.posId, kel: x.kel, jenis: x.jenis, nominal: per.nominal[x.jenis], bulan: per.n, bayar: true, alasan: '' }; });
  per.penerima.forEach(function (x) { if (x.tambahan && !baru.some(function (y) { return y.k === x.k; })) baru.push(x); });
  var tb = baru.length - per.penerima.length;
  per.penerima = baru;
  hCatat(w, per.id, 'Daftar penerima disamakan dengan SK terbaru', '', (tb >= 0 ? '+' : '') + tb + ' kader');
  hSimpanPer(per);
  return per;
}
function hSnapshotRek(per) {
  var db = hRekDb();
  per.penerima.forEach(function (r) { var x = db[r.k]; r.rek = x ? { bank: x.bank, no: x.no, pemilik: x.pemilik, nik: x.nik } : null; });
  per.rekT = Date.now();
}
function hLangkah(d, w) {
  var per = hBacaPer(d.per), st = per.st, l = String(d.l || ''), i = H_LANGKAH.indexOf(l);
  if (i < 0) throw new Error('Langkah tidak dikenal');
  if (st.selesai) throw new Error('Periode sudah selesai dan terkunci');
  if (i > 0 && !st[H_LANGKAH[i - 1]]) throw new Error('Selesaikan dulu: ' + H_NAMA_LANGKAH[H_LANGKAH[i - 1]]);
  var t = hTotal(per), ket = '';
  if (l === 'dbt') { if (st.dbt) return per; }
  if (l === 'cetak') { st.cetakN = (st.cetakN || 0) + 1; }
  if (l === 'ttd') {
    var c = d.cek || {};
    H_JENIS.forEach(function (j) { if (t.jenis[j].n && c[j] !== true) throw new Error('Centang pemeriksaan tanda tangan ' + j); });
    hSnapshotRek(per); per.ulang = [];
    ket = 'Balita ' + t.jenis.Balita.n + ', Lansia ' + t.jenis.Lansia.n + ', Poskesdes ' + t.jenis.Poskesdes.n;
  }
  if (l === 'kw') {
    var k = d.kw || {};
    per.kw = { tgl: hTeks(k.tgl, 40), nomor: hTeks(k.nomor, 60), untuk: hTeks(k.untuk, 400), penerima: hTeks(k.penerima, 60), dari: hTeks(k.dari, 80), sumber: hTeks(k.sumber, 40), tahun: hTeks(k.tahun, 10) };
    if (!per.kw.tgl) throw new Error('Isi tanggal kwitansi');
    ket = 'Rp' + t.bruto;
  }
  if (l === 'berkas') {
    var cb = d.cek || {};
    ['kwitansi', 'rekap', 'daftar', 'sk'].forEach(function (x) { if (cb[x] !== true) throw new Error('Lengkapi pemeriksaan berkas: ' + x); });
    per.cek = cb;
  }
  if (l === 'setor') { st.setorTgl = hTeks(d.tgl, 40); }
  if (l === 'dana') {
    var jm = hInt(d.jumlah, -1); if (!(jm >= 0)) throw new Error('Isi jumlah dana yang masuk');
    st.danaJml = jm; st.danaTgl = hTeks(d.tgl, 40);
    ket = 'Rp' + jm + (jm !== t.bruto ? ' (BERBEDA dari pengajuan Rp' + t.bruto + ')' : ' (sama dengan pengajuan)');
  }
  if (l === 'serah') { st.serahTgl = hTeks(d.tgl, 40); }
  st[l] = Date.now();
  hCatat(w, per.id, H_NAMA_LANGKAH[l] + (ket ? ': ' + ket : ''), '', '');
  hSimpanPer(per);
  return per;
}
function hMundur(d, w) {
  var per = hBacaPer(d.per), st = per.st;
  if (st.selesai) throw new Error('Periode terkunci. Gunakan Buka kunci.');
  if (!hTeks(d.alasan, 200)) throw new Error('Tulis alasan');
  var akhir = null; H_LANGKAH.forEach(function (l) { if (st[l]) akhir = l; });
  if (!akhir) throw new Error('Belum ada tahap yang bisa dimundurkan');
  delete st[akhir];
  hCatat(w, per.id, 'Tahap dimundurkan: ' + H_NAMA_LANGKAH[akhir] + ' (alasan: ' + hTeks(d.alasan, 150) + ')', 'selesai', 'belum');
  hSimpanPer(per);
  return per;
}
function hBukaKunci(d, w) {
  var per = hBacaPer(d.per);
  if (!per.st.selesai) throw new Error('Periode belum terkunci');
  var harus = 'BUKA ' + per.label.toUpperCase();
  if (hTeks(d.ketik, 80).toUpperCase() !== harus) throw new Error('Ketik persis: ' + harus);
  if (!hTeks(d.alasan, 200)) throw new Error('Tulis alasan membuka kunci');
  delete per.st.selesai;
  hCatat(w, per.id, 'Kunci periode dibuka (alasan: ' + hTeks(d.alasan, 150) + ')', 'terkunci', 'terbuka');
  hSimpanPer(per);
  return per;
}

/* ---------- rekening ---------- */
function hRekDb() { var o = hBaca('honor-rekening.json', {}); return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; }
function hRekValid(x) {
  var o = { bank: hTeks(x.bank, 40), no: String(x.no || '').replace(/[\s.\-]/g, ''), pemilik: hTeks(x.pemilik, 80), nik: String(x.nik || '').replace(/\s/g, ''), aktif: x.aktif !== false };
  if (o.no && !/^\d{6,20}$/.test(o.no)) throw new Error('Nomor rekening harus 6–20 angka');
  if (o.nik && !/^\d{16}$/.test(o.nik)) throw new Error('NIK harus 16 angka');
  return o;
}
function hRekSimpan1(db, k, x, w, catat) {
  if (!/^[A-Za-z0-9|_\-]{2,140}$/.test(String(k))) throw new Error('Kunci kader tidak valid');
  var o = hRekValid(x), lama = db[k] || null;
  if (lama && lama.no && o.no !== lama.no) {
    if (catat) hCatat(w, '', 'Nomor rekening ' + hTeks(x.nama || k, 80) + ' diubah', '••••' + String(lama.no).slice(-4), '••••' + o.no.slice(-4));
  } else if (catat && (!lama || !lama.no) && o.no) hCatat(w, '', 'Rekening ' + hTeks(x.nama || k, 80) + ' diisi', '', '••••' + o.no.slice(-4));
  if (catat && lama && lama.nik && o.nik !== lama.nik) hCatat(w, '', 'NIK ' + hTeks(x.nama || k, 80) + ' diubah', '••••' + String(lama.nik).slice(-4), '••••' + o.nik.slice(-4));
  var h = (lama && Array.isArray(lama.h)) ? lama.h : [];
  if (lama && (lama.no !== o.no || lama.bank !== o.bank || lama.pemilik !== o.pemilik || lama.nik !== o.nik)) h.unshift({ t: Date.now(), bank: lama.bank, no: lama.no, pemilik: lama.pemilik, nik: lama.nik });
  o.h = h.slice(0, 20); o.t = Date.now(); o.nama = hTeks(x.nama, 80);
  db[k] = o;
}
function hRek(d, w) {
  var db = hRekDb(), lama = db[d.k];
  if (lama && lama.no && d.yakin !== true) throw new Error('Rekening ini sudah ada. Perubahan perlu konfirmasi.');
  hRekSimpan1(db, d.k, d.data || {}, w, true);
  hTulis('honor-rekening.json', db);
  return db;
}
function hRekImpor(d, w) {
  var db = hRekDb(), rows = Array.isArray(d.rows) ? d.rows : [], n = 0, ganti = 0;
  if (rows.length > 600) throw new Error('Maksimal 600 baris');
  rows.forEach(function (r) {
    var ada = db[r.k];
    if (ada && ada.no && r.no && String(r.no).replace(/\D/g, '') !== ada.no) { if (d.yakin !== true) return; ganti++; }
    hRekSimpan1(db, r.k, r, w, false); n++;
  });
  hTulis('honor-rekening.json', db);
  hCatat(w, '', 'Impor rekening dari Excel: ' + n + ' kader' + (ganti ? ', ' + ganti + ' nomor lama diganti' : ''), '', '');
  return db;
}
function hAmbilRek(d, w) {
  var per = hBacaPer(d.per);
  if (per.st.serah || per.st.selesai) throw new Error('Daftar transfer sudah diserahkan');
  if (!per.st.ttd) throw new Error('Belum ditandatangani; rekening selalu memakai data terbaru');
  hSnapshotRek(per);
  hCatat(w, per.id, 'Rekening di periode ini diperbarui dari data rekening terbaru', '', '');
  hSimpanPer(per);
  return per;
}

/* ---------- potongan ---------- */
function hPot(d, w) {
  var per = hBacaPer(d.per), st = per.st, sub = String(d.sub || '');
  if (!st.dana) throw new Error('Potongan dibuka setelah dana masuk rekening kantor dicatat');
  if (st.serah || st.selesai) throw new Error('Daftar transfer sudah diserahkan ke bendahara. Mundurkan tahap dulu.');
  if (st.pot) throw new Error('Potongan sudah ditandai selesai. Mundurkan tahap dulu.');
  per.potongan = per.potongan || [];
  if (sub === 'hapus') {
    var lama = per.potongan.filter(function (p) { return p.id === d.pid; })[0]; if (!lama) throw new Error('Potongan tidak ditemukan');
    per.potongan = per.potongan.filter(function (p) { return p.id !== d.pid; });
    hCatat(w, per.id, 'Hapus potongan ' + lama.nama + ' (' + lama.jenis + ')', 'Rp' + lama.nom, '');
    hSimpanPer(per); return per;
  }
  var p = d.pt || {}, r = per.penerima.filter(function (x) { return x.k === p.k; })[0];   // d.p = kata sandi
  if (!r || r.bayar === false) throw new Error('Kader tidak ada di daftar penerima');
  var o = { id: sub === 'ubah' ? String(d.pid || '') :   /* d.id = nomor permintaan */ ('p' + Date.now().toString(36) + Math.floor(Math.random() * 1e4)), k: r.k, nama: r.nama, jenis: hTeks(p.jenis, 60), ket: hTeks(p.ket, 300),
    nom: hInt(p.nom, -1), tujuan: p.tujuan === 'tunai' ? 'tunai' : 'transfer', ke: { nama: hTeks(p.ke && p.ke.nama, 80), bank: hTeks(p.ke && p.ke.bank, 40), no: String((p.ke && p.ke.no) || '').replace(/[\s.\-]/g, '') }, t: Date.now() };
  /* Honor diteruskan: honor singgah di rekening perantara (ke) lalu diteruskan ke penerima akhir (akhir). */
  if (p.tipe === 'teruskan') {
    o.tipe = 'teruskan';
    o.akhir = { nama: hTeks(p.akhir && p.akhir.nama, 80), bank: hTeks(p.akhir && p.akhir.bank, 40), no: String((p.akhir && p.akhir.no) || '').replace(/[\s.\-]/g, '').slice(0, 30), peng: !!(p.akhir && p.akhir.peng) };
    if (!o.akhir.nama) throw new Error('Isi nama penerima akhir');
    if (o.akhir.no && !/^\d{6,20}$/.test(o.akhir.no)) throw new Error('Nomor rekening penerima akhir harus 6–20 angka');
    if (!o.ket) o.ket = o.jenis;
    if (o.tujuan !== 'transfer') throw new Error('Honor diteruskan harus lewat rekening perantara');
  } else o.tipe = 'potong';
  if (!o.jenis) throw new Error('Isi jenis potongan');
  if (!o.ket) throw new Error('Keterangan potongan wajib diisi');
  if (!(o.nom > 0)) throw new Error('Nominal potongan harus lebih dari 0');
  if (!o.ke.nama) throw new Error('Isi nama penerima / instansi tujuan potongan');
  if (o.tujuan === 'transfer') { if (!o.ke.bank) throw new Error('Isi bank tujuan'); if (!/^\d{6,20}$/.test(o.ke.no)) throw new Error('Nomor rekening tujuan harus 6–20 angka'); }
  else o.ke.bank = o.ke.no = '';
  var lain = per.potongan.filter(function (x) { return x.k === r.k && x.id !== o.id; }).reduce(function (s, x) { return s + x.nom; }, 0);
  if (lain + o.nom > hBruto(r)) throw new Error('Total potongan Rp' + (lain + o.nom) + ' melebihi honor ' + r.nama + ' (Rp' + hBruto(r) + ')');
  if (sub === 'ubah') {
    var idx = -1; per.potongan.forEach(function (x, i) { if (x.id === o.id) idx = i; });
    if (idx < 0) throw new Error('Potongan tidak ditemukan');
    var l2 = per.potongan[idx];
    if (l2.fw) o.fw = l2.fw;
    per.potongan[idx] = o;
    hCatat(w, per.id, 'Ubah potongan ' + r.nama + ' (' + o.jenis + ': ' + o.ket + ')', 'Rp' + l2.nom + ' → ' + l2.ke.nama, 'Rp' + o.nom + ' → ' + o.ke.nama);
  } else if (sub === 'tambah') {
    per.potongan.push(o);
    hCatat(w, per.id, 'Tambah potongan ' + r.nama + ' (' + o.jenis + ': ' + o.ket + '), ' + (o.tujuan === 'tunai' ? 'tunai ke ' : 'transfer ke ') + o.ke.nama, '', 'Rp' + o.nom);
  } else throw new Error('Perintah potongan tidak dikenal');
  if (o.tujuan === 'transfer') {
    var tj = hBaca('honor-tujuan.json', []) || [];
    if (!tj.some(function (x) { return x.no === o.ke.no && x.bank === o.ke.bank; })) { tj.unshift({ nama: o.ke.nama, bank: o.ke.bank, no: o.ke.no }); hTulis('honor-tujuan.json', tj.slice(0, 50)); }
  }
  hSimpanPer(per);
  return per;
}

/* ---------- penerusan honor setelah payroll ---------- */
/* Boleh setelah daftar transfer diserahkan ke bendahara, juga saat periode sudah selesai (penerusan bisa terjadi belakangan). */
function hPotFw(d, w) { return hFwKerja(d, w, 'komputer'); }
/* Mesin penyimpan penerusan yang dipakai bersama oleh tiga jalur: komputer (Pantau), HP (halaman Bukti Penerusan), dan Telegram.
   sumber = 'komputer' | 'hp' | 'telegram'. Dari HP dan Telegram: wajib ada foto, dan baris yang sudah ditandai tidak boleh ditimpa
   (kecuali tanda lama belum punya bukti). */
var HW_SUMBER = { komputer: '', hp: ' (lewat HP)', telegram: ' (lewat Telegram)' };
function hFwKerja(d, w, sumber) {
  var per = hBacaPer(d.per), st = per.st || {}, lbl = HW_SUMBER[sumber] || '';
  if (!st.serah && !st.selesai) throw new Error('Penerusan dicatat setelah daftar transfer diserahkan ke bendahara');
  var q = (per.potongan || []).filter(function (x) { return x.id === d.pid; })[0];
  if (!q) throw new Error('Baris tidak ditemukan');
  if (q.tipe === 'potong') throw new Error('Baris ini potongan, bukan honor diteruskan');
  if (sumber !== 'komputer' && !hIsTer(q)) throw new Error('Baris ini bukan honor yang diteruskan');
  if (d.batal) {
    if (!q.fw) throw new Error('Baris ini belum ditandai diteruskan');
    if (q.fw && q.fw.bukti) { try { DriveApp.getFileById(q.fw.bukti).setTrashed(true); } catch (x) {} }
    delete q.fw;
    hCatat(w, per.id, 'Batalkan tanda diteruskan ' + q.nama + lbl, '', '');
    hSimpanPer(per); return per;
  }
  if (sumber !== 'komputer') {
    if (!d.bukti) throw new Error('Foto bukti belum dipilih');
    if (q.fw && q.fw.bukti) throw new Error('Baris ini sudah ditandai diteruskan. Batalkan dulu bila ingin menggantinya.');
  }
  var tgl = String(d.tgl || ''), nom = hInt(d.nom, -1);
  if (!/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(tgl)) throw new Error('Tanggal diteruskan tidak valid');
  if (!(nom > 0)) throw new Error('Nominal diteruskan harus lebih dari 0');
  var fw = { tgl: tgl, nom: nom, ket: hTeks(d.ket, 200), oleh: w.u, t: Date.now(), bukti: q.fw && q.fw.bukti ? q.fw.bukti : '', src: sumber };
  if (d.bukti) {
    var mime = String(d.mime || '');
    if (!/^(image\/jpeg|image\/png|application\/pdf)$/.test(mime)) throw new Error('Bukti harus foto (JPG/PNG) atau PDF');
    var bytes = Utilities.base64Decode(String(d.bukti));
    if (!bytes.length || bytes.length > 3 * 1024 * 1024) throw new Error('Ukuran bukti maksimal 3 MB');
    if (fw.bukti) { try { DriveApp.getFileById(fw.bukti).setTrashed(true); } catch (x) {} }
    var ext = mime === 'application/pdf' ? '.pdf' : mime === 'image/png' ? '.png' : '.jpg';
    var f = anak(anak(induk(), 'Bukti Penerusan Honor'), per.id).createFile(Utilities.newBlob(bytes, mime, 'Bukti ' + q.nama + ' ' + tgl + ext));
    fw.bukti = f.getId(); fw.mime = mime;
  } else if (q.fw && q.fw.mime) fw.mime = q.fw.mime;
  q.fw = fw;
  hCatat(w, per.id, 'Honor ' + q.nama + ' diteruskan ke ' + hAkhirNama(q) + ' tanggal ' + tgl + (fw.bukti ? ' (ada bukti)' : '') + lbl, '', 'Rp' + nom);
  hSimpanPer(per); return per;
}

/* ===================== Bukti penerusan dari HP dan Telegram (2 Des 2026) =====================
   Tujuan: bukti transfer yang ada di HP masuk ke baris yang benar di Setelah Payroll tanpa dipindah ke komputer.
   Dua jalur memakai satu mesin simpan (hFwKerja):
   1) Halaman HP "Bukti Penerusan" (bukti.html): akses lewat kunci sambung (bukan kata sandi admin). Kunci hanya bisa
      melihat daftar penerusan ringkas (tanpa NIK, rekening hanya 4 angka terakhir) dan menandai atau membatalkan.
   2) Bot Telegram: foto bukti dibaca (OCR Drive), dicocokkan ke baris, lalu disimpan (atau ditanyakan bila ragu). */

/* ---------- pembantu: baris honor diteruskan ---------- */
function hKetBersih(t) { return String(t == null ? '' : t).replace(/\s*\[pengganti:[^\]]*\]\s*$/i, '').trim(); }
function hKetPeng(t) { var m = String(t == null ? '' : t).match(/\[pengganti:\s*([^\]]*)\]\s*$/i); return m ? m[1].trim() : ''; }
function hIsTer(p) {
  if (p.tipe) return p.tipe === 'teruskan';
  return /^(diteruskan|ditransfer)/i.test(p.jenis || '') && /rekening|ganti/i.test(hKetBersih(p.ket));
}
function hAkhirNama(p) {
  if (p.akhir && p.akhir.nama) return String(p.akhir.nama);
  var peng = p.tipe === 'teruskan' ? (!!(p.akhir && p.akhir.peng) || /pengganti/i.test(p.jenis || '')) : (/ganti/i.test(p.ket || '') || !!hKetPeng(p.ket));
  if (peng) {
    var a = hKetPeng(p.ket);
    if (!a) { var m = hKetBersih(p.ket).match(/pengganti(?:\s+sementara)?\s*\(([^)]+)\)/i); a = m ? m[1].trim() : ''; }
    if (a) return a;
  }
  return String(p.nama || '');
}
function hTglIni(detik) { return Utilities.formatDate(detik ? new Date(detik * 1000) : new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
var HP_PROP = 'PANTAU_HP', HP_PAKAI = 'PANTAU_HP_PAKAI', HP_MAKS = 5;
var HP_ABJAD = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/* ---------- akses HP: kode sambung dan kunci ---------- */
function hpAcak(n, abjad) {
  var hex = '', s = '';
  while (hex.length < 2 * n) hex += Utilities.getUuid().replace(/-/g, '');
  for (var i = 0; i < n; i++) s += abjad.charAt(parseInt(hex.substr(i * 2, 2), 16) % abjad.length);
  return s;
}
function hpAkses() {
  try { var l = JSON.parse(PropertiesService.getScriptProperties().getProperty(HP_PROP) || '[]'); return Array.isArray(l) ? l : []; } catch (x) { return []; }
}
function hpSimpanAkses(l) { PropertiesService.getScriptProperties().setProperty(HP_PROP, JSON.stringify(l)); }
function hpBacaPakai() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(HP_PAKAI) || '{}') || {}; } catch (x) { return {}; } }
/** Kode sambung 8 huruf/angka, berlaku 10 menit, sekali pakai. jenis: 'hp' atau 'tg'. */
function hpKodeBaru(jenis) {
  var kode = hpAcak(8, HP_ABJAD);
  CacheService.getScriptCache().put('sambung_' + kode, jenis, 600);
  return kode;
}
function hpPakaiKode(kode, jenis) {
  var c = CacheService.getScriptCache(), gl = parseInt(c.get('sambung_gagal') || '0', 10) || 0;
  if (gl >= 10) { Utilities.sleep(1200); throw new Error('Terlalu banyak percobaan. Tunggu 10 menit lalu minta kode baru di Pantau.'); }
  kode = String(kode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  var v = kode.length === 8 ? c.get('sambung_' + kode) : null;
  if (!v || v !== jenis) { c.put('sambung_gagal', String(gl + 1), 600); Utilities.sleep(800); throw new Error('Kode salah atau sudah kedaluwarsa. Minta kode baru di Pantau.'); }
  c.remove('sambung_' + kode);
}
/** Tukar kode sambung dengan kunci akses HP (kunci hanya dikirim sekali; server menyimpan sidiknya saja). */
function hpTukar(kode, nama) {
  var kunci = LockService.getScriptLock(); kunci.waitLock(15000);
  try {
    if (hpAkses().length >= HP_MAKS) throw new Error('Sudah ada ' + HP_MAKS + ' HP tersambung. Putuskan salah satu di Pantau dulu.');
    hpPakaiKode(kode, 'hp');
    var l = hpAkses(), k = hpAcak(64, '0123456789abcdef'), id = hpAcak(6, HP_ABJAD);
    l.push({ id: id, h: hashSandi('hp|' + k), nama: hTeks(nama, 30) || 'HP', buat: Date.now() });
    hpSimpanAkses(l);
    return { ok: true, k: k, id: id };
  } finally { try { kunci.releaseLock(); } catch (x) {} }
}
/** Periksa kunci akses HP. Hasil {u, peran, id} atau null. Waktu pakai terakhir dicatat di properti terpisah (tidak menimpa daftar akses). */
function hpMasuk(k) {
  k = String(k || '');
  if (!/^[0-9a-f]{64}$/.test(k)) { Utilities.sleep(800); return null; }
  var h = hashSandi('hp|' + k), l = hpAkses();
  for (var i = 0; i < l.length; i++) {
    if (l[i].h === h) {
      try { var pk = hpBacaPakai(); if (!pk[l[i].id] || Date.now() - pk[l[i].id] > 600000) { pk[l[i].id] = Date.now(); PropertiesService.getScriptProperties().setProperty(HP_PAKAI, JSON.stringify(pk)); } } catch (x) {}
      return { u: 'HP ' + l[i].nama, peran: 'hp', id: l[i].id };
    }
  }
  Utilities.sleep(800); return null;
}
function hpInfo() {
  var pk = hpBacaPakai();
  return hpAkses().map(function (x) { return { id: x.id, nama: x.nama, buat: x.buat, pakai: pk[x.id] || 0 }; });
}
/** Daftar penerusan ringkas untuk HP: hanya periode yang daftar transfernya sudah diserahkan, paling banyak 3 periode terbaru. Tanpa NIK, rekening 4 angka terakhir. */
function hpDaftar() {
  var out = [], idx = hIndeks().slice(0, 6);
  for (var i = 0; i < idx.length && out.length < 3; i++) {
    var per; try { per = hBacaPer(idx[i].id); } catch (er) { continue; }
    var st = per.st || {}; if (!st.serah && !st.selesai) continue;
    var rows = (per.potongan || []).filter(hIsTer); if (!rows.length) continue;
    out.push({ id: per.id, label: per.label, rows: rows.map(function (q) {
      var r = (per.penerima || []).filter(function (x) { return x.k === q.k; })[0] || {}, a = q.akhir || {};
      return { pid: q.id, nama: q.nama, pos: r.pos || '', jenis: r.jenis || '', akhir: hAkhirNama(q), bank: a.bank || '', no4: String(a.no || '').slice(-4), nom: q.nom,
               fw: q.fw ? { tgl: q.fw.tgl, bukti: !!q.fw.bukti, src: q.fw.src || 'komputer' } : null };
    }) });
  }
  return out;
}
function hpGet(p) {
  var op = String(p.op || '');
  if (op === 'tukar') return hpTukar(p.kode, p.nama);
  var w = hpMasuk(p.k);
  if (!w) return { ok: false, login: false, pesan: 'Akses HP tidak berlaku. Sambungkan lagi dari Pantau (Honor, HP dan Telegram).' };
  if (op === 'daftar') return { ok: true, nama: w.u, pers: hpDaftar(), hari: hTglIni() };
  return { ok: false, pesan: 'Perintah tidak dikenal' };
}
function hpPost(d) {
  var w = hpMasuk(d.k);
  if (!w) throw new Error('Akses HP tidak berlaku. Sambungkan lagi dari Pantau (Honor, HP dan Telegram).');
  var op = String(d.op || '');
  if (op === 'simpan') { d.batal = 0; hFwKerja(d, w, 'hp'); }
  else if (op === 'batal') { d.batal = 1; hFwKerja(d, w, 'hp'); }
  else throw new Error('Perintah tidak dikenal');
  return simpanHasil({ ok: true, pers: hpDaftar() }, 'a');
}

/* ---------- Telegram: pembaca bukti (OCR), pencocokan, balasan ---------- */
function tgProp(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function tgSetProp(k, v) { var p = PropertiesService.getScriptProperties(); if (v === '' || v == null) p.deleteProperty(k); else p.setProperty(k, String(v)); }
/** Panggil Bot API. Kunci bot tidak boleh ikut ke pesan galat. */
function tgPanggil(metode, muatan, kunciBot) {
  var tok = kunciBot || tgProp('TG_TOKEN');
  if (!tok) throw new Error('Kunci bot belum diisi di Pantau');
  var res, j = null;
  try {
    res = UrlFetchApp.fetch('https://api.telegram.org/bot' + tok + '/' + metode, { method: 'post', contentType: 'application/json', payload: JSON.stringify(muatan || {}), muteHttpExceptions: true });
    try { j = JSON.parse(res.getContentText()); } catch (x) { j = null; }
  } catch (er) { throw new Error('Telegram tidak terhubung: ' + String(er.message || er).split(tok).join('***')); }
  if (!j || !j.ok) throw new Error('Telegram: ' + String((j && j.description) || 'tidak menjawab').split(tok).join('***'));
  return j.result;
}
function tgUnduh(fileId) {
  var tok = tgProp('TG_TOKEN'), fi = tgPanggil('getFile', { file_id: fileId });
  if (!fi || !fi.file_path) throw new Error('Foto tidak bisa diambil dari Telegram');
  var res;
  try { res = UrlFetchApp.fetch('https://api.telegram.org/file/bot' + tok + '/' + fi.file_path, { muteHttpExceptions: true }); }
  catch (er) { throw new Error('Foto tidak bisa diunduh: ' + String(er.message || er).split(tok).join('***')); }
  if (res.getResponseCode() !== 200) throw new Error('Foto tidak bisa diunduh dari Telegram');
  return res.getBlob();
}
/** Baca tulisan pada gambar memakai OCR Google Drive: gambar diubah sementara menjadi dokumen lalu dihapus. Perlu layanan Drive API (Layanan di Apps Script). */
function tgBaca(blob) {
  if (typeof Drive === 'undefined') throw new Error('Layanan Drive API belum ditambahkan di Apps Script (menu Layanan, tambah Drive API).');
  var id = '';
  try {
    var f;
    if (Drive.Files && typeof Drive.Files.create === 'function') f = Drive.Files.create({ name: 'bukti-sementara', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'id' });
    else f = Drive.Files.insert({ title: 'bukti-sementara' }, blob, { ocr: true, ocrLanguage: 'id' });
    id = f.id;
    return DocumentApp.openById(id).getBody().getText();
  } finally { if (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (x) {} } }
}
function tgNorm(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); }
function tgAngka(teks) {
  var a = [], m, re = /(\d{1,3}(?:[.,]\d{3})+|\d{4,})/g, t = String(teks == null ? '' : teks);
  while ((m = re.exec(t))) { var n = parseInt(m[1].replace(/[.,]/g, ''), 10); if (n > 0) a.push(n); }
  return a;
}
function tgJarak1(a, b) {   // true bila selisih paling banyak 1 huruf (ganti, tambah, atau kurang)
  if (a === b) return true; var la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  var i = 0, j = 0, beda = 0;
  while (i < la && j < lb) {
    if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
    if (++beda > 1) return false;
    if (la === lb) { i++; j++; } else if (la > lb) i++; else j++;
  }
  return beda + (la - i) + (lb - j) <= 1;
}
/** Skor nama 0..1: bagian nama (minimal 3 huruf) yang ditemukan sebagai kata utuh di teks bukti (boleh beda 1 huruf bila panjang 5+). */
function tgSkorNama(nama, kata) {
  var tok = tgNorm(nama).split(' ').filter(function (x) { return x.length >= 3; });
  if (!tok.length) return 0;
  var ada = 0;
  tok.forEach(function (t) { for (var i = 0; i < kata.length; i++) { var w = kata[i]; if (w === t || (t.length >= 5 && w.length >= 5 && tgJarak1(t, w))) { ada++; return; } } });
  return ada / tok.length;
}
var TG_BLN = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MEI: 5, MAY: 5, JUN: 6, JUL: 7, AGU: 8, AGT: 8, AUG: 8, SEP: 9, OKT: 10, OCT: 10, NOV: 11, DES: 12, DEC: 12 };
/** Tanggal pada bukti (mis. "28 Nov 2026") bila masuk akal (tidak di masa depan, tidak lebih dari 90 hari lalu), selain itu ''. */
function tgTanggal(teks, hari) {
  var m = /(\d{1,2})\s*(JAN|FEB|MAR|APR|MEI|MAY|JUN|JUL|AGU|AGT|AUG|SEP|OKT|OCT|NOV|DES|DEC)[A-Z]*\.?\s*(20\d\d)/.exec(String(teks || '').toUpperCase());
  if (!m) return '';
  var d = parseInt(m[1], 10), b = TG_BLN[m[2]], y = parseInt(m[3], 10);
  if (!(d >= 1 && d <= 31)) return '';
  var iso = y + '-' + (b < 10 ? '0' : '') + b + '-' + (d < 10 ? '0' : '') + d;
  var t = new Date(iso + 'T00:00:00Z').getTime(), h = new Date(hari + 'T00:00:00Z').getTime();
  if (isNaN(t) || t > h || h - t > 90 * 86400000) return '';
  return iso;
}
/** Semua baris honor diteruskan yang menunggu bukti, dari periode yang daftar transfernya sudah diserahkan. */
function tgKandidat() {
  var out = [], idx = hIndeks().slice(0, 6);
  idx.forEach(function (x) {
    var per; try { per = hBacaPer(x.id); } catch (er) { return; }
    var st = per.st || {}; if (!st.serah && !st.selesai) return;
    (per.potongan || []).forEach(function (q) { if (hIsTer(q) && !q.fw) out.push({ per: per.id, label: per.label, pid: q.id, nama: q.nama, akhir: hAkhirNama(q), nom: q.nom }); });
  });
  return out;
}
/** Cocokkan teks bukti dengan baris yang menunggu. status: 'pasti' (satu baris, jumlah dan nama cocok), 'ragu' (beberapa pilihan), 'tidak'. */
function tgCocokkan(teks, kand) {
  var kata = tgNorm(teks).split(' '), angka = tgAngka(teks);
  var l = kand.map(function (k) { return { k: k, nomOk: angka.indexOf(k.nom) >= 0, skor: tgSkorNama(k.akhir, kata) }; });
  var layak = l.filter(function (x) { return x.skor >= 0.5 || (x.nomOk && x.skor > 0); });
  if (!layak.length) { var nm = l.filter(function (x) { return x.nomOk; }); if (nm.length && nm.length <= 2) layak = nm; }
  layak.sort(function (a, b) { return (b.nomOk - a.nomOk) || (b.skor - a.skor); });
  var kuat = layak.filter(function (x) { return x.nomOk && x.skor === 1; });
  if (kuat.length === 1) return { status: 'pasti', daftar: [kuat[0].k] };
  if (!layak.length) return { status: 'tidak', daftar: [] };
  return { status: 'ragu', daftar: layak.slice(0, 4).map(function (x) { return x.k; }) };
}
function tgRp(n) { return 'Rp' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function tgKirim(chat, teks, balasKe, tombol) {
  var m = { chat_id: chat, text: String(teks).slice(0, 3500), allow_sending_without_reply: true };
  if (balasKe) m.reply_to_message_id = balasKe;
  if (tombol && tombol.length) m.reply_markup = { inline_keyboard: tombol };
  return tgPanggil('sendMessage', m);
}
function tgUbah(chat, msgId, teks, tombol) {
  var m = { chat_id: chat, message_id: msgId, text: String(teks).slice(0, 3500), reply_markup: { inline_keyboard: tombol || [] } };
  try { tgPanggil('editMessageText', m); } catch (x) { tgKirim(chat, teks, 0, tombol); }
}
function tgGalat(er) { try { CacheService.getScriptCache().put('tg_galat', Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM HH:mm') + ' ' + String(er && er.message || er).slice(0, 200), 86400); } catch (x) {} }
/** Simpan satu bukti Telegram ke satu baris lewat mesin bersama. Dipanggil di luar doPost, jadi antrean tulis dan kunci diurus di sini. */
function tgSimpanBaris(kand, blob, tgl) {
  var kunci = LockService.getScriptLock(); kunci.waitLock(30000);
  try {
    ANTRI = {}; ANTRI_URUT = [];
    var d = { per: kand.per, pid: kand.pid, tgl: tgl, nom: kand.nom, ket: '', bukti: Utilities.base64Encode(blob.getBytes()), mime: blob.getContentType() || 'image/jpeg' };
    try { hFwKerja(d, { u: 'Telegram', peran: 'tg' }, 'telegram'); kirimAntri(); }
    catch (er) { batalAntri(); throw er; }
  } finally { try { kunci.releaseLock(); } catch (x) {} }
}
function tgBatalBaris(per, pid) {
  var kunci = LockService.getScriptLock(); kunci.waitLock(30000);
  try {
    ANTRI = {}; ANTRI_URUT = [];
    try { hFwKerja({ per: per, pid: pid, batal: 1 }, { u: 'Telegram', peran: 'tg' }, 'telegram'); kirimAntri(); }
    catch (er) { batalAntri(); throw er; }
  } finally { try { kunci.releaseLock(); } catch (x) {} }
}
function tgKonteks(chat, mid) { try { return JSON.parse(CacheService.getScriptCache().get('tg_k_' + chat + '_' + mid) || 'null'); } catch (x) { return null; } }
function tgSimpanKonteks(chat, mid, o) { CacheService.getScriptCache().put('tg_k_' + chat + '_' + mid, JSON.stringify(o), 21600); }
function tgRingkasBaris(k) { return k.nama + ' (untuk ' + k.akhir + '), ' + tgRp(k.nom) + ', ' + k.label; }
var TG_BANTUAN = 'Kirim foto bukti transfer (dari SeaBank: Bagikan, lalu pilih bot ini). Saya baca nama dan jumlahnya, lalu mencocokkan dengan honor yang menunggu bukti.\n\n/sisa: daftar yang belum ada bukti\n/coba: lihat atau ubah mode coba (/coba mati, /coba hidup)';
function tgFoto(m, f) {
  var chat = String(m.chat.id), mid = m.message_id;
  if (f.size && f.size > 3 * 1048576) { tgKirim(chat, 'Foto terlalu besar. Kirim sebagai foto biasa (jangan sebagai berkas), maksimal 3 MB.', mid); return; }
  var kand = tgKandidat();
  if (!kand.length) { tgKirim(chat, 'Tidak ada honor yang menunggu bukti. Pastikan daftar transfer sudah ditandai diserahkan ke bendahara di Pantau.', mid); return; }
  var blob = tgUnduh(f.file_id), mime = f.mime || 'image/jpeg';
  blob.setContentType(mime);
  var teks = tgBaca(blob), hari = hTglIni(), tgl = tgTanggal(teks, hari) || hTglIni(m.date);
  var h = tgCocokkan(teks, kand), coba = tgProp('TG_COBA') !== '0';
  tgSimpanKonteks(chat, mid, { fid: f.file_id, mime: mime, tgl: tgl, c: h.daftar.map(function (k) { return [k.per, k.pid, k.nom]; }) });
  if (h.status === 'tidak') { tgKirim(chat, 'Tidak cocok dengan honor mana pun yang menunggu bukti. Foto tidak disimpan. Periksa jumlah dan nama penerima, lalu kirim foto yang lebih jelas atau pakai halaman Bukti Penerusan di HP.', mid); return; }
  if (h.status === 'pasti') {
    var k = h.daftar[0];
    if (coba) { tgKirim(chat, 'MODE COBA (belum disimpan). Bukti ini cocok dengan: ' + tgRingkasBaris(k) + ', tanggal ' + tgl + '.\nBila sudah yakin bot benar, kirim /coba mati.', mid); return; }
    tgSimpanBaris(k, blob, tgl);
    var kc = { per: k.per, pid: k.pid }; CacheService.getScriptCache().put('tg_s_' + chat + '_' + mid, JSON.stringify(kc), 21600);
    tgKirim(chat, 'Tersimpan: ' + tgRingkasBaris(k) + ', tanggal ' + tgl + '. Sisa yang belum ada bukti: ' + (kand.length - 1) + '.', mid, [[{ text: 'Batalkan', callback_data: 'x:' + mid }]]);
    return;
  }
  var baris = h.daftar.map(function (k, i) { return (i + 1) + '. ' + tgRingkasBaris(k); }).join('\n');
  if (coba) { tgKirim(chat, 'MODE COBA (belum disimpan). Saya ragu, calon baris:\n' + baris, mid); return; }
  var tb = h.daftar.map(function (k, i) { return [{ text: (i + 1) + '. ' + k.nama + ' > ' + k.akhir, callback_data: 'p:' + mid + ':' + i }]; });
  tb.push([{ text: 'Bukan salah satunya', callback_data: 'n:' + mid }]);
  tgKirim(chat, 'Saya ragu. Bukti ini untuk baris yang mana?\n' + baris, mid, tb);
}
function tgTombol(cq) {
  var admin = tgProp('TG_ADMIN'), dari = cq.from && String(cq.from.id);
  try { tgPanggil('answerCallbackQuery', { callback_query_id: cq.id }); } catch (x) {}
  if (!admin || dari !== admin || !cq.message) return;
  var chat = String(cq.message.chat.id), edit = cq.message.message_id, p = String(cq.data || '').split(':');
  if (p[0] === 'x') {
    var s; try { s = JSON.parse(CacheService.getScriptCache().get('tg_s_' + chat + '_' + p[1]) || 'null'); } catch (x2) { s = null; }
    if (!s) { tgUbah(chat, edit, 'Pilihan ini sudah kedaluwarsa. Batalkan lewat Pantau.', []); return; }
    tgBatalBaris(s.per, s.pid); tgUbah(chat, edit, 'Dibatalkan. Bukti dihapus dan baris kembali ke "Belum diteruskan".', []); return;
  }
  var ctx = tgKonteks(chat, p[1]);
  if (!ctx) { tgUbah(chat, edit, 'Pilihan ini sudah kedaluwarsa. Kirim fotonya lagi.', []); return; }
  if (p[0] === 'n') { tgUbah(chat, edit, 'Baik, foto tidak disimpan.', []); return; }
  if (p[0] === 'p') {
    var c = ctx.c[parseInt(p[2], 10)]; if (!c) return;
    var kand = tgKandidat().filter(function (k) { return k.per === c[0] && k.pid === c[1]; })[0];
    if (!kand) { tgUbah(chat, edit, 'Baris itu sudah tidak menunggu bukti (mungkin sudah ditandai).', []); return; }
    var blob = tgUnduh(ctx.fid); blob.setContentType(ctx.mime || 'image/jpeg');
    tgSimpanBaris(kand, blob, ctx.tgl);
    CacheService.getScriptCache().put('tg_s_' + chat + '_' + p[1], JSON.stringify({ per: kand.per, pid: kand.pid }), 21600);
    tgUbah(chat, edit, 'Tersimpan: ' + tgRingkasBaris(kand) + ', tanggal ' + ctx.tgl + '.', [[{ text: 'Batalkan', callback_data: 'x:' + p[1] }]]);
  }
}
function tgSisa(chat) {
  var k = tgKandidat();
  tgKirim(chat, k.length ? 'Belum ada bukti (' + k.length + '):\n' + k.map(function (x, i) { return (i + 1) + '. ' + tgRingkasBaris(x); }).join('\n') : 'Semua honor yang diteruskan sudah ada buktinya.');
}
function tgSambung(chat, dari, kode, from) {
  try { hpPakaiKode(kode, 'tg'); } catch (er) { tgKirim(chat, String(er.message || er)); return; }
  tgSetProp('TG_ADMIN', dari); tgSetProp('TG_ADMIN_NAMA', hTeks((from && (from.first_name || from.username)) || '', 40));
  tgKirim(chat, 'Tersambung. Mulai sekarang hanya akun ini yang saya layani.\n\nSaya masih dalam MODE COBA: setiap foto saya baca dan saya beri tahu cocok dengan baris mana, tetapi belum disimpan. Setelah beberapa kali terbukti benar, kirim /coba mati.\n\n' + TG_BANTUAN);
}
function tgProses(u) {
  var c = CacheService.getScriptCache(), uid = String(u.update_id || '');
  var kunci = LockService.getScriptLock(); kunci.waitLock(30000);
  try { if (!uid || c.get('tg_u_' + uid)) return; c.put('tg_u_' + uid, '1', 21600); } finally { try { kunci.releaseLock(); } catch (x) {} }
  if (u.callback_query) { tgTombol(u.callback_query); return; }
  var m = u.message; if (!m || !m.chat || m.chat.type !== 'private' || !m.from) return;
  var chat = String(m.chat.id), dari = String(m.from.id), teks = String(m.text || '').trim(), admin = tgProp('TG_ADMIN');
  var sm = /^\/(?:start|sambung)(?:@\w+)?\s+([A-Za-z0-9]{8})\s*$/.exec(teks);
  if (sm) { tgSambung(chat, dari, sm[1], m.from); return; }
  if (!admin || dari !== admin) return;   // orang lain: diabaikan tanpa jawaban
  if (/^\/sisa\b/.test(teks)) { tgSisa(chat); return; }
  var cb = /^\/coba(?:@\w+)?\s*(mati|hidup)?\s*$/i.exec(teks);
  if (cb) {
    if (cb[1]) { tgSetProp('TG_COBA', /mati/i.test(cb[1]) ? '0' : '1'); }
    tgKirim(chat, tgProp('TG_COBA') !== '0' ? 'Mode coba HIDUP: bukti dibaca dan dicocokkan, tetapi belum disimpan.' : 'Mode coba MATI: bukti yang cocok langsung disimpan (ada tombol Batalkan).'); return;
  }
  if (/^\/(bantuan|help|start)\b/.test(teks)) { tgKirim(chat, TG_BANTUAN); return; }
  var f = null;
  if (m.photo && m.photo.length) { var ft = m.photo[m.photo.length - 1]; f = { file_id: ft.file_id, size: ft.file_size || 0, mime: 'image/jpeg' }; }
  else if (m.document && /^image\/(jpeg|png)$/.test(m.document.mime_type || '')) f = { file_id: m.document.file_id, size: m.document.file_size || 0, mime: m.document.mime_type };
  if (!f) { tgKirim(chat, TG_BANTUAN, m.message_id); return; }
  tgFoto(m, f);
}
/** Pintu masuk Telegram (dipanggil dari doPost sebelum apa pun). Selalu menjawab "OK" supaya Telegram tidak mengulang kiriman; galat dicatat dan diberitahukan ke pemilik bot. */
function tgTerima(e) {
  MODE_TES = false; TES_AKHIR = false; AS_USER = ''; ID_AKTIF = ''; TOKEN_BALAS = ''; T_MULAI = 0; T_KUNCI = 0; VIA_F = false; ANTRI = null; ANTRI_URUT = [];
  var ok = HtmlService.createHtmlOutput('OK'), rhs = tgProp('TG_RAHASIA');
  if (!rhs || String(e.parameter && e.parameter.tg || '') !== rhs) return ok;
  var u = null, chat = '';
  try {
    u = JSON.parse(e.postData.contents);
    chat = String((u.message && u.message.chat && u.message.chat.id) || (u.callback_query && u.callback_query.message && u.callback_query.message.chat.id) || '');
    tgProses(u);
  } catch (er) {
    tgGalat(er);
    try { if (chat && chat === tgProp('TG_ADMIN')) tgKirim(chat, 'Galat: ' + String(er.message || er).slice(0, 300) + '\nKirim fotonya lagi, atau pakai halaman Bukti Penerusan di HP.'); } catch (x) {}
  }
  return ok;
}

/* ---------- pengaturan dari Pantau (admin utama) ---------- */
function tgInfo() {
  return { token: !!tgProp('TG_TOKEN'), bot: tgProp('TG_BOT'), tersambung: !!tgProp('TG_ADMIN'), nama: tgProp('TG_ADMIN_NAMA'), coba: tgProp('TG_COBA') !== '0', galat: (function () { try { return CacheService.getScriptCache().get('tg_galat') || ''; } catch (x) { return ''; } })() };
}
function tgSimpanKunci(tok) {
  tok = String(tok || '').trim();
  if (!/^\d{6,12}:[A-Za-z0-9_-]{30,60}$/.test(tok)) throw new Error('Kunci bot tidak sesuai bentuknya. Salin utuh dari BotFather.');
  var me = tgPanggil('getMe', {}, tok);
  tgSetProp('TG_TOKEN', tok); tgSetProp('TG_BOT', me.username || '');
  tgSetProp('TG_RAHASIA', hpAcak(32, 'abcdefghijklmnopqrstuvwxyz0123456789'));   // kunci baru = kata rahasia alamat baru, pasang ulang bot
  tgSetProp('TG_ADMIN', ''); tgSetProp('TG_ADMIN_NAMA', ''); tgSetProp('TG_COBA', '1');
  return { bot: me.username || '' };
}
function tgAlamat(urlKlien) {
  var u = String(urlKlien || '');
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u)) u = ScriptApp.getService().getUrl();
  if (!/\/exec$/.test(u)) throw new Error('Alamat aplikasi belum bisa dipastikan. Terapkan (Deploy) versi baru di Apps Script lalu coba lagi.');
  return u + '?tg=' + tgProp('TG_RAHASIA');
}
function tgPasang(urlKlien) {
  if (!tgProp('TG_TOKEN')) throw new Error('Isi kunci bot dulu');
  tgPanggil('setWebhook', { url: tgAlamat(urlKlien), max_connections: 1, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  return { ok: true };
}
function tgCek(urlKlien) {
  if (!tgProp('TG_TOKEN')) return { ada: false };
  var wi = tgPanggil('getWebhookInfo', {}), harus = tgAlamat(urlKlien), host = '';
  try { host = String(wi.url || '').split('/')[2] || ''; } catch (x) {}
  return { ada: true, terpasang: !!wi.url, cocok: wi.url === harus, host: host, tertunda: wi.pending_update_count || 0, galatTerakhir: String(wi.last_error_message || '').slice(0, 200) };
}

/** Jalankan SEKALI dari editor Apps Script (pilih izinkanBotTelegram, lalu Jalankan) untuk memberi izin membaca tulisan pada gambar bukti. */
function izinkanBotTelegram() {
  if (typeof Drive === 'undefined') throw new Error('Tambahkan layanan Drive API dulu (menu Layanan di sisi kiri, tombol +, pilih Drive API).');
  var dok = DocumentApp.create('tes-izin-bot'); DriveApp.getFileById(dok.getId()).setTrashed(true);
  Logger.log('Izin sudah diberikan. Layanan Drive API versi ' + (Drive.Files && typeof Drive.Files.create === 'function' ? 'v3' : 'v2') + ' siap dipakai.');
}

/* ---------- pintu masuk ---------- */
function honorGet(p) {
  var w = hUtama(p.u, p.p), op = String(p.op || 'muat');
  if (op === 'muat') {
    var cfg = hCfg(), out = { ok: true, hv: 3, cfg: cfg, daftar: hIndeks(), rek: hRekDb(), tujuan: hBaca('honor-tujuan.json', []) || [], sk: bacaPengaturan(PANTAU_USER, true).sk || {} };
    try { out.calon = hCalon(cfg); } catch (x) { out.calon = []; out.calonPesan = String(x.message || x); }
    if (p.per) { try { out.per = hBacaPer(p.per); } catch (x) { out.per = null; } }
    else if (out.daftar.length) { try { out.per = hBacaPer(out.daftar[0].id); } catch (x) { out.per = null; } }
    return out;
  }
  if (op === 'rekapan') {
    /* Rekap tahunan: semua periode honor yang bulannya bersinggungan dengan rentang dari..sampai (YYYY-MM). Hanya baca. */
    var dr = String(p.dari || ''), sp = String(p.sampai || ''), RX = /^20\d\d-(0[1-9]|1[0-2])$/;
    if (!RX.test(dr) || !RX.test(sp) || dr > sp) return { ok: false, pesan: 'Rentang bulan tidak valid' };
    var rdb = hRekDb(), pers = [];
    hIndeks().forEach(function (x) {
      var bl = x.bulan || []; if (!bl.length || bl[bl.length - 1] < dr || bl[0] > sp) return;
      var per; try { per = hBacaPer(x.id); } catch (er) { return; }
      var s1 = per.st || {};
      pers.push({
        id: per.id, label: per.label, bulan: per.bulan, nominal: per.nominal, kunci: !!s1.selesai, danaTgl: s1.danaTgl || '', danaJml: s1.danaJml || 0, serahTgl: s1.serahTgl || '',
        penerima: per.penerima.map(function (r) { var rk = r.rek || rdb[r.k] || {}; return { k: r.k, nama: r.nama, pos: r.pos, kel: r.kel, jenis: r.jenis, nominal: r.nominal, bulan: r.bulan, bayar: r.bayar !== false, alasan: r.alasan || '', no: rk.no || '', nik: rk.nik || '' }; }),
        potongan: (per.potongan || []).map(function (q) { return { k: q.k, nom: q.nom, jenis: q.jenis || '', ket: q.ket || '', tujuan: q.tujuan || '', tipe: q.tipe || '', ke: q.ke && q.ke.nama ? q.ke.nama : '' }; })
      });
    });
    pers.sort(function (m, n) { return m.id < n.id ? -1 : 1; });
    return { ok: true, pers: pers };
  }
  if (op === 'riwayat') {
    var l = (hBaca('honor-riwayat.json', []) || []).concat(hBaca('honor-riwayat-arsip.json', []) || []);
    if (p.per) l = l.filter(function (x) { return x.per === p.per || !x.per; });
    return { ok: true, riwayat: l.slice(0, 1000).map(function (x) { return { w: hWaktu(x.t), u: x.u, per: x.per, a: x.a, l: x.l, b: x.b }; }) };
  }
  if (op === 'bukti') {
    var pb = hBacaPer(p.per), qb = (pb.potongan || []).filter(function (x) { return x.id === p.pid; })[0];
    if (!qb || !qb.fw || !qb.fw.bukti) return { ok: false, pesan: 'Bukti tidak ditemukan' };
    var fb = DriveApp.getFileById(qb.fw.bukti);
    return { ok: true, mime: qb.fw.mime || fb.getMimeType(), b64: Utilities.base64Encode(fb.getBlob().getBytes()) };
  }
  if (op === 'hpinfo') return { ok: true, hp: hpInfo(), tg: tgInfo() };
  if (op === 'tgcek') { try { return { ok: true, cek: tgCek(p.url) }; } catch (er) { return { ok: false, pesan: String(er.message || er) }; } }
  if (op === 'sk') {
    var s = (bacaPengaturan(PANTAU_USER, true).sk || {})[String(p.jenis || '')];
    if (!s || !s.id) return { ok: false, pesan: 'SK ' + p.jenis + ' belum diunggah' };
    return { ok: true, b64: Utilities.base64Encode(DriveApp.getFileById(s.id).getBlob().getBytes()) };
  }
  return { ok: false, pesan: 'Perintah tidak dikenal' };
}
function honorPost(d) {
  var w = hUtama(d.u, d.p), op = String(d.op || ''), r = { ok: true };
  if (op === 'pengaturan') r.cfg = hSimpanCfg(d, w);
  else if (op === 'buat') r.per = hBuat(d, w);
  else if (op === 'hapus') hHapusPer(d, w);
  else if (op === 'hapuspermanen') hHapusPermanen(d, w);
  else if (op === 'baris') r.per = hBaris(d, w);
  else if (op === 'tambah') r.per = hTambah(d, w);
  else if (op === 'segarkan') r.per = hSegarkan(d, w);
  else if (op === 'langkah') r.per = hLangkah(d, w);
  else if (op === 'mundur') r.per = hMundur(d, w);
  else if (op === 'bukakunci') r.per = hBukaKunci(d, w);
  else if (op === 'rek') { var db1 = hRek(d, w); r.k = d.k; r.rek1 = db1[d.k]; }
  else if (op === 'rekimpor') { var db2 = hRekImpor(d, w); r.n = Object.keys(db2).length; }
  else if (op === 'ambilrek') r.per = hAmbilRek(d, w);
  else if (op === 'pot') r.per = hPot(d, w);
  else if (op === 'potfw') r.per = hPotFw(d, w);
  else if (op === 'hpkode') { r.kode = hpKodeBaru('hp'); r.hp = hpInfo(); }
  else if (op === 'hpcabut') { hpSimpanAkses(hpAkses().filter(function (x) { return x.id !== String(d.hid || ''); })); hCatat(w, '', 'Putuskan akses HP', '', ''); r.hp = hpInfo(); }
  else if (op === 'tgkunci') { tgSimpanKunci(d.kunci); hCatat(w, '', 'Kunci bot Telegram diisi (pasang ulang bot)', '', ''); r.tg = tgInfo(); }
  else if (op === 'tgkode') { if (!tgProp('TG_TOKEN')) throw new Error('Isi kunci bot dulu'); r.kode = hpKodeBaru('tg'); r.bot = tgProp('TG_BOT'); r.tg = tgInfo(); }
  else if (op === 'tgpasang') { tgPasang(d.url); hCatat(w, '', 'Bot Telegram dipasang', '', ''); r.tg = tgInfo(); }
  else if (op === 'tgcoba') { tgSetProp('TG_COBA', d.hidup ? '1' : '0'); hCatat(w, '', 'Mode coba bot Telegram ' + (d.hidup ? 'hidup' : 'mati'), '', ''); r.tg = tgInfo(); }
  else if (op === 'tgputus') { tgSetProp('TG_ADMIN', ''); tgSetProp('TG_ADMIN_NAMA', ''); hCatat(w, '', 'Akun Telegram diputus', '', ''); r.tg = tgInfo(); }
  else throw new Error('Perintah honor tidak dikenal');
  r.daftar = hIndeks();
  return simpanHasil(r, 'a');
}
