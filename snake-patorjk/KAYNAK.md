# Kaynak ve lisans

Bu klasördeki oyun, **patorjk/JavaScript-Snake** projesinin `src` klasöründen alınmıştır:
https://github.com/patorjk/JavaScript-Snake (MIT lisansı, bkz. `LICENSE`).

GitHub'da en çok fork alan tarayıcı tabanlı JavaScript Snake projesidir. Depolama alanını korumak için
projenin git geçmişi (~120 MB) alınmadı; yalnızca güncel oyun dosyaları (~0,5 MB) eklendi.

## Bu repoda yapılan değişiklikler

Orijinal dosyalardaki değişiklikler `[hareket-kaydi]` etiketiyle işaretlidir.

| Dosya | Değişiklik |
|---|---|
| `js/snake.js` | `setDirection` içinde, kabul edilen her yeni yön `SNAKE.onHareket(...)` ile bildirilir (tek ekleme) |
| `js/init.js` | Oyun bitince (`onDeath` / `onWin`) kayıt kapatılır; oyun alanı alttaki panelin üstünde biter |
| `index.html` | Alttaki "Hareketlerim" paneli ve yeni dosyaların bağlantıları |
| `js/hareket-kaydi.js` | **Yeni:** hareketleri SQL API'sine yazar, oyun bitince SQL'den okuyup panelde gösterir |
| `css/hareket-kaydi.css` | **Yeni:** panel görünümü |

Hareketler, ana projedeki sunucunun (`sunucu.py` / `sunucu.ps1`) API'si üzerinden aynı veritabanına kaydedilir.
