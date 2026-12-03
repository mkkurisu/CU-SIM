# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.2 FİNAL VE FİZİK/EXPORT DÜZELTMELERİ TAMAMLANDI (Gerçekçi Termik Röle Trip Davranışı, Hat/Kol Akımı Mimarisi, kW Orantılı Yol Alma Süresi, C/G Sigorta Termik Açma, Hız Çarpanı & Step Senkronizasyonu, Osiloskop Çubuk Temizliği, Sınır Kutulu Yüksek DPI Dışa Aktarma)  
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
│       ├── branch_current.go
│       ├── branch_speed_test.go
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
- **Gerçekçi Termik Röle & Hat/Kol Akımı Mimarisi (`branch_current.go`, `electromech.go`, `protection.go`, `symbols_devices.ts`):**
  - Termik röle trip olduğunda 3 fazlı ana güç yolunu kendi içinden kesmez; yalnızca kendisine atanmış kumanda yardımcı kontaklarını (95-96 NC, 97-98 NO) değiştirerek kontaktör bobini üzerinden motoru durdurur.
  - Trip anında termik röle içindeki 3 ısıtıcı sembolü bozulmadan sabit kalır; ısı barı tam dolu yanıp sönen kırmızı dolguyla uyarı verir ve `TRIP` yazısı kaldırılarak `°C` simgesiyle çakışma önlendi.
  - KCL tabanlı `ComputeBranchCurrents` eklendi: koruma elemanları motor ayarını değil, kendi bağlı oldukları koldan geçen gerçek hat akımını okur; paralel kollar birbirini etkilemez.
- **kW Bazlı Yol Alma Süresi & C/G Tipi Sigorta Termik Kalibrasyonu (`motor.go`, `protection.go`):**
  - 3~ Asenkron Motor kalkış katsayısı (`5x–8x`) yanında yol alma ivmelenme süresi (`motorRampDuration`: `0.55s–6.5s`) de `kW` gücüyle doğru orantılı hale getirildi.
  - Termik röle bu uzun kW bazlı kalkış sürelerini atmadan tolere edecek şekilde optimize edildi.
  - B/L eğrisi davranışı korunurken, C/G eğrisinin uzun süreli `> 1.13 × In` aşırı yüklerde (ör. `6A` C sigortada `7A` sürekli akım) güvenilir biçimde termik açma yapması sağlandı.
- **Hız Çarpanı & Adım (Step) Senkronizasyonu (`controller.go`, `renderer.ts`, `renderer_effects.ts`):**
  - Backend `runLoop` duvar saati akümülatörü ile `0.1x / 1x / 2x / 5x` hızları tüm fizik oranlarıyla senkronize edildi.
  - Frontend `visualSimTime` takibi ile motor yörünge dönüşü ve akım noktaları seçili hız çarpanına ve `Adım` (`Step`) tuşuna bire bir bağlandı.
- **Arayüz, Etkileşim & Akıllı Dışa Aktarma (`oscilloscope.ts`, `export_bounds.ts`, `renderer.ts`, `export.go`):**
  - Kapalı durumdaki osiloskop çubuğunda sağ alt kontrol butonları (`+ Yakınlaştır`, `- Uzaklaştır`, `⏸ Durdur`) tamamen gizlendi.
  - `.png`, `.jpg` ve `.pdf` dışa aktarma, tüm eleman/kablo/metinlerin dünya sınır kutusunu hesaplayıp temiz kenar boşluğu ve yüksek DPI çözünürlükle dışa aktarır (PDF otomatik Dikey/Yatay A4 seçer).
  - Akıllı etiket önerisi, çakışmasız kopyala-yapıştır, `Başlat`'ta seçim temizleme, osiloskop prob doğrulaması, kaydedilmemiş değişiklik uyarısı, `Sanal PLC` Faz 4 yer tutucusu ve AutoCAD tarzı Metin (`T`) aracı aktiftir.
