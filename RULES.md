# ÇÜ-SİM — Ajan ve Orkestratör Sistem Kuralları (RULES.md)

Bu dosya, projede görev alan orkestratör ve tüm alt ajanlar (worker) için bağlayıcıdır. Amaç: minimum token tüketimi, yüksek performans ve spagettiye dönmeyen modüler mimari.

## 1. MİMARİ VE PERFORMANS KURALLARI (DEĞİŞTİRİLEMEZ)
- **Teknoloji:** Wails v2 (Go Backend + Vanilla TypeScript veya Svelte + Saf HTML5 2D Canvas).
- **Canvas Zorunluluğu:** Devre elemanları, kablolar ve animasyonlar kesinlikle DOM veya SVG olarak çizilmeyecek; tamamı HTML5 2D Canvas API üzerinden 60 FPS hedeflenerek render edilecektir.
- **Sorumluluk Ayrımı:** Tüm simülasyon matematiği, MNA çözücü, PLC tarama döngüsü ve termik röle sanal ısı hesabı **sadece Go (Backend)** tarafında koşacaktır. Frontend yalnızca görselleştirme ve kullanıcı etkileşiminden (pan, zoom, kablo çekme) sorumludur.
- **Ortak Veri Şeması:** Elektromekanik, Elektronik ve PLC modülleri aynı `Node/Pin` ve JSON devre şemasını kullanır. Modüle özel uyumsuz veri yapıları oluşturma.
- **Başlangıç Penceresi:** Uygulama her zaman sabit `1024x600` Launcher penceresiyle başlar, modül seçilince yeniden boyutlandırılabilir çalışma alanına geçer.

## 2. TOKEN TASARRUFU VE DOSYA YÖNETİMİ
- **Dosya Boyutu Sınırı:** Hiçbir `.go` veya `.ts` dosyası **250–300 satırı geçemez.** Sınırı aşan dosyaları mantıksal parçalara böl (ör. `thermal_relay.go`, `contactor.go`, `motor_3ph.go`).
- **Sadece İlgili Dosyayı Oku/Yaz:** Bir değişiklik yaparken tüm projeyi tarama. Sadece görevlendirildiğin 1–2 dosyayı oku ve sadece değişen fonksiyonu/bloğu güncelle.
- **Yasaklı Klasörler (Okuma/İndeksleme):** `node_modules/`, `build/`, `frontend/wailsjs/`, `.git/` ve `_ders_kaynaklari/` klasörlerini tarama veya bağlama dahil etme (Faz 6 hariç).
- **Özet Çıktı:** Kod yazarken uzun açıklamalar, selamlamalar veya gereksiz yorum satırları üretme. Sadece neyi değiştirdiğini 2–3 maddede özetle.

## 3. ORKESTRATÖR VE ALT AJAN İŞ AKIŞI
- **Görev Bölme:** Orkestratör, her fazı birbirinden bağımsız küçük alt görevlere (ör. "Sadece Zoom/Pan matematiğini yaz") böler ve alt ajanlara net dosya yollarıyla delege eder.
- **Faz Sonu Durum Raporu:** Her faz tamamlandığında orkestratör proje kökündeki `PROJECT_STATE.md` dosyasını günceller (güncel klasör ağacı, JSON şeması, tamamlanan özellikler ve bilinen hatalar). Yeni faza temiz oturumla ve sadece bu dosya okunarak başlanır.
- **Hata Ayıklama Limiti:** Bir hata (derleme, binding veya mantık hatası) **2 denemede** çözülmezse sonsuz döngüye girme; dur, sadece ilgili hata çıktısını ve fonksiyonu raporlayarak üst modele/kullanıcıya devret.

## 4. KOD KALİTESİ VE STANDARTLAR
- **Go Tarafı:** Standart `gofmt` uyumlu, sade ve hatayı yutmayan (`err != nil` kontrolü yapılmış) kod yaz. Gereksiz harici paket (third-party dependency) ekleme.
- **Frontend Tarafı:** Ağır UI kütüphaneleri ekleme. Wails binding çağrılarını tek bir servis katmanı (`api.ts`) üzerinden yönet.
- **Halüsinasyon Önleme:** Var olmayan bir Wails v2 fonksiyonunu veya Go paket metodunu varsayma; emin değilsen önce mevcut `go.mod` veya ilgili dosyayı kontrol et.

## 5. FAZ 6 (EĞİTİM MODÜLÜ) ÖZEL KURALI
- Eğitim içeriklerini (konu anlatımları ve örnek devreler) kendi kendine üretme.
- Faz 6'ya geçildiğinde dur ve kullanıcıdan ders dokümanlarını ve izin verilen araştırma sitelerini iste.
- İçerikleri koda gömme (hardcode yapma); her dersi `konu.md` ve `devre.json` ikilisi olarak harici klasör yapısında tut.