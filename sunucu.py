"""Bulut (GitHub Codespaces / Linux) için yerel web sunucusu + SQL kayıt API'si.

sunucu.ps1 ile aynı API'yi sunar; veritabanı olarak Python'un içinde gelen
SQLite'ı kullanır. Ek indirme veya kurulum gerektirmez, veritabanı tek bir
dosyadır (oyun.db) ve git'e eklenmez.

Çalıştırma:  python3 sunucu.py        Durdurma: Ctrl+C
"""
import json
import os
import sqlite3
import sys
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get("PORT", "5510"))
KOK = os.path.dirname(os.path.abspath(__file__))
DB_YOLU = os.environ.get("OYUN_DB", os.path.join(KOK, "oyun.db"))

# Bulut sunucuları UTC çalışır; saatler Türkiye saatiyle kaydedilsin.
# Başka bir dilim için: OYUN_SAAT_DILIMI=Europe/Berlin python3 sunucu.py
SAAT_DILIMI_ADI = os.environ.get("OYUN_SAAT_DILIMI", "Europe/Istanbul")
try:
    from zoneinfo import ZoneInfo
    SAAT_DILIMI = ZoneInfo(SAAT_DILIMI_ADI)
except Exception:  # noqa: BLE001  (saat dilimi verisi yoksa bilgisayarın yerel saati)
    SAAT_DILIMI = None


def simdi():
    """SQL Server'daki CONVERT(..., 121) biçimiyle aynı: 2026-12-05 15:49:02.105"""
    return datetime.now(SAAT_DILIMI).strftime("%Y-%m-%d %H:%M:%S.%f")[:23]


def baglan():
    db = sqlite3.connect(DB_YOLU, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def veritabani_hazirla():
    with baglan() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS Oturumlar (
                Id          INTEGER PRIMARY KEY AUTOINCREMENT,
                Baslangic   TEXT NOT NULL,
                Bitis       TEXT NULL,
                Skor        INTEGER NULL,
                BitisNedeni TEXT NULL
            );
            CREATE TABLE IF NOT EXISTS Hareketler (
                Id       INTEGER PRIMARY KEY AUTOINCREMENT,
                OturumId INTEGER NOT NULL REFERENCES Oturumlar(Id),
                Sira     INTEGER NOT NULL,
                Yon      TEXT NOT NULL,
                Kaynak   TEXT NOT NULL,
                BasX     INTEGER NULL,
                BasY     INTEGER NULL,
                Skor     INTEGER NULL,
                Zaman    TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS IX_Hareketler_Oturum ON Hareketler(OturumId, Sira);
            """
        )


def oturum_detay(db, oturum_id):
    o = db.execute(
        "SELECT Id, substr(Baslangic, 1, 19) AS Baslangic, substr(Bitis, 1, 19) AS Bitis, "
        "Skor, BitisNedeni FROM Oturumlar WHERE Id = ?",
        (oturum_id,),
    ).fetchone()
    if o is None:
        return None
    h = db.execute(
        "SELECT Sira, Yon, Kaynak, BasX, BasY, Skor, Zaman FROM Hareketler "
        "WHERE OturumId = ? ORDER BY Sira",
        (oturum_id,),
    ).fetchall()
    return {"oturum": dict(o), "hareketler": [dict(r) for r in h]}


class Isleyici(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=KOK, **kwargs)

    # oyun.db ve sunucu dosyaları dışarı verilmesin
    GIZLI = {"/oyun.db", "/oyun.db-journal", "/sunucu.py"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def json_gonder(self, nesne, kod=200):
        veri = json.dumps(nesne, ensure_ascii=False).encode("utf-8")
        self.send_response(kod)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(veri)))
        self.end_headers()
        self.wfile.write(veri)

    def govde_oku(self):
        uzunluk = int(self.headers.get("Content-Length") or 0)
        if uzunluk == 0:
            return {}
        return json.loads(self.rfile.read(uzunluk).decode("utf-8") or "{}")

    def do_GET(self):
        url = urlparse(self.path)
        if url.path in self.GIZLI:
            return self.send_error(404)
        if not url.path.startswith("/api/"):
            return super().do_GET()
        try:
            with baglan() as db:
                if url.path == "/api/oturum":
                    oid = int(parse_qs(url.query).get("id", ["0"])[0])
                    d = oturum_detay(db, oid)
                    if d is None:
                        return self.json_gonder({"hata": "Oturum bulunamadi"}, 404)
                    return self.json_gonder(d)
                if url.path == "/api/oturum/son":
                    r = db.execute(
                        "SELECT Id FROM Oturumlar WHERE Bitis IS NOT NULL ORDER BY Id DESC LIMIT 1"
                    ).fetchone()
                    if r is None:
                        return self.json_gonder({"oturum": None, "hareketler": []})
                    return self.json_gonder(oturum_detay(db, r["Id"]))
            self.json_gonder({"hata": "Bilinmeyen istek"}, 404)
        except Exception as e:  # noqa: BLE001
            self.json_gonder({"hata": str(e)}, 500)

    def do_POST(self):
        yol = urlparse(self.path).path
        try:
            g = self.govde_oku()
            with baglan() as db:
                if yol == "/api/oturum/baslat":
                    cur = db.execute("INSERT INTO Oturumlar (Baslangic) VALUES (?)", (simdi(),))
                    return self.json_gonder({"id": cur.lastrowid})
                if yol == "/api/hareket":
                    db.execute(
                        "INSERT INTO Hareketler (OturumId, Sira, Yon, Kaynak, BasX, BasY, Skor, Zaman) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                        (int(g["oturumId"]), int(g["sira"]), str(g["yon"]), str(g["kaynak"]),
                         g.get("x"), g.get("y"), g.get("skor"), simdi()),
                    )
                    return self.json_gonder({"tamam": True})
                if yol == "/api/oturum/bitir":
                    db.execute(
                        "UPDATE Oturumlar SET Bitis = ?, Skor = ?, BitisNedeni = ? "
                        "WHERE Id = ? AND Bitis IS NULL",
                        (simdi(), g.get("skor"), str(g.get("neden", "")), int(g["oturumId"])),
                    )
                    return self.json_gonder({"tamam": True})
            self.json_gonder({"hata": "Bilinmeyen istek"}, 404)
        except Exception as e:  # noqa: BLE001
            self.json_gonder({"hata": str(e)}, 500)

    def log_message(self, fmt, *args):
        sys.stderr.write("%s %s\n" % (self.command, self.path))


if __name__ == "__main__":
    veritabani_hazirla()
    print(f"SQL (SQLite) hazir: {DB_YOLU}")
    print(f"Saat: {simdi()[:19]} ({SAAT_DILIMI_ADI if SAAT_DILIMI else 'yerel saat'})")
    print(f"Sunucu calisiyor: http://localhost:{PORT}  (durdurmak icin Ctrl+C)")
    try:
        ThreadingHTTPServer(("0.0.0.0", PORT), Isleyici).serve_forever()
    except KeyboardInterrupt:
        pass
