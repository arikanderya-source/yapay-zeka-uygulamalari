// ---------- 1) Buton ve mesaj ----------
const mesajlar = [
  "Merhaba! Butona tıkladın.",
  "Harika, yine tıkladın!",
  "Şimdi yılan oyununu dene.",
];
let tiklama = 0;
document.getElementById("mesajBtn").addEventListener("click", () => {
  document.getElementById("mesaj").textContent = mesajlar[tiklama % mesajlar.length];
  tiklama++;
});

// ---------- SQL kayıt (sunucu.ps1 üzerindeki API) ----------
const YON_ADI = { yukari: "Yukarı", asagi: "Aşağı", sol: "Sol", sag: "Sağ" };
let oturumPromise = null;   // aktif oyunun SQL oturum Id'si (Promise)
let hareketSira = 0;
let aktifOturumId = null;   // aynı Id, sayfa kapanırken beklemeden kullanmak için

function postJson(url, veri) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(veri),
  }).then(r => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))));
}

function oturumBaslat() {
  hareketSira = 0;
  aktifOturumId = null;
  oturumPromise = postJson("/api/oturum/baslat", {})
    .then(j => (aktifOturumId = j.id))
    .catch(() => null);  // SQL yoksa oyun yine çalışır
}

function hareketKaydet(yon, kaynak) {
  if (!oturumPromise) return;
  const kayit = {
    sira: ++hareketSira,
    yon,
    kaynak,
    x: yilan[0].x,
    y: yilan[0].y,
    skor,
  };
  oturumPromise.then(id => {
    if (id) postJson("/api/hareket", { oturumId: id, ...kayit }).catch(() => {});
  });
}

async function oturumBitir(neden) {
  if (!oturumPromise) return null;
  const p = oturumPromise;
  oturumPromise = null;
  aktifOturumId = null;
  const id = await p;
  if (!id) return null;
  try {
    await postJson("/api/oturum/bitir", { oturumId: id, skor, neden });
  } catch (e) { /* yine de göstermeyi dene */ }
  return id;
}

// Sayfa/oturum kapanırsa açık oyunu SQL'de kapat
window.addEventListener("pagehide", () => {
  if (!aktifOturumId) return;
  const veri = JSON.stringify({ oturumId: aktifOturumId, skor, neden: "Oturum kapandı" });
  navigator.sendBeacon("/api/oturum/bitir", new Blob([veri], { type: "application/json" }));
});

// ---------- Hareket paneli (veriler SQL'den) ----------
const ozetEl = document.getElementById("hareketOzet");
const satirlarEl = document.getElementById("hareketSatirlari");

function hareketleriGoster(veri) {
  satirlarEl.innerHTML = "";
  if (!veri || !veri.oturum) {
    ozetEl.textContent = "Henüz kayıtlı oyun yok. Bir oyun bitirdiğinde hareketlerin burada görünür.";
    ozetEl.classList.remove("hata");
    return;
  }
  const o = veri.oturum;
  const h = veri.hareketler || [];
  ozetEl.classList.remove("hata");
  ozetEl.textContent =
    `Oyun #${o.Id} · ${o.Baslangic} → ${o.Bitis || "-"} · Skor: ${o.Skor ?? 0} · ` +
    `Bitiş: ${o.BitisNedeni || "-"} · ${h.length} hareket`;
  if (h.length === 0) {
    satirlarEl.innerHTML = '<tr><td colspan="6">Bu oyunda yön değiştirilmedi.</td></tr>';
    return;
  }
  for (const s of h) {
    const tr = document.createElement("tr");
    const saat = (s.Zaman || "").slice(11, 23);
    [s.Sira, YON_ADI[s.Yon] || s.Yon, s.Kaynak, `${s.BasX}, ${s.BasY}`, s.Skor, saat].forEach(v => {
      const td = document.createElement("td");
      td.textContent = v ?? "";
      tr.appendChild(td);
    });
    satirlarEl.appendChild(tr);
  }
}

function sqlHatasiGoster() {
  satirlarEl.innerHTML = "";
  ozetEl.textContent = "SQL veritabanına ulaşılamadı. Sunucuyu VS Code'da Ctrl+Shift+B ile başlatın " +
    "(Windows: sunucu.ps1, Codespaces/Linux: python3 sunucu.py).";
  ozetEl.classList.add("hata");
}

async function hareketleriYukle(id) {
  try {
    const url = id ? `/api/oturum?id=${id}` : "/api/oturum/son";
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    hareketleriGoster(await r.json());
  } catch (e) {
    sqlHatasiGoster();
  }
}

// ---------- 2) Yılan oyunu ----------
const canvas = document.getElementById("oyun");
const ctx = canvas.getContext("2d");
const KARE = 20;
const SAYI = canvas.width / KARE; // 20 x 20 ızgara
const HIZ_MS = 120;

