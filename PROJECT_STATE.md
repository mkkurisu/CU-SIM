# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.2 FİNAL TAMAMLANDI (IEC 60898-1 Sigorta Eğrileri & Icn, 3~ Motor Kalkış Akımı & Yörünge Animasyonu, Modül İzolasyonu, Arama/Kategori, Alt Osiloskop Çubuğu)  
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
│   │   ├── storage.go
│   │   └── storage_test.go
│   └── sim/
│       ├── controller.go
│       ├── controller_test.go
│       ├── electromech.go
│       ├── electromech_test.go
│       ├── motor.go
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
            ├── launcher.ts
            ├── oscilloscope.ts
            ├── properties.ts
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

## 3. FAZ 2.2 Tamamlanan Özellikler
- **IEC/EN 60898-1 Sigorta Eğrileri (`protection.go`):** Tekli ve 3'lü sigorta grubu (`fuse_3ph`) eklendi. `In` (`6A–63A`), `B/C` (ANSI/IEC) veya `L/G` (DIN) eğrileri ve `Icn` (`4.5 / 6 / 10 kA`) kesme kapasitesi sanal ısı (`FuseHeat`) ve kısa devre kontrolüyle aktif edildi (`10A` sigorta / `15A` motor açma hatası düzeltildi).
- **3~ Motor Kalkış Akımı ve Yörünge Animasyonu (`motor.go`, `renderer.ts`):** Enerjilenen motor kalkışta `6.5x In` kalkış akımı çekip `kW` gücüne orantılı ivmelenir ve seri direnç gerilim düşümüne duyarlıdır. Motor dairesinin çevresindeki küçük daire faz sırasına göre (CW/CCW) vurgu rengiyle yörüngede döner.
- **Sembol ve UX Düzeltmeleri:** Sadece sürükle-bırak ile kablo çizimi, imleç konumuna `Ctrl+V` yapıştırma, `Başlat`/`Duraklat` kırmızı durum geri bildirimi, 3 pinli ortak uçlu `JOG`, içi boş/dikey çizgili ANSI sigorta, kesikli çerçeveli ters-S ANSI termik röle, `LO` termik kontak etiketi ve eleman altı dinamik değer yazıları eklendi.
- **Modül İzolasyonu, Arama/Kategori ve Alt Osiloskop (`sidebar.ts`, `oscilloscope.ts`):** Modül bazlı palet filtreleme, arama kutusu, kategori seçici, `Ölçüm Elemanları` probları ve boyutu sürüklenebilen Osiloskop alt paneli eklendi.
