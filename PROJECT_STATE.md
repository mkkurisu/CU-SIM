# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.2 FİNAL VE HATA DÜZELTMELERİ TAMAMLANDI (Trip Class 10 Termik Kalibrasyonu, B/C & L/G Sigorta Eğrileri, kW Orantılı 3~ Motor Kalkış Akımı, Akıllı Etiket/Kopyalama, Osiloskop Prob Doğrulaması, Metin Aracı, PNG/JPG/PDF Dışa Aktarma, PLC Yer Tutucusu)  
**Sonraki Aşama:** FAZ 3 — Elektrik-Elektronik Modülü (MNA Çözücü) ve Canlı Sanal Osiloskop Dalga Formları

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
│   ├── models/
│   │   ├── circuit.go
│   │   └── simulation.go
│   ├── project/
│   │   ├── export.go
│   │   ├── export_test.go
│   │   ├── storage.go
│   │   └── storage_test.go
│   └── sim/
│       ├── calibration_test.go
│       ├── controller.go
│       ├── controller_test.go
│       ├── electromech.go
│       ├── electromech_test.go
│       ├── helpers.go
│       ├── motor.go
│       ├── probes.go
│       ├── protection.go
│       ├── protection_test.go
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
        │   ├── viewport.ts
        │   └── wire_geometry.ts
        ├── services/
        │   └── api.ts
        ├── styles/
        │   └── main.css
        ├── types/
        │   └── circuit.ts
        └── ui/
            ├── dialogs.ts
            ├── launcher.ts
            ├── oscilloscope.ts
            ├── plc_placeholder.ts
            ├── properties.ts
            ├── properties_fields.ts
            ├── sidebar.ts
            └── simbar.ts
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
    "updatedAt": "2026-12-03T12:00:00Z"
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
      "type": "fuse_3ph",
      "domain": "electromechanical",
      "label": "F1",
      "x": 120,
      "y": 100,
      "rotation": 0,
      "props": {
        "ratedCurrent": 16,
        "curve": "C",
        "icnKa": 6
      },
      "pins": [
        {
          "id": "p1",
          "name": "1",
          "relX": -40,
          "relY": -40,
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

## 3. FAZ 2.2 Tamamlanan Özellikler ve Son Düzeltmeler
- **Fizik Kalibrasyonu (`motor.go`, `protection.go`, `calibration_test.go`):**
  - 3~ Asenkron Motor kalkış akımı katsayısı motor gücüne (`kW`) orantılı dinamik olarak `5.0x–8.0x` aralığında hesaplanır; ilk adımda sigortaların anlık kalkış akımını (`inrush`) okuması garanti edildi.
  - Termik Röle IEC 60947-4-1 **Trip Class 10** davranışına göre kalibre edildi (normal motor kalkışını tolere eder, sürekli aşırı yük ve diferansiyel faz kaybında atar).
  - B/L eğrisi (`3.2x In`) yüksek kalkış akımında hızlı açma yaparken, C/G eğrisi (`8.2x In`) motor kalkışını tolere eder.
- **Görsel, Etiket ve Sembol Düzeltmeleri (`symbols.ts`, `symbols_devices.ts`, `palette_items.ts`):**
  - 3'lü sigorta ve tüm elemanların değer yazıları pin/kablo olmayan boş kenarlara alındı.
  - Termik röle ısınma barının sol alt köşesine `°C` simgesi eklendi.
  - 3~ Asenkron Motor varsayılan etiket ön eki `MO` (`MO1`, `MO2`...) olarak güncellendi.
  - Zaman rölesi bobinleri ve bağlı kontaklarda simülasyon sırasında canlı geri sayım (`3.0s -> 1.4s -> 0.0s`) gösterimi eklendi.
- **Etkileşim, Güvenlik ve PLC Ayrıştırma (`properties.ts`, `state_helpers.ts`, `probes.go`, `dialogs.ts`, `plc_placeholder.ts`):**
  - Kontak düzenleme penceresi yalnızca o an tuvalde bulunan bobin/ZR/termik etiketlerini önerir.
  - Kopyala–yapıştır (`Ctrl+C`/`Ctrl+V`) çakışmasız artan etiketleme (`H1`, `H2` varken -> `H3`) yapar; `Başlat` tuşuna basıldığında tuval seçimleri temizlenir.
  - Osiloskop probları (`scope_probe`, `scope_gnd`) hatalı/ters polaritede veya aynı düğüme bağlıysa simülasyon başlamadan hata uyarısı verilir.
  - Kaydedilmemiş değişikliklerde (`isDirty`) Launcher'a dönüşte ve pencere kapatılırken (`BeforeClose`) onay penceresi gösterilir.
  - `Sanal PLC` modülü elektromekanik paletten temizlenip Faz 4 yer tutucu ekranına alındı.
- **Metin Aracı & Dışa Aktarma (`text_note`, `export.go`, `simbar.ts`, `app.go`):**
  - AutoCAD tarzı serbest metin aracı (`T`) eklendi; sağ tıkla metin içeriği, boyut (`10px–48px`) ve renk düzenlenebilir.
  - Üst araç çubuğuna `Dışa Aktar` (`.png`, `.jpg`, `.pdf`) eklendi.
