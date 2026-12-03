# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2 Başlangıç Tamamlandı (Sağ Tık Özellikler, Toplu Seçim/Taşıma/Kopyala-Yapıştır, Bobin–Kontak İsim Eşleştirme, TON Zaman Rölesi, Motor Pin Mesafesi)  
**Sonraki Aşama:** FAZ 2 Devam — Sigortalar, Ters Zaman Rölesi (TOF), Termik Röle (`virtualHeat`) ve Tam Motor Sürme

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
      "type": "timer_coil",
      "domain": "electromechanical",
      "label": "T1",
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

## 3. FAZ 2 Başlangıç Tamamlanan Özellikler
- **AutoCAD Tarzı Fare Kontrolleri ve Sağ Tık Özellikler (`properties.ts`):** Orta tık (veya `Space + Sol Tık`) yalnızca Pan yapar; sağ tık eleman üzerinde **Özellikler (Edit)** penceresini açar (`L1/L2/L3/N/PE` sabit etiketli, diğer tüm elemanlar yeniden adlandırılabilir). Faz kaynakları için RMS Gerilim (`220 V`) ve Frekans (`50 Hz`), direnç için Ω/kΩ, bobin için çalışma gerilimi, zaman rölesi için gecikme süresi (`sn`), motor için nominal akım/güç düzenlenebilir.
- **Toplu Seçim (Marquee) ve Toplu İşlemler:** Boş tuvalde sol tık sürükleyerek kesikli seçim dikdörtgeni ile çoklu eleman/kablo seçimi; toplu taşıma, `Delete` ile toplu silme ve `Ctrl+C` / `Ctrl+V` ile kopyala-yapıştır eklendi.
- **3 Fazlı Asenkron Motor Pin Mesafesi:** Motor gövdesi `cx = 16` konumuna kaydırılarak sol bağlantı uçları (`U1/V1/W1`) ile yön göstergesi arasındaki boşluk artırıldı; faz sırasına göre (`L1-L2-L3` CW `+1`, ters sıra CCW `-1`) yön göstergesi aktif edildi.
- **Elektromekanik Kontaklar ve İsim Bazlı Eşleştirme (`electromech.go`):** Kontaktör NO/NC kontakları, Düz Zaman Rölesi (`TON`) bobini ve zamanlı NO/NC kontakları 3 normda (`ANSI`, `DIN`, `IEC`) eklendi. Go backend sabit-nokta çözücüsü ile aynı `label` değerine sahip bobin–kontak eşleştirmesi (mühürleme devresi dahil) ve zaman rölesi sayacı canlı çalışmaktadır.
