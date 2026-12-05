# CU-ECAD — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2 TAMAMLANDI — FAZ 3'E HAZIR (Aynı Hat Kablo Birleşmesi, Eleman Bacağına Bölünmesiz T-Bağlantısı ve Kod/Belge Temizliği TAMAMLANDI)  
**Sonraki Aşama:** FAZ 3 — Elektrik-Elektronik Modülü (Hibrit MNA Çözücü), 1 Fazlı Motor, Kondansatör / Kompanzasyon ve Canlı Sanal Osiloskop Dalga Formları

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
│   ├── app_files.go
│   ├── app_scenario.go
│   ├── models/
│   │   ├── circuit.go
│   │   ├── scenario.go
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
│       ├── faz24r2_test.go
│       ├── helpers.go
│       ├── id_match.go
│       ├── lead_geometry.go
│       ├── meters.go
│       ├── motor.go
│       ├── motor_6pin.go
│       ├── motor_physics_test.go
│       ├── protection.go
│       ├── protection_test.go
│       ├── scenarios.go
│       ├── scenarios_physics.go
│       ├── scenarios_test.go
│       ├── tab_manager.go
│       ├── tab_manager_test.go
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
        │   ├── history.ts
        │   ├── id_utils.ts
        │   ├── interaction.ts
        │   ├── interaction_helpers.ts
        │   ├── palette_items.ts
        │   ├── pin_drag.ts
        │   ├── renderer.ts
        │   ├── renderer_effects.ts
        │   ├── state.ts
        │   ├── state_helpers.ts
        │   ├── svg_context.ts
        │   ├── symbols.ts
        │   ├── symbols_ansi.ts
        │   ├── symbols_common.ts
        │   ├── symbols_devices.ts
        │   ├── symbols_din.ts
        │   ├── symbols_iec.ts
        │   ├── symbols_limit.ts
        │   ├── symbols_new.ts
        │   ├── viewport.ts
        │   ├── wire_geometry.ts
        │   └── wire_jumps.ts
        ├── config/
        │   └── app_info.ts
        ├── data/
        │   └── motor_presets.ts
        ├── services/
        │   ├── api.ts
        │   ├── audio.ts
        │   ├── clipboard.ts
        │   ├── favorites_store.ts
        │   └── settings_store.ts
        ├── styles/
        │   ├── main.css
        │   ├── ui_faz235.css
        │   └── virtual_plant.css
        ├── types/
        │   └── circuit.ts
        ├── ui/
        │   ├── context_menu.ts
        │   ├── dialogs.ts
        │   ├── launcher.ts
        │   ├── menubar.ts
        │   ├── new_tab_modal.ts
        │   ├── oscilloscope.ts
        │   ├── oscilloscope_draw.ts
        │   ├── plc_placeholder.ts
        │   ├── properties.ts
        │   ├── properties_fields.ts
        │   ├── properties_motor.ts
        │   ├── settings_modal.ts
        │   ├── sidebar.ts
        │   ├── slider_add_popup.ts
        │   ├── sliders.ts
        │   ├── tabbar.ts
        │   ├── toast.ts
        │   ├── tooltip.ts
        │   ├── virtual_plant.ts
        │   ├── virtual_plant_draw.ts
        │   ├── virtual_plant_draw_extra.ts
        │   └── virtual_plant_ui.ts
        └── workspace/
            ├── tab_session.ts
            ├── workspace_menus.ts
            └── workspace_mount.ts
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
    "updatedAt": "2026-12-05T19:00:00Z"
  },
  "viewport": {
    "offsetX": 0,
    "offsetY": 0,
    "zoom": 1.0,
    "gridSize": 20
  },
  "components": [
    {
      "id": "eng_mo1",
      "type": "motor_3ph_6pin",
      "domain": "electromechanical",
      "label": "MO1",
      "x": 120,
      "y": 100,
      "rotation": 0,
      "props": {
        "nominalCurrent": 4.8,
        "powerKw": 2.2,
        "cosPhi": 0.83,
        "loadRatio": 1.0,
        "sliders": [
          { "key": "loadRatio", "min": 0, "max": 100 }
        ]
      },
      "pins": [
        {
          "id": "p1",
          "name": "U1",
          "relX": -40,
          "relY": -60,
          "nodeId": "n_eng_mo1_0",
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

## 3. FAZ 2 Tamamlanan Özellikler & Fizik Kalibrasyonları
- **Markalama (`CU-ECAD`), Üst Menü Barı & Ayarlar (`config/app_info.ts`, `ui/menubar.ts`, `ui/settings_modal.ts`):**
  - Uygulama adı `CU-ECAD`, sürüm sabiti `APP_VERSION = 'dev-0.0.1'` olarak merkezileştirildi.
  - Üst menü barı **Dosya** (`Aç (.cuecad / .json)`, `Kaydet`, `Farklı Kaydet`, `Dışa Aktar .svg/.png/.jpg/.pdf`), **Simülasyon** (`Hız 0.1x/1x/2x/5x`, `Akım Gösterimi`, `Sesleri Kapat`) ve **Ayarlar (⚙)** butonundan oluşur; `Ayarlar` penceresi (`Genel`, `Görünüm`, `Simülasyon & Performans`, `Kısayollar`) tercihleri `localStorage`'da tutar (`Düşük Sistem Optimizasyonu` varsayılan **Açık**).
- **Çoklu Sekme Mimarisi, Sekme Kaydırma & Undo/Redo (`ui/tabbar.ts`, `ui/new_tab_modal.ts`, `canvas/history.ts`, `ui/plc_placeholder.ts`, `backend/sim/tab_manager.go`):**
  - Sabit `Başlangıç` sekmesi ve modül sekmeleri (`Elektromekanik`, `Elektronik`, `Sanal PLC`, `Hibrit`, `Eğitim`) bulunur; `+` yeni sekme butonu yalnızca proje sekmesi açıkken görünür.
  - 11+ sekmede yatay kaydırma, fare tekerleği kaydırması ve yeni sekmeye otomatik odaklanma çalışır; `Elektromekanik` dışındaki modüller faz bazlı "Çok Yakında" ekranıyla açılır.
  - Her sekme kendi içinde son ~40 işlemi izole saklar (`Ctrl+Z` / `Ctrl+Y` ve üst araç çubuğunda `Kablo (W)` ile `Başlat` ortasındaki `↶ Geri Al` / `↷ İleri Al` ikon butonları).
  - `TabManager` her sekme için bağımsız `*Controller` yürütür; `sim:tick` IPC yayını ve Buzzer sesi yalnızca aktif sekme için üretilir.
- **Sağ Tık Bağlam Menüsü, Sürgüler, Favoriler & Çok Segmentli Osiloskop (`ui/context_menu.ts`, `ui/slider_add_popup.ts`, `ui/sliders.ts`, `ui/sidebar.ts`, `ui/oscilloscope.ts`):**
  - Sağ tık menüsü: elemanda `Düzenle`, `Kopyala`, `Döndür (90°)`, `Sil`, destekleyen elemanlarda `Sürgü Ekle`, `Osiloskopta İzle`, `Bilgi` (`text_note` yalnızca `Düzenle/Kopyala/Döndür/Sil`); kabloda `Kopyala`, `Sil`, `Osiloskopta İzle`; boş tuvalde `Yapıştır`, `Metin`.
  - Global kopyala-yapıştır panosu (`services/clipboard.ts`) `domain` bilgisiyle sekmeler ve simülasyon adımları arasında kalıcıdır; kopyalamada etiket artışı aynı öneke sahip elemanlar arasında yapılır (`coil_k1`, `cont_k1_1`, `tmr_t1`, `prot_fr1`, `eng_mo1`).
  - Sürgü kartlarında tekerlek hassas ayarı (`Shift + Tekerlek` 10× ince ayar); palet kategorilerinde `★ Favoriler` sürükle-bırak sıralama; probsuz çok segmentli alt osiloskop paneli (`+ Yakınlaştır`, `- Uzaklaştır`, segment bazlı `Durdur/Devam`).
- **CAD Etkileşimleri, Pin Uzatma, Canlı Düzenleme & Seçim (`pin_drag.ts`, `interaction.ts`, `state_helpers.ts`):**
  - 2 pinli elemanlarda Falstad tarzı serbest pin uzatma/döndürme; 1 pinli ve 3+ pinli elemanlarda minimum gövde sınırını koruyan eksenel pin uzatma/kısaltma.
  - `Ctrl + Tık` ile çoklu seçim toggle, kutu seçimi (`marquee`), toplu taşıma/kopyalama/silme ve `SimRunning` sırasında simülasyonu durdurmadan motor hızı/termik ısısını koruyan canlı düzenleme senkronizasyonu.
- **Kablo Atlama Yayı, Aynı Hat Birleşmesi, Eleman Bacağı T-Bağlantısı & Dışa Aktarma (`lead_geometry.ts`, `topology.go`, `branch_current.go`, `wire_jumps.ts`, `wire_geometry.ts`, `svg_context.ts`):**
  - **Same-`nodeId` Merge & Z-Order Jump Arc:** Go backend `closedPairs` birleşimi öncesindeki bakır düğüm kimliklerini (`wireNodeIds`, `pinNodeIds`) üretir. Kesişen iki kablo (veya kablo + eleman bacağı) aynı `nodeId`'ye sahipse atlama yayı çizilmez ve kavşağa bağlantı noktası konur; farklı `nodeId`'ye sahipse (ör. sigorta veya kapalı kontak girişi/çıkışı gibi aynı renkli hatlarda dahi) üstte/sonra çizilen kablo `r = 5px` yarım daire atlama yayı çizer.
  - **Bölünmesiz Eleman Bacağı T-Bağlantısı:** Bir kablo ucu veya başka bir elemanın pin ucu bir elemanın kendi pin bacağının (lead segment) üzerinde sonlandığında bacak bölünmez; Go DSU & KCL akım hesapları bunu doğrudan o pinin düğümüne bağlar ve tuval/dışa aktarmada T-bağlantı noktası gösterilir. Bacağın üstünden düz geçen kablolar bağlanmaz.
  - **Eleman İçi Akım & Temiz Dışa Aktarma:** Hareketli akım noktaları `activeCompPaths` üzerinden eleman gövdesi ve bacakları içinde de `accentColor` renginde kesintisiz akar; pin uçları nötr gümüş-gri (`#94a3b8`) çizilir. Tüm dışa aktarmalarda (`.svg`, `.png`, `.jpg`, `.pdf`) bağlantı pin noktaları gizlenir, yalnızca gerçek elektriksel kavşaklar (`deg >= 3`, bacak T-bağlantıları ve aynı-`nodeId` birleşmeleri) ile sağ alt `CU-ECAD` / `dev-0.0.1` filigranı yer alır.
- **Elektromekanik Fizik Kalibrasyonu & Sanal Tesis (`motor.go`, `motor_6pin.go`, `protection.go`, `meters.go`, `scenarios_physics.go`, `virtual_plant.ts`):**
  - `4.8A` varsayılan Class 10A/20 termik röle, B/C eğrili sigortalar (`10kA/6kA`), 3/6 uçlu motorlarda elektromanyetik fren (`hasBrake`), frekans bazlı devir ölçekleme ve gerçekçi Voltmetre/Ampermetre ölçümleri.
  - Sağ kenar açılır-kapanır Sanal Tesis panelinde `elevator`, `conveyor`, `gate`, `water_tank` senaryoları, `limit_switch` (`Yaylı/Kalıcı`) entegrasyonu, güvenlik limitleri ve Asansör/Garaj Kapısı mekanik sıkışma aşırı yük (`%100 → %300`) rampası.

---

## 4. Sonraki Aşamalar İçin Mimari Kararlar (FAZ 3 ve FAZ 6)
- **FAZ 3 (Hibrit Çözücü + 1~ Motor + Kompanzasyon + Canlı Osiloskop):**
  - Mevcut KCL / [topology.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/topology.go) + [branch_current.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/branch_current.go) çözücüsü elektromekanik modül için korunacaktır; yalnızca `electronics` alt ağları MNA matris çözücüsüne bağlanıp kuplaj düğümleri üzerinden haberleşecektir.
  - 1 Fazlı Asenkron Motor (`motor_1ph`), kondansatörler, reaktif güç kompanzasyonu ve canlı osiloskop segmentlerinde gerçek zamanlı RMS/Frekans/`cos φ` ölçüm kutucukları eklenecektir.
- **FAZ 6 (Eğitim & Arıza Bulma Modu):**
  - Hocaların ders dokümanlarıyla uyumlu hazır deney föyleri (`konu.md` + `devre.json`), otomatik devre doğrulama kuralları ve **Arıza Bulma (Troubleshooting)** modu eklenecektir.
