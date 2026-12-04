# CU-ECAD — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.3.5 (CU-ECAD Markalama `dev-0.0.1`, Tam Türkçe Arayüz & Sade Üst Menü Barı, Antigravity Tarzı Ayarlar Penceresi, AutoCAD Tarzı Çoklu Sekme & Go TabManager Optimizasyonu, Sağ Tık Bağlam Menüsü, Probsuz Çok Segmentli Osiloskop, Sıkı Gövde Hitbox & Kablo Önceliği, Kalıcı Favoriler & Sürükle-Bırak Sıralama, Akıllı Tekerlek Sürgüleri, `4.8A` Termik Röle Varsayılanı ve Dışa Aktarma Filigranı) TAMAMLANDI  
**Sonraki Aşama:** FAZ 2.4 (Sanal Tesis — aktif sekmenin sağında açılır-kapanır `.virtual-plant-slot`) ve FAZ 3 — Elektrik-Elektronik Modülü (Hibrit MNA Çözücü), 1 Fazlı Motor, Kondansatör / Kompanzasyon ve Canlı Sanal Osiloskop Dalga Formları

---

## 1. Güncel Klasör Ağacı

```text
Project_CU-SIM/
├── .github/
│   └── workflows/
│       └── build.yml
├── .gitignore
├── LICENSE
├── PROJECT_STATE.md
├── README.md
├── RULES.md
├── go.mod
├── go.sum
├── main.go
├── wails.json
├── backend/
│   ├── app.go
│   ├── app_files.go
│   ├── models/
│   │   ├── circuit.go
│   │   └── simulation.go
│   ├── project/
│   │   ├── export.go
│   │   ├── export_test.go
│   │   ├── storage.go
│   │   └── storage_test.go
│   └── sim/
│       ├── branch_current.go
│       ├── branch_speed_test.go
│       ├── calibration_test.go
│       ├── controller.go
│       ├── controller_loop.go
│       ├── controller_test.go
│       ├── electromech.go
│       ├── electromech_test.go
│       ├── faz23_fix_test.go
│       ├── faz23_test.go
│       ├── helpers.go
│       ├── meters.go
│       ├── motor.go
│       ├── motor_6pin.go
│       ├── protection.go
│       ├── protection_test.go
│       ├── tab_manager.go
│       ├── tab_manager_test.go
│       ├── timers.go
│       ├── topology.go
│       └── topology_test.go
├── build/
│   └── ... (Wails platform build varlıkları)
└── frontend/
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── wailsjs/ (Wails otomatik bağlayıcıları)
    └── src/
        ├── i18n.ts
        ├── main.ts
        ├── canvas/
        │   ├── export_bounds.ts
        │   ├── interaction.ts
        │   ├── palette_items.ts
        │   ├── renderer.ts
        │   ├── renderer_effects.ts
        │   ├── state.ts
        │   ├── state_helpers.ts
        │   ├── symbols.ts
        │   ├── symbols_ansi.ts
        │   ├── symbols_common.ts
        │   ├── symbols_devices.ts
        │   ├── symbols_din.ts
        │   ├── symbols_iec.ts
        │   ├── symbols_new.ts
        │   ├── viewport.ts
        │   └── wire_geometry.ts
        ├── config/
        │   └── app_info.ts
        ├── data/
        │   └── motor_presets.ts
        ├── services/
        │   ├── api.ts
        │   ├── audio.ts
        │   ├── favorites_store.ts
        │   └── settings_store.ts
        ├── styles/
        │   ├── main.css
        │   └── ui_faz235.css
        ├── types/
        │   └── circuit.ts
        ├── ui/
        │   ├── context_menu.ts
        │   ├── dialogs.ts
        │   ├── launcher.ts
        │   ├── menubar.ts
        │   ├── new_tab_modal.ts
        │   ├── oscilloscope.ts
        │   ├── oscilloscope_draw.ts
        │   ├── plc_placeholder.ts
        │   ├── properties.ts
        │   ├── properties_fields.ts
        │   ├── settings_modal.ts
        │   ├── sidebar.ts
        │   ├── slider_add_popup.ts
        │   ├── sliders.ts
        │   ├── tabbar.ts
        │   ├── toast.ts
        │   └── tooltip.ts
        └── workspace/
            ├── tab_session.ts
            └── workspace_mount.ts
```

