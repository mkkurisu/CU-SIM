# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 1.2 Revizyonu Tamamlandı (Üçlü Norm `ANSI / DIN / IEC`, Gerçek Basma Butonları, Yuvarlak Faz Kaynakları, 3 Faz Kaynak Düzeltmesi, Falstad GND, Motor Yön Göstergesi, Etiket Sayacı)  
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

## 3. FAZ 1.2 Tamamlanan Özellikler ve Düzeltmeler
- **Üçlü Norm Desteği (`ANSI/NEMA` | `DIN` | `IEC`):** Üst araç çubuğundan anlık değiştirilebilen 3 ayrı sembol standardı; `symbols_ansi.ts`, `symbols_din.ts`, `symbols_iec.ts` ve `symbols_common.ts` dosyalarına modüler olarak bölündü.
- **Gerçek Basma Butonları (Start NO / Stop NC):** ANSI/NEMA, DIN ve IEC standartlarına uygun basma pimi/yayı belirgin Start ve Stop buton sembolleri.
- **Güç Kaynakları ve Toprak (`GND / PE`):** Tekli `L1`, `L2`, `L3`, `N` kaynakları daire (yuvarlak) sembole çevrildi; `3 Faz Kaynak Bloğu` yalnızca `L1 - L2 - L3` çıkışlı hale getirildi; `Toprak (GND / PE)` Falstad CircuitJS1 üç kademeli daralan toprak sembolüyle güncellendi.
- **3 Fazlı Asenkron Motor Yön Göstergesi:** Motor dairesinin üstüne EKTS tarzı yön/durum dairesi eklendi (`TickSnapshot.motorDirections: -1 | 0 | 1` altyapısı hazır).
- **Kablo Birleşimleri ve Etiket Sayacı:** Canvas `lineCap = "round"` / `lineJoin = "round"` ile pürüzsüz köşeler, T-eklerde ve pin temas noktalarında belirgin ek noktası (Junction Dot), `S1, S2, S3...` benzersiz artan etiket sayacı ve `L1/L2/L3/N/PE` için sabit kaynak adlandırması sağlandı.
