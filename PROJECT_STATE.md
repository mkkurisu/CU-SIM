# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.1 Revizyonu Tamamlandı (Birleşik Kontaklar, 3'lü Kontak Grupları, TON/TOF Zaman Röleleri, Düz Metinler, 45° Motor Uçları, Sağ Tık Ek Alanları)  
**Sonraki Aşama:** FAZ 2 Devam — Sigortalar, Termik Röle (`virtualHeat`) ve Tam Güç/Kumanda Hesaplamaları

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
│   │   ├── storage.go
│   │   └── storage_test.go
│   └── sim/
│       ├── controller.go
│       ├── controller_test.go
│       ├── electromech.go
│       ├── electromech_test.go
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
        ├── main.ts
        ├── canvas/
        │   ├── interaction.ts
        │   ├── palette_items.ts
        │   ├── renderer.ts
        │   ├── state.ts
        │   ├── symbols.ts
        │   ├── symbols_ansi.ts
        │   ├── symbols_common.ts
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
            ├── launcher.ts
            ├── palette.ts
            ├── properties.ts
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
      "type": "timer_tof_coil",
      "domain": "electromechanical",
      "label": "TF1",
      "x": 120,
      "y": 80,
      "rotation": 0,
      "props": {
        "delaySec": 3,
        "coilVoltage": 220
      },
      "pins": [
        {
          "id": "p1",
          "name": "A1",
          "relX": -40,
          "relY": 0,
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

## 3. FAZ 2.1 Tamamlanan Özellikler
- **Birleşik Kontak Mimarisi & 3'lü Gruplar:** Paletten ayrı zaman kontakları kaldırıldı; tekil `NO Kontak` / `NC Kontak` ve 3 fazlı **`Üçlü NO Kontak (3x NO)`** / **`Üçlü NC Kontak (3x NC)`** eklendi. Kontak hangi bobine (Kontaktör, TON veya TOF) ait `label` taşıyorsa otomatik olarak o mantıkla çalışır.
- **TON ve TOF Zaman Röleleri (`timers.go`):** Düz (TON) ve Ters (TOF) zaman rölesi bobinleri eklendi. Zaman rölesine bağlı kontakların altında çalışma tipi ve süresi (`3s • TON (Zamanla Kapanır)` vb.) gösterilir.
- **Bobin İsim Kuralı & Görsel Düzeltmeler:** Kontaktör ve zaman rölesi bobin isimleri maks. 3 karakter ile sınırlandırılıp doğrudan daire/kutu içine ortalandı. Kapalı ANSI NO kontak çapraz çizgiyle vurgulanır.
- **3 Faz Kaynak & 3~ Motor Hizalaması:** `3 Faz Kaynak Bloğu` (`L1/L2/L3`), `3'lü Kontak Grubu` ve `3~ Asenkron Motor` pin aralıkları `40px` (`-40, 0, +40`) olarak hizalandı; motor dış uçları 45° kırık çizgiyle gövdeye birleştirildi; elemanlar döndürüldüğünde iç metinler (`drawUprightText`) her zaman yatay ve okunaklı kalır.
- **Sağ Tık Özellikler Genişlemesi:** Faz kaynaklarına `Faz Açısı (°)` (`0°/-120°/+120°`), dirence `mΩ / Ω / kΩ / MΩ`, 3~ motora `cos φ` (varsayılan `0.85`) eklendi.