---

## 2. Ortak JSON Devre Şeması (`schemaVersion: "1.0"`)

```json
{
  "schemaVersion": "1.0",
  "meta": {
    "name": "Yeni Proje",
    "module": "electromechanical | electronics | plc | hybrid | tutorial",
    "symbolStandard": "ANSI | DIN | IEC",
    "createdAt": "2026-12-03T12:00:00Z",
    "updatedAt": "2026-12-04T21:00:00Z"
  },
  "viewport": {
    "offsetX": 0,
    "offsetY": 0,
    "zoom": 1.0,
    "gridSize": 20
  },
  "components": [
    {
      "id": "cmp_1",
      "type": "motor_3ph_6pin",
      "domain": "electromechanical",
      "label": "MO1",
      "x": 120,
      "y": 100,
      "rotation": 0,
      "props": {
        "nominalCurrent": 4.8,
        "powerKw": 2.2,
        "cosPhi": 0.83,
        "loadRatio": 1.0,
        "sliders": [
          { "key": "loadRatio", "min": 0, "max": 100 }
        ]
      },
      "pins": [
        {
          "id": "p1",
          "name": "U1",
          "relX": -40,
          "relY": -60,
          "nodeId": "n1",
          "voltage": 0,
          "current": 0,
          "logicState": false
        }
      ]
    }
  ],
  "wires": [
    {
      "id": "w_1",
      "x1": 20,
      "y1": 100,
      "x2": 140,
      "y2": 100
    }
  ],
  "plcProgram": null
}
```

---

## 3. FAZ 2.2 – FAZ 2.3.5 Tamamlanan Özellikler & Fizik Kalibrasyonları
- **Markalama (`CU-ECAD`), Merkezi Sürüm Sabiti & Üst Menü Barı (`config/app_info.ts`, `ui/menubar.ts`, `i18n.ts`):**
  - Uygulama adı `CU-ECAD`, sürüm sabiti `APP_VERSION = 'dev-0.0.1'` olarak merkezileştirildi.
  - Üst menü barı **Dosya** (`Aç (.cusim / .cuecad)`, `Kaydet`, `Farklı Kaydet`, `Dışa Aktar .png/.jpg/.pdf`), **Simülasyon** (`Hız 0.1x/1x/2x/5x`, `Akım Gösterimi`, `Sesleri Kapat (Mute)`) ve doğrudan **Ayarlar (⚙)** butonuna sadeleştirildi; `Döndür`, `Sil` ve `Metin` butonları sağ tık bağlam menüsüne taşındı (`R`, `Del` kısayolları korundu).
- **Antigravity Tarzı Ayarlar Penceresi (`ui/settings_modal.ts`, `services/settings_store.ts`):**
  - Sol kenar çubuğunda `Ayarlarda ara...` kutusu, `Genel`, `Görünüm`, `Simülasyon & Performans` (`Düşük Sistem Optimizasyonu` varsayılan **Açık**) ve `Kısayollar` kategorileri ile sol alt sabit `CU-ECAD` / `Versiyon: dev-0.0.1` kimlik kartı eklendi; tercihler `localStorage` üzerinde saklanır.
- **AutoCAD Tarzı Sekmeli Yapı & Go Çoklu Sekme Motoru (`ui/tabbar.ts`, `ui/new_tab_modal.ts`, `workspace/tab_session.ts`, `backend/sim/tab_manager.go`):**
  - Sabit `Başlangıç` sekmesi, modül sekmeleri (`Elektromekanik 1`, `Elektronik 1`), yalnızca açık proje sekmesi varken görünen `+` butonuyla ekran ortasında açılan **Yeni Sekme Aç** modalı ve kapatmada kaydedilmemiş değişiklik uyarısı eklendi.
  - Sekme çubuğundaki dikey scroll kaldırıldı ve render-key diff koruması ile simülasyon çalışırken sekme geçişi/kapatma/açma kilitlenmesi giderildi.
  - `TabManager` her sekme için bağımsız `*Controller` yönetir: `Düşük Sistem Optimizasyonu` açıkken sekme değişiminde önceki sekme duraklatılır; kapalıyken açık sekmeler arka planda kendi goroutine'inde koşar ancak `sim:tick` IPC yayını ve Buzzer sesi **yalnızca aktif sekme** için üretilir. Aktif sekmenin sağına FAZ 2.4 Sanal Tesis paneli için `.virtual-plant-slot` alanı ayrıldı.
