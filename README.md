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
| Veritabanı | Microsoft SQL Server 2022 Express (`OyunDB`) |
| Geliştirme ortamı | VS Code |

### Dosyalar

| Dosya | Açıklama |
|---|---|
| `index.html` | Sayfa iskeleti |
| `style.css` | Görünüm (koyu tema) |
| `script.js` | Buton, yılan oyunu ve SQL'e kayıt / SQL'den okuma |
| `sunucu.ps1` | Yerel web sunucusu + SQL API'si; veritabanını ve tabloları ilk açılışta kendisi oluşturur |
| `.vscode/tasks.json` | VS Code'da `Ctrl+Shift+B` ile sunucuyu başlatan görev |

### Çalıştırma

Gereksinimler: Windows, SQL Server Express (`localhost\SQLEXPRESS`, Windows kimlik doğrulaması).

1. Klasörü VS Code'da açın.
2. `Ctrl+Shift+B` ile **Oyunu Çalıştır** görevini başlatın.
3. Tarayıcıda `http://localhost:5510` adresini açın.

İsterseniz VS Code içinde de açabilirsiniz: `Ctrl+Shift+P` → **Simple Browser: Show** → `http://localhost:5510`

SQL Server yoksa oyun yine çalışır, yalnızca hareketler kaydedilmez.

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

## Sürümler

- **v1:** Buton/mesaj, yılan oyunu, SQL Server'a hareket kaydı ve hareket paneli.
