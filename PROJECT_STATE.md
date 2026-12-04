# ÇÜ-SİM — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.3 FİNAL + YAMA (Yuvarlak 6 Uçlu `motor_3ph_6pin` + Tek Sargı Kilitli Rotor Fiziği, Motor Atalet/Momentum Yavaşlaması, Singleton Web Audio Buzzer Düzeltmesi, Canlı `Sürgüler` Sekmesi, Katalog Otomatik Geçiş, 0.5s/0.3s Hover Bilgi Kutusu ve 3 Basamak Hassasiyet) TAMAMLANDI  
**Sonraki Aşama:** FAZ 2.4 (Sanal Tesis) ve FAZ 3 — Elektrik-Elektronik Modülü (Hibrit MNA Çözücü), 1 Fazlı Motor, Kondansatör / Kompanzasyon ve Canlı Sanal Osiloskop Dalga Formları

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
        │   ├── symbols_new.ts
        │   ├── viewport.ts
        │   └── wire_geometry.ts
        ├── data/
        │   └── motor_presets.ts
        ├── services/
        │   ├── api.ts
        │   └── audio.ts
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
            ├── simbar.ts
            ├── sliders.ts
            └── tooltip.ts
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
    "updatedAt": "2026-12-04T10:25:00Z"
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
        "nominalCurrent": 4.5,
        "powerKw": 2.2,
        "cosPhi": 0.85,
        "loadRatio": 1.0
      },
      "pins": [
        {
          "id": "p1",
          "name": "U1",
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

## 3. FAZ 2.2 – FAZ 2.3 Tamamlanan Özellikler & Fizik Kalibrasyonları
- **3~ Asenkron Motor Fizik Modeli (`motor.go`, `properties_fields.ts`, `renderer.ts`):**
  - Sanal hız `v` (`0.0..100.0`), mekanik yük oranı `loadRatio` (`0.0–1.0` / `%0–%100`), kalkış süresi `T_kalkis = (0.8 + 0.6*sqrt(P_kW)) * (1.0 + 0.5*loadRatio)`, dinamik kalkış katsayısı `K_kalkis = min(8.2, 5.0 + 0.7*ln(P_kW + 1))`, hedef akım `C_hedef = 0.35 + 0.65*loadRatio`, kübik akım düşümü `I_anlik` ve `kW`/yük bağlı atalet süresi (`tCoast`) ile `LastDir` yönünü koruyarak yavaşlayıp durma eklendi.
- **6 Uçlu Yıldız–Üçgen Motor (`motor_6pin.go`, `palette_items.ts`, `symbols_new.ts`, `branch_current.go`):**
  - Yuvarlak `M 3~` gövde tasarımına geçirildi: üstte `U1, V1, W1` (`(-40,-60)`, `(0,-60)`, `(40,-60)`) ve sağ kenarda 3'lü kontak grubu aralığıyla hizalı `W2, U2, V2` (`(60,-40)`, `(60,0)`, `(60,40)`) 45° açılı yan kollarla bağlandı; etiket ve değer yazısı alt kenara alındı, yörünge göstergesi ve `Y`/`Δ` rozeti çakışmasız konumlandı.
  - Yıldız (`Y`) bağlantıda kalkış akımı ve ivmelenme momenti `1/3` oranında ölçeklenir; Üçgen (`Δ`) bağlantıda tam akım ve momentle çalışır; geçerli Y/Δ olmadan tek bir sargının (`U1-U2`, `V1-V2`, `W1-W2`) iki ucu enerjilenirse kısa devre sayılmadan **Tek Faz / Kilitli Rotor (`STALL`)** akımı (`3.5x In`, `v=0`) çekilir; hatalı aynı-faz/eşzamanlı Y+Δ bağlantısında kısa devre algılanır.
- **Hazır Motor Kataloğu (`motor_presets.ts`, `properties_fields.ts`, `properties.ts`):**
  - 0.75 kW'dan 18.5 kW'a 7 adet günlük hayat 380V 3~ motor şablonu eklendi; `loadRatio` alanına dokunulmadan `powerKw`, `nominalCurrent`, `cosPhi` ve tavsiye edilen koruma notu otomatik doldurulur. Sabit etiket alanlarından (`powerKw`, `nominalCurrent`, `cosPhi`) biri elle değiştirilirse katalog seçimi otomatik `Özel / Manuel` durumuna geçer.
- **Canlı Sürgüler Sekmesi (`ui/sliders.ts`, `sidebar.ts`, `properties.ts`, `controller.go`):**
  - Sol panele `Sürgüler` sekmesi eklendi; sağ tık Edit penceresinden Motor mekanik yükü (`loadRatio`), Direnç (`ohms`), Güç Kaynağı (`voltageRms`, `frequency`) ve Zaman Rölesi (`delaySec`) parametreleri sürgüye eklenip çıkarılabilir; simülasyon çalışırken canlı değiştirilen değerler `UpdateComponentProp` ile anında Go backend'e iletilir.
- **Hover Bilgi Kutusu & 3 Basamak Hassasiyet (`ui/tooltip.ts`, `controller_loop.go`, `symbols.ts`):**
  - Eleman üzerinde ~`0.5s`, kablo üzerinde ~`0.3s` sabit kalınca bilgi kutusu açılır; `TickSnapshot` float değerleri `0.001` (3 basamak) hassasiyetle yuvarlanarak ampermetre (`A`: 3 basamak), voltmetre (`V`: 2 basamak) ve kablo/motor hover okumalarında gösterilir.
- **Yeni Elektromekanik & Ölçüm Elemanları (`meters.go`, `symbols_new.ts`, `audio.ts`, `sidebar.ts`):**
  - **Acil Stop (`emergency_stop`):** Kilitli (latching) NC mantar kafa buton; tıklandığında kilitlenip devreyi açar, tekrar tıklanana veya resetlenene kadar açık kalır.
  - **Sesli İkaz / Buzzer (`buzzer`):** 220V AC enerjilenince tuvalde ses dalgası animasyonu ve tekil (singleton) Web Audio API uyarı sesi üretir; enerji kesilince, Duraklat/Sıfırla/Mute veya Launcher'a dönüşte osilatör anında temizlenir.
  - **Pako Şalter (`cam_switch`):** `0-1` ve `1-0-2` (enversör — 2 konumunda faz sırasını dahili değiştirip motoru ters döndürür) modlu 3 faz döner şalter.
  - **Panel Ampermetre (`ammeter`) & Voltmetre (`voltmeter`):** Seri düşük dirençli RMS akım ölçer (`A`) ve paralel açık-devre potansiyel fark ölçer (`V`).
- **IEC 60898-1 Sigorta Eğrileri (`protection.go`):**
  - **B/L Tipi:** `k >= 3.0` anında manyetik açma (`<= 0.01s`), `1.13 < k < 3.0` hızlı $I^2t$ eğrisi (`K_B = 14.0`).
  - **C/G Tipi:** `k >= 10.0` anında manyetik açma, `5.0 <= k < 10.0` geçiş bölgesi (`0.1s–0.8s`), `1.13 < k < 5.0` ters zamanlı eğri (`K_C = 22.0`).
- **IEC 60947-4-1 Termik Röle Açma Sınıfları (`protection.go`, `symbols.ts`, `properties_fields.ts`):**
  - Sağ tık özelliklerinden seçilebilen `Class 10A` (`Tau=305`), `Class 10` (`Tau=406`), `Class 20` (`Tau=761`) ve `Class 30` (`Tau=1218`) eklendi; değer yazısında `4.5A • C10A` biçiminde gösterilir.

---

## 4. Sonraki Aşamalar İçin Mimari Kararlar (FAZ 3 ve FAZ 6)
- **FAZ 3 (Hibrit Çözücü + 1~ Motor + Kompanzasyon + Canlı Osiloskop):**
  - Mevcut KCL / [topology.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/topology.go) + [branch_current.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/branch_current.go) çözücüsü elektromekanik modül için korunacaktır; yalnızca `electronics` alt ağları MNA matris çözücüsüne bağlanıp kuplaj düğümleri üzerinden haberleşecektir.
  - **Güç & Kompanzasyon Hedefleri:** 1 Fazlı Asenkron Motor (`motor_1ph`), harici kondansatörler (1 faz kalkış/daimi kondansatör ve 3 faz kompanzasyon kondansatörleri), reaktif güç kompanzasyonu, aktif/reaktif/görünür güç ($P, Q, S$) hesaplamaları ve faz kayması modelleri eklenecektir.
  - Canlı Osiloskop panelinde motor kalkış akımı/gerilim dalga formları ile anlık **RMS**, **Frekans (Hz)** ve **`cos φ`** ölçüm kutucukları yer alacaktır.
- **FAZ 6 (Eğitim & Arıza Bulma Modu):**
  - Hocaların ders dokümanlarıyla uyumlu hazır deney föyleri (`konu.md` + `devre.json`), otomatik devre doğrulama kuralları (rubrik) ve öğrencilerin hatalı devreleri teşhis ettiği **Arıza Bulma (Troubleshooting)** modu eklenecektir.
