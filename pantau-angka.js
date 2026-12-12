/* Angka bergulir di Beranda Pantau (20261212a).
   HP dan tablet (lebar layar sampai 1024 px): angka menghitung naik.
   Komputer (lebih dari 1024 px): tiap digit bergulir seperti odometer.
   Animasi hanya berjalan saat angka pertama kali muncul atau saat nilainya berubah;
   pindah tab atau mengetuk kartu tidak memutar ulang. Perangkat yang menyalakan
   "Kurangi Gerakan" langsung mendapat angka akhir tanpa animasi.
   Berkas ini hanya mengubah tampilan: tidak menyentuh data, Apps Script, maupun Sheets. */
(function () {
  'use strict';
  if (!window.MutationObserver || !window.requestAnimationFrame) return;

  /* Angka yang dianimasikan: kartu ringkasan kelurahan, panel admin kecamatan, panel kemajuan (gaya baru) */
  var SEL = ['.nums .num > b', '.dk .dkn > b', '.dk .dkr > em', '.kem .kb > b', '.kem .kp', '.kem .kl > b'];
  var DUR = 800, DUR_ODO = 900, JEDA = 60;
  var mqHp = matchMedia('(max-width: 1024px)');
  var mqDiam = matchMedia('(prefers-reduced-motion: reduce)');
  var simpan = {};

  var st = document.createElement('style');
  st.textContent = SEL.join(',') + '{font-variant-numeric:tabular-nums}' +
    '.ang-od{display:inline-flex;overflow:hidden;height:1em;line-height:1em;vertical-align:baseline}' +
    '.ang-od>span{display:flex;flex-direction:column;transition:transform ' + DUR_ODO + 'ms cubic-bezier(.2,.8,.2,1)}' +
    '.ang-od i{font-style:normal;height:1em;line-height:1em}';
  document.head.appendChild(st);

  function baca(el) {
    var m = /^\s*(\d+)(%?)\s*$/.exec(el.textContent);
    return m ? { n: +m[1], suf: m[2] } : null;
  }
  function kunci(el, i, j) {
    var t = el.closest('[data-tab]');
    return i + ':' + (t ? t.getAttribute('data-tab') : j);
  }

  /* A: menghitung naik, melambat di akhir */
  function hitung(el, dari, ke, suf) {
    var t0 = performance.now();
    el._ang = 1;
    function f(t) {
      if (!el.isConnected) { el._ang = 0; return; }
      var p = Math.min(1, (t - t0) / DUR), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(dari + (ke - dari) * e) + suf;
      if (p < 1) requestAnimationFrame(f); else { el._ang = 0; el._nilai = el.textContent; }
    }
    requestAnimationFrame(f);
  }

  /* B: odometer, hanya digit yang berubah yang bergerak */
  function odometer(el, dari, ke, suf) {
    var s = String(ke), a = String(dari);
    while (a.length < s.length) a = '0' + a;
    a = a.slice(-s.length);
    var kol = '';
    for (var n = 0; n < 10; n++) kol += '<i>' + n + '</i>';
    var h = '<span class="ang-od" aria-hidden="true">';
    for (var k = 0; k < s.length; k++) h += '<span data-d="' + s[k] + '" style="transform:translateY(-' + a[k] + 'em)">' + kol + '</span>';
    el._ang = 1;
    el.innerHTML = h + '</span>' + suf;
    var cs = el.querySelectorAll('.ang-od>span');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        for (var j = 0; j < cs.length; j++) {
          cs[j].style.transitionDelay = (j * JEDA) + 'ms';
          cs[j].style.transform = 'translateY(-' + cs[j].getAttribute('data-d') + 'em)';
        }
      });
    });
    /* setelah berhenti, kembalikan menjadi teks biasa */
    setTimeout(function () {
      if (el.isConnected) el.textContent = s + suf;
      el._ang = 0; el._nilai = s + suf;
    }, DUR_ODO + JEDA * s.length + 50);
  }

  function periksa() {
    for (var i = 0; i < SEL.length; i++) {
      var els = document.querySelectorAll(SEL[i]);
      for (var j = 0; j < els.length; j++) {
        var el = els[j];
        if (el._ang || el._nilai === el.textContent) continue;
        var v = baca(el);
        el._nilai = el.textContent;
        if (!v) continue; /* masih memuat ("…") atau bukan angka */
        var k = kunci(el, i, j), lama = simpan[k];
        simpan[k] = v.n;
        if (lama === v.n || mqDiam.matches) continue;
        var dari = lama === undefined ? 0 : lama;
        if (mqHp.matches) hitung(el, dari, v.n, v.suf); else odometer(el, dari, v.n, v.suf);
      }
    }
  }

  var antre = false;
  new MutationObserver(function () {
    if (antre) return;
    antre = true;
    requestAnimationFrame(function () { antre = false; periksa(); });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  periksa();
})();
