# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 1 Tamamlandı (Çekirdek Mimari, 1024x600 Launcher ve Sonsuz 2D Canvas Motoru)  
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
│       └── controller_test.go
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
        │   └── viewport.ts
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
      "fromComponent": "cmp_1",
      "fromPin": "p1",
      "toComponent": "cmp_2",
      "toPin": "p1",
      "waypoints": []
    }
  ],
  "plcProgram": null
}
```

---

## 3. FAZ 1 Tamamlanan Özellikler
- **Wails v2 + Vanilla TypeScript + Saf HTML5 2D Canvas** proje iskeleti kuruldu.
- **1024x600 Launcher Ekranı:** 5 modül kartı (Elektromekanik Kumanda, Elektrik-Elektronik, Sanal PLC, Hibrit Proje, Eğitim & Müfredat); modül seçildiğinde pencere yeniden boyutlandırılabilir/tam ekran çalışma moduna geçiyor, Launcher'a dönüşte tekrar `1024x600` kilitleniyor.
- **Sonsuz 2D Canvas Motoru:** İmleç odaklı akıcı Zoom (`0.25x–4.0x`), sağ/orta tık ile Pan, `20px` ızgaraya yapışma (grid snapping) ve 60 FPS `requestAnimationFrame` çizim döngüsü.
- **Temel Etkileşimler:** Sol paletten sürükle-bırak (5 temel Faz 1 test elemanı), `R` ile 90° döndürme, `Delete` ile silme, pinler arası tıklayarak ortogonal kablo çekme, `0` ile görünüm sıfırlama.
- **Go Simülasyon Kontrolcüsü & IPC Kısıtlama:** Başlat, Duraklat, Adım, Sıfırla ve `0.1x / 1x / 2x / 5x` hız seçimi; `sim:tick` olayları yüksek hızlarda dahi maksimum ~30 FPS (`33ms` aralık) ile sınırlandırılmıştır.
- **JSON Kaydet/Yükle:** Wails yerel dosya diyalogları ile tüm modüller ve Faz 4 (`"plcProgram": null`) ile uyumlu JSON kaydetme/yükleme.
- **Kod Kuralları:** Tüm `.go` ve `.ts` dosyaları 250 satır sınırının altında tutulmuştur.

---

## 4. Bilinen Notlar / FAZ 2 Hazırlığı
- Faz 1'deki elemanlar (Güç Kaynağı, Buton, Kontaktör Bobini, Direnç, 3~ Motor) görsel ve bağlantı doğrulaması içindir; elektriksel/mekanik çözümleme Faz 2'de `backend/sim/` altına eklenecek `Node/Pin` ve `SimulationTick` motoru ile aktif edilecektir.