- **Sağ Tık Bağlam Menüsü & Özel Min/Max Sürgü Ekleme (`ui/context_menu.ts`, `canvas/interaction.ts`, `ui/slider_add_popup.ts`, `ui/sliders.ts`):**
  - `contextmenu` olayı üzerinden açılan ve `z-index: 9999` ile `document.body` üzerine konumlanan bağlam menüsü eklendi (eleman: `Düzenle`, `Kopyala`, `Döndür (90°)`, `Sil`, `Sürgü Ekle`, `Osiloskopta İzle`, `Bilgi`; kablo: `Kopyala`, `Sil`, `Osiloskopta İzle`; boş tuval: `Yapıştır`, `Metin`; `Başlat`/`Duraklat`/`Sıfırla` ile pano temizlenir).
  - Sürgü kartlarında `preventDefault` tekerlek hassas ayarı (`(Max - Min) / 100` normal adım, `Shift + Tekerlek` 10× ince ayar) eklendi.
- **Probsuz Çok Segmentli Osiloskop, Sıkı Hitbox, Favoriler, `4.8A` Termik & Filigran:**
  - `probes.go` ve palet osiloskop probları tamamen kaldırıldı; alt osiloskop paneli seçilebilir çoklu segmentlere (`+ Yakınlaştır`, `- Uzaklaştır`, `⏸ Durdur / ▶ Devam Et` yalnızca seçili segmente uygulanır) dönüştürüldü.
  - `getCompBodyRect` ile seçim/tıklama hitbox'ı ana gövdeye daraltıldı ve kablo seçimine yüksek öncelik verildi.
  - Palet kategorilerine `★ Favoriler` eklendi; yıldız sıra numarası (`1, 2, 3...`), çıkarılınca otomatik kaydırma, `||` ile sürükle-bırak sıralama ve `localStorage` kalıcılığı sağlandı.
  - Termik röle varsayılan anma akımı `4.8A` yapıldı (`protection.go`, `palette_items.ts`, `properties_fields.ts`, `symbols.ts`, `tooltip.ts`).
  - Tüm `.png`, `.jpg` ve `.pdf` dışa aktarmalarının sağ alt köşesine çakışmasız `CU-ECAD` / `dev-0.0.1` filigranı eklendi (`export_bounds.ts`, `renderer.ts`).

---

## 4. Sonraki Aşamalar İçin Mimari Kararlar (FAZ 2.4, FAZ 3 ve FAZ 6)
- **FAZ 2.4 (Sanal Tesis):**
  - `workspace_mount.ts` içinde ayrılan `.virtual-plant-slot` alanına aktif sekmenin sağına açılır-kapanır Sanal Tesis paneli bağlanacaktır.
- **FAZ 3 (Hibrit Çözücü + 1~ Motor + Kompanzasyon + Canlı Osiloskop):**
  - Mevcut KCL / [topology.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/topology.go) + [branch_current.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/branch_current.go) çözücüsü elektromekanik modül için korunacaktır; yalnızca `electronics` alt ağları MNA matris çözücüsüne bağlanıp kuplaj düğümleri üzerinden haberleşecektir.
  - 1 Fazlı Asenkron Motor (`motor_1ph`), kondansatörler, reaktif güç kompanzasyonu ve canlı osiloskop segmentlerinde gerçek zamanlı RMS/Frekans/`cos φ` ölçüm kutucukları eklenecektir.
- **FAZ 6 (Eğitim & Arıza Bulma Modu):**
  - Hocaların ders dokümanlarıyla uyumlu hazır deney föyleri (`konu.md` + `devre.json`), otomatik devre doğrulama kuralları ve **Arıza Bulma (Troubleshooting)** modu eklenecektir.
