# Yapay Zeka ile Uygulama Geliştirme

Merhaba! Ben temel düzeyde bir geliştiriciyim. Bu repoyu, **yapay zeka ile ilgili uygulamalar geliştirmek** ve bu yolda yaptığım çalışmaları adım adım paylaşmak için oluşturdum.

Projeleri yapay zeka destekli geliştirme araçlarıyla birlikte, VS Code üzerinde geliştiriyorum.

---

## v1: Yılan Oyunu + SQL Hareket Kaydı

İlk sürümde tarayıcıda çalışan küçük bir uygulama var:

1. **Buton ve mesaj:** Butona her tıklandığında farklı bir mesaj gösterir.
2. **Yılan oyunu:** Ok tuşları / W A S D (veya ekran butonları) ile oynanır.
3. **Hareketlerim paneli:** Oyundaki her yön değişikliği **SQL Server Express** veritabanına kaydedilir. Oyun bitince ya da oturum kapanınca hareketler SQL'den okunup oyunun altındaki panelde listelenir.

### Kullanılan teknolojiler

| Katman | Teknoloji |
|---|---|
| Arayüz | HTML, CSS, JavaScript (Canvas) |
| Sunucu | PowerShell (`System.Net.HttpListener`), ek kurulum gerektirmez |
| Veritabanı | Microsoft SQL Server 2022 Express (`OyunDB`) · Codespaces'te SQLite |
| Geliştirme ortamı | VS Code |

### Dosyalar

| Dosya | Açıklama |
|---|---|
| `index.html` | Sayfa iskeleti |
| `style.css` | Görünüm (koyu tema) |
| `script.js` | Buton, yılan oyunu ve SQL'e kayıt / SQL'den okuma |
| `sunucu.ps1` | Windows: yerel web sunucusu + SQL Server API'si; veritabanını ve tabloları ilk açılışta kendisi oluşturur |
| `sunucu.py` | Codespaces / Linux: aynı API, SQLite veritabanı (ek kurulum yok) |
| `.vscode/tasks.json` | VS Code'da `Ctrl+Shift+B` ile sunucuyu başlatan görev |

### Çalıştırma

Gereksinimler: Windows, SQL Server Express (`localhost\SQLEXPRESS`, Windows kimlik doğrulaması).

1. Klasörü VS Code'da açın.
2. `Ctrl+Shift+B` ile **Oyunu Çalıştır** görevini başlatın.
3. Tarayıcıda `http://localhost:5510` adresini açın.

İsterseniz VS Code içinde de açabilirsiniz: `Ctrl+Shift+P` → **Simple Browser: Show** → `http://localhost:5510`

SQL Server yoksa oyun yine çalışır, yalnızca hareketler kaydedilmez.

### GitHub Codespaces'te (bulutta) çalıştırma

Codespaces Linux üzerinde çalışır. Orada `sunucu.ps1` yerine `sunucu.py` kullanılır: aynı API'yi sunar, veritabanı olarak Python'un içinde gelen **SQLite**'ı kullanır. Ek indirme veya kurulum gerekmez, veritabanı tek küçük bir dosyadır (`oyun.db`) ve repoya eklenmez (`.gitignore`). Böylece GitHub'ın depolama ve bant genişliği kotası harcanmaz.

1. Repo sayfasında **Code → Codespaces → Create codespace** ile açın.
2. Terminalde: `python3 sunucu.py` (veya `Ctrl+Shift+B`).
3. **Ports** sekmesinde 5510 portunu tarayıcıda açın.

### Veritabanı

`OyunDB` veritabanı (512 MB başlangıç boyutu) iki tablo içerir:

- `Oturumlar`: her oyun (başlangıç, bitiş, skor, bitiş nedeni)
- `Hareketler`: her yön değişikliği (sıra, yön, kaynak, konum, skor, zaman)

```sql
SELECT * FROM dbo.Hareketler ORDER BY OturumId, Sira;
```

### API

| Yöntem | Adres | Görev |
|---|---|---|
| POST | `/api/oturum/baslat` | Yeni oyun oturumu açar |
| POST | `/api/hareket` | Bir hareketi kaydeder |
| POST | `/api/oturum/bitir` | Oturumu skor ve bitiş nedeniyle kapatır |
| GET | `/api/oturum?id=N` | Bir oturumun hareketlerini getirir |
| GET | `/api/oturum/son` | Son biten oturumun hareketlerini getirir |

---

## Klasik Snake + hareket kaydı (`snake-patorjk/`)

GitHub'da en çok fork alan JavaScript Snake projesi [patorjk/JavaScript-Snake](https://github.com/patorjk/JavaScript-Snake) (MIT) bu klasöre eklendi ve hareket kaydı yapısı içine entegre edildi. Depolama alanını korumak için projenin git geçmişi (~120 MB) alınmadı, yalnızca güncel oyun dosyaları (~0,5 MB) eklendi.

- Oynamak için: sunucu çalışırken `http://localhost:5510/snake-patorjk/index.html` (ya da ana sayfadaki **Klasik Snake'i Aç** düğmesi)
- Her yön değişikliği aynı SQL veritabanına yazılır; oyun bitince alttaki **Hareketlerim** panelinde SQL'den okunarak gösterilir.
- Değişikliklerin listesi: `snake-patorjk/KAYNAK.md`

---

## Sürümler

- **v1:** Buton/mesaj, yılan oyunu, SQL Server'a hareket kaydı ve hareket paneli.