const skorEl = document.getElementById("skor");
const rekorEl = document.getElementById("rekor");
const baslatBtn = document.getElementById("baslatBtn");

let yilan, yon, sonrakiYon, yem, skor, zamanlayici = null, bitti = false;
let rekor = Number(localStorage.getItem("yilanRekor") || 0);
rekorEl.textContent = rekor;

function sifirla() {
  yilan = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
  yon = { x: 1, y: 0 };
  sonrakiYon = yon;
  skor = 0;
  bitti = false;
  skorEl.textContent = 0;
  yemKoy();
  ciz();
}

function yemKoy() {
  do {
    yem = { x: Math.floor(Math.random() * SAYI), y: Math.floor(Math.random() * SAYI) };
  } while (yilan.some(p => p.x === yem.x && p.y === yem.y));
}

function adim() {
  yon = sonrakiYon;
  const bas = { x: yilan[0].x + yon.x, y: yilan[0].y + yon.y };

  if (bas.x < 0 || bas.y < 0 || bas.x >= SAYI || bas.y >= SAYI) return oyunBitti("Duvara çarptı");
  if (yilan.some(p => p.x === bas.x && p.y === bas.y)) return oyunBitti("Kendine çarptı");

  yilan.unshift(bas);
  if (bas.x === yem.x && bas.y === yem.y) {
    skor++;
    skorEl.textContent = skor;
    yemKoy();
  } else {
    yilan.pop();
  }
  ciz();
}

function ciz() {
  ctx.fillStyle = "#11141c";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#ef5350";
  ctx.fillRect(yem.x * KARE + 2, yem.y * KARE + 2, KARE - 4, KARE - 4);

  yilan.forEach((p, i) => {
    ctx.fillStyle = i === 0 ? "#81c784" : "#4caf50";
    ctx.fillRect(p.x * KARE + 1, p.y * KARE + 1, KARE - 2, KARE - 2);
  });
}

async function oyunBitti(neden) {
  durdur();
  bitti = true;
  if (skor > rekor) {
    rekor = skor;
    localStorage.setItem("yilanRekor", rekor);
    rekorEl.textContent = rekor;
  }
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = "bold 28px Segoe UI";
  ctx.fillText("Oyun bitti!", canvas.width / 2, canvas.height / 2 - 10);
  ctx.font = "16px Segoe UI";
  ctx.fillText("Skor: " + skor + "  —  tekrar için Başlat", canvas.width / 2, canvas.height / 2 + 20);
  baslatBtn.textContent = "Yeniden Başlat";

  ozetEl.textContent = "Hareketler SQL'den okunuyor…";
  const id = await oturumBitir(neden);
  if (id) {
    await hareketleriYukle(id);
    document.getElementById("hareketPaneli").scrollIntoView({ behavior: "smooth", block: "nearest" });
  } else {
    sqlHatasiGoster();
  }
}

function baslat() {
  if (bitti) sifirla();
  if (zamanlayici) return;
  if (!oturumPromise) oturumBaslat();   // yeni oyun = yeni SQL oturumu
  zamanlayici = setInterval(adim, HIZ_MS);
  baslatBtn.textContent = "Duraklat";
}

function durdur() {
  clearInterval(zamanlayici);
  zamanlayici = null;
  baslatBtn.textContent = "Devam";
}

function yonDegistir(ad, kaynak) {
  const yonler = { yukari: { x: 0, y: -1 }, asagi: { x: 0, y: 1 }, sol: { x: -1, y: 0 }, sag: { x: 1, y: 0 } };
  const yeni = yonler[ad];
  if (!yeni || bitti) return;
  if (yeni.x === -yon.x && yeni.y === -yon.y) return;              // geri dönüşü engelle
  if (yeni.x === sonrakiYon.x && yeni.y === sonrakiYon.y) return;  // aynı yön, hareket değil
  if (!zamanlayici) baslat();
  sonrakiYon = yeni;
  hareketKaydet(ad, kaynak);
}

baslatBtn.addEventListener("click", () => (zamanlayici ? durdur() : baslat()));

document.addEventListener("keydown", e => {
  const tus = {
    ArrowUp: "yukari", w: "yukari", W: "yukari",
    ArrowDown: "asagi", s: "asagi", S: "asagi",
    ArrowLeft: "sol", a: "sol", A: "sol",
    ArrowRight: "sag", d: "sag", D: "sag",
  }[e.key];
  if (tus) { e.preventDefault(); yonDegistir(tus, "Klavye"); }
  if (e.key === " ") { e.preventDefault(); zamanlayici ? durdur() : baslat(); }
});

document.querySelectorAll(".dokunmatik button").forEach(b =>
  b.addEventListener("click", () => yonDegistir(b.dataset.yon, "Ekran butonu"))
);

sifirla();
hareketleriYukle();   // açılışta son bitmiş oyunun hareketlerini SQL'den göster
