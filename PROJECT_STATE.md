# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 1 Revizyonu Tamamlandı (Falstad Kablolama, Kısa Devre Algılama, ANSI/IEC Normları, Maximize Düzeltmesi)  
**Sonraki Aşama:** FAZ 2 — Ortak Co-Simulation Motoru ve Elektromekanik Modül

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
        │   ├── renderer.ts
        │   ├── state.ts
        │   ├── symbols.ts
        │   ├── symbols_ansi.ts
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
    "symbolStandard": "ANSI | IEC",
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
      "type": "resistor",
      "domain": "electronics",
      "label": "R1",
      "x": 120,
      "y": 80,
      "rotation": 90,
      "props": {},
      "pins": [
        {
          "id": "p1",
          "name": "1",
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

## 3. FAZ 1 ve Revizyon Tamamlanan Özellikler
- **Falstad Tarzı Kablolama (`Wire` Aracı — `W`):** Grid noktalarından serbestçe dik/yatay segment çizimi, `ESC` ile seçim moduna dönüş; dik kesişen kablolar birleşmez, yalnızca uç-içe T-bağlantılarda ve çoklu eklerde **Ek Noktası (Junction Dot)** çizilir.
- **Kısa Devre Algılama ve Canlı Buton Etkileşimi:** Go tarafındaki `topology.go` Union-Find analizi ile Faz–Nötr, Faz–Faz ve Faz–Toprak kısa devreleri tespit edilip simülasyon güvenli şekilde durdurulur (`error`), hat kırmızıya boyanır ve uyarı banner'ı gösterilir. Simülasyon çalışırken Start/Stop butonlarına basılı tutularak kontaklar canlı açılıp kapatılabilir.
- **Çift Sembol Standardı (`ANSI/NEMA` | `IEC/DIN`):** Üst araç çubuğundan anlık değiştirilebilir norm seçici; dinamik dönüş açısına duyarlı etiket konumlandırma.
- **IEC Kablo Renkleri ve Çoklu Kaynaklar:** `L1` (kahverengi), `L2` (siyah+kontur), `L3` (gri), `N` (mavi), `PE` (sarı-yeşil kesikli) renkleri; ayrı `L1/L2/L3/N` kaynakları, `3 Faz Kaynak Bloğu` ve ortak düğümlü `Ground / PE` elemanı.
- **Tam Ekran / Maximize Düzeltmesi:** Launcher `MaxWidth/MaxHeight` kilidi kaldırıldı, `100vw x 100vh` esnek düzen ve `ResizeObserver + window.resize` DPR ölçekleme eklendi.
- **GitHub Actions CI/CD:** `.github/workflows/build.yml` ile Windows çalıştırılabilir çıktısı (`CU-SIM-windows-amd64`) otomatik derlenip yüklenmektedir.
