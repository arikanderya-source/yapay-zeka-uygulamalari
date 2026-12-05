// Hareket kaydı modülü (yapay-zeka-uygulamalari projesinden eklendi)
// - snake.js her kabul edilen yön değişikliğinde SNAKE.onHareket(...) çağırır
// - Hareketler sunucudaki SQL API'sine yazılır (sunucu.py / sunucu.ps1)
// - Oyun bitince ya da sayfa kapanınca hareketler SQL'den okunup alttaki panelde gösterilir
(function () {
  "use strict";

  const YON = { 0: "yukari", 1: "sag", 2: "asagi", 3: "sol" };   // snake.js: MOVE_UP=0, RIGHT=1, DOWN=2, LEFT=3
  const YON_ADI = { yukari: "Yukarı", asagi: "Aşağı", sol: "Sol", sag: "Sağ" };

  let oturumPromise = null;   // aktif oyunun SQL oturum Id'si (Promise)
  let aktifOturumId = null;   // sayfa kapanırken beklemeden kullanmak için
  let sira = 0;
  let uzunluk = 1;

  // init.js ekran butonlarında bunu geçici olarak "Ekran butonu" yapar
  window.HAREKET_KAYNAK = "Klavye";

  function postJson(url, veri) {
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(veri),
    }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))));
  }

  function oturumBaslat() {
    sira = 0;
    aktifOturumId = null;
    oturumPromise = postJson("/api/oturum/baslat", {})
      .then((j) => (aktifOturumId = j.id))
      .catch(() => null); // SQL yoksa oyun yine çalışır
  }

  // snake.js tarafından çağrılır
  SNAKE.onHareket = function (yon, x, y, snakeUzunlugu) {
    if (!oturumPromise) oturumBaslat();
    uzunluk = snakeUzunlugu;
    const kayit = {
      sira: ++sira,
      yon: YON[yon],
      kaynak: window.HAREKET_KAYNAK,
      x,
      y,
      skor: snakeUzunlugu,
    };
    oturumPromise.then((id) => {
      if (id) postJson("/api/hareket", { oturumId: id, ...kayit }).catch(() => {});
    });
  };

  async function oturumBitir(neden) {
    if (!oturumPromise) return null;
    const p = oturumPromise;
    oturumPromise = null;
    aktifOturumId = null;
    const id = await p;
    if (!id) return null;
    try {
      await postJson("/api/oturum/bitir", { oturumId: id, skor: uzunluk, neden });
    } catch (e) { /* yine de göstermeyi dene */ }
    return id;
  }

  window.addEventListener("pagehide", () => {
    if (!aktifOturumId) return;
    const veri = JSON.stringify({ oturumId: aktifOturumId, skor: uzunluk, neden: "Oturum kapandı" });
    navigator.sendBeacon("/api/oturum/bitir", new Blob([veri], { type: "application/json" }));
  });

  // ---------- Panel ----------
  const ozetEl = () => document.getElementById("hk-ozet");
  const satirlarEl = () => document.getElementById("hk-satirlar");

  function goster(veri) {
    const ozet = ozetEl(), satirlar = satirlarEl();
    satirlar.innerHTML = "";
    ozet.classList.remove("hk-hata");
    if (!veri || !veri.oturum) {
      ozet.textContent = "Henüz kayıtlı oyun yok. Bir oyun bitirdiğinde hareketlerin burada görünür.";
      return;
    }
    const o = veri.oturum;
    const h = veri.hareketler || [];
    ozet.textContent =
      `Oyun #${o.Id} · ${o.Baslangic} → ${o.Bitis || "-"} · Uzunluk: ${o.Skor ?? 1} · ` +
      `Bitiş: ${o.BitisNedeni || "-"} · ${h.length} hareket`;
    if (h.length === 0) {
      satirlar.innerHTML = '<tr><td colspan="6">Bu oyunda yön değiştirilmedi.</td></tr>';
      return;
    }
    for (const s of h) {
      const tr = document.createElement("tr");
      [s.Sira, YON_ADI[s.Yon] || s.Yon, s.Kaynak, `${s.BasX}, ${s.BasY}`, s.Skor, (s.Zaman || "").slice(11, 23)]
        .forEach((v) => {
          const td = document.createElement("td");
          td.textContent = v ?? "";
          tr.appendChild(td);
        });
      satirlar.appendChild(tr);
    }
  }

  function hataGoster() {
    satirlarEl().innerHTML = "";
    ozetEl().textContent = "SQL veritabanına ulaşılamadı. Sunucuyu başlatın (Codespaces: python3 sunucu.py, Windows: sunucu.ps1).";
    ozetEl().classList.add("hk-hata");
  }

  async function yukle(id) {
    try {
      const r = await fetch(id ? `/api/oturum?id=${id}` : "/api/oturum/son", { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      goster(await r.json());
    } catch (e) {
      hataGoster();
    }
  }

  window.HareketKaydi = {
    uzunlukGuncelle(l) { if (oturumPromise) uzunluk = l; },
    async bitir(neden) {
      ozetEl().textContent = "Hareketler SQL'den okunuyor…";
      const id = await oturumBitir(neden);
      if (id) await yukle(id); else hataGoster();
    },
  };

  document.addEventListener("DOMContentLoaded", () => yukle());
  if (document.readyState !== "loading") yukle();
})();
