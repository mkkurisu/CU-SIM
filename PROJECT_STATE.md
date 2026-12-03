# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2 TAMAMLANDI (Ortak Co-Simulation Motoru, Elektromekanik Koruma, Dinamik Sol Panel & Ayarlar, Tüm Hata Düzeltmeleri)  
**Sonraki Aşama:** FAZ 3 — Elektrik-Elektronik Modülü (MNA Çözücü) ve Sanal Osiloskop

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
      "type": "thermal_relay",
      "domain": "electromechanical",
      "label": "FR1",
      "x": 120,
      "y": 100,
      "rotation": 0,
      "props": {
        "nominalCurrent": 4.5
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

## 3. FAZ 2 Tamamlanan Tüm Özellikler
- **Koruma, Motor ve Sinyal Elemanları (`protection.go`, `electromech.go`):**
  - **Termik Röle (`virtualHeat`):** Nominal akım (`In`) aşıldığında $I^2$ ile orantılı ısınma, normal/düşük akımda soğuma, %100 eşiğinde açma (`tripped`) ve aynı `label`'lı yardımcı kontakları (`95-96` NC / `97-98` NO) tetikleme; tıklanarak sıfırlanabilir.
  - **Sigorta (`fuse`):** Kısa devre veya aşırı akımda devreyi keser ve tıklanarak yeniden kurulabilir.
  - **Sinyal Lambası (`signal_lamp`):** Yeşil / Kırmızı / Sarı renk seçenekleri ve parlak yanma efekti.
  - **JOG Butonları (`jog_4pin`, `jog_3pin`):** Basılı tutulduğunda NC açılıp NO kapanan çift kontak ve ortak uçlu butonlar.
  - **3~ Asenkron Motor:** `L1-L2-L3` faz sırasına göre CW/CCW dönüş yönü, sağ tık güç/akım/`cos φ` hesabı ve faz kaybı aşırı akımıyla termik besleme.
- **Dinamik Sol Panel & Ayarlar (`sidebar.ts`, `i18n.ts`):** Gizle/Göster (`«` / `»`) destekli sekmeli sol panel, norm seçici (`ANSI/DIN/IEC`), Türkçe/İngilizce (`ZA/ZK` ↔ `TO/TC`) altyapısı, Koyu/Açık mod, vurgu rengi seçici ve Falstad tarzı hareketli beyaz akım noktaları (`renderer_effects.ts`).
- **Hata Düzeltmeleri:** Maximize geçiş koruması (`WindowIsMaximised`), `Q1` soldan sağa `L1-L2-L3`, 3'lü kontak sol kenar etiketi, kesişimli (crossing) box select, simülasyon çalışırken tuval kilidi, `Step` hız senkronizasyonu, zaman rölesi ilerleme yarım dairesi ve sade `ZK/ZA` kontak alt bilgisi.
