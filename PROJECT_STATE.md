# CU-ECAD — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 3.2b-1 TAMAMLANDI (FAZ 3.2b-2'YE HAZIR) — Saf Go `CU-MNA` Çekirdek Motor Entegrasyonu, `Elektronik Simülasyonu Varsayımı` (`İdeal` / `Gerçeğe Yakın`) Ayarı ve Linux `-race` CI Doğrulaması TAMAMLANDI  
**Sonraki Aşama:** FAZ 3.2b-2 — Faz 2'nin 11 yeni elemanının (`scr`, `gto`, `diac`, `triac`, `igbt`, `transformer_1ph`, `transformer_ct`, `opamp`, `optocoupler`, `reg_78xx`, `reg_lm317`) arayüz sembolleri, palet kartları, özellik formları ve canlı telemetri/osiloskop bağlantıları; ardından 1~ Motor + FFT Spektrum ve FAZ 4 — Sanal PLC (Siemens S7-200 CPU 224XP Standardı)

- **FAZ 3.2b-1 (`CU-MNA` Çekirdek Entegrasyonu, Varsayım Ayarı & Linux `-race` CI):**
  - **Tek-Repo Saf Go `CU-MNA` Geçişi (`backend/sim/mna/`):** `_import_mna/` altındaki `solver/`, `elements/`, `adapter/` ve `tests/` paketleri yerel `replace` eklenmeden `github.com/mkkurisu/cu-sim/backend/sim/mna/...` modül yollarıyla taşındı; GPLv3 + Falstad (`pfalstad/circuitjs1` / `mkkurisu/circuitjs1-CU-MNA`) atıfları korundu, geçici `_import_mna/` klasörü silindi.
  - **Tam Uyumluluk Cephesi & Controller Akışı (`mna/engine.go`, `mna/convert.go`, `solver/preroll.go`, `controller_mna.go`):** `UpdateCircuit`/`StepCurrent`, alt-adım adımlı arka plan `PreRoll`, AC `MeterValues`, `SemiStates`, `ActiveCompPaths`/`ActiveWires`, `EstimateFrequency` ve `EstimateDutyCycle` akışları yeni motor üzerinden bağlandı; **29/29** `CU-MNA` testi + köprü ve mevcut tüm `electromechanical`/`sim`/`app` testleri gerilemesiz geçti.
  - **`Elektronik Simülasyonu Varsayımı` (`app_scope.go`, `tab_manager.go`, `settings_sections.ts`, `settings_modal.ts`, `settings_store.ts`, `main.ts`):** `Ayarlar → Simülasyon ve Performans` altına Türkçe özel tooltip'li **`İdeal (Ders Kitabı)`** *(varsayılan)* ve **`Gerçeğe Yakın (Parazitikli)`** seçicisi eklendi; `localStorage` kalıcılığı, açılış senkronizasyonu ve aktif devrede kesintisiz canlı mod geçişi (`SetElectronicAssumption`) sağlandı.
  - **GitHub Actions Linux `-race` CI (`.github/workflows/build.yml`):** Mevcut Windows Wails build akışına dokunulmadan `ubuntu-latest` üzerinde `go vet ./...` ve `CGO_ENABLED=1 go test -race -v ./backend/...` koşan `go-test-race` işi eklendi.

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
│   ├── app_race_test.go
│   ├── app_safe.go
│   ├── app_scenario.go
│   ├── app_scope.go
│   ├── models/
│   │   ├── circuit.go
│   │   ├── clone.go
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
│       ├── controller_mna.go
│       ├── controller_mna_test.go
│       ├── controller_safe.go
│       ├── controller_scope.go
│       ├── controller_test.go
│       ├── electromech.go
│       ├── electromech_test.go
│       ├── faz23_fix_test.go
│       ├── faz23_test.go
│       ├── faz24r2_test.go
│       ├── faz31r6_test.go
│       ├── helpers.go
│       ├── id_match.go
│       ├── lead_geometry.go
│       ├── meters.go
│       ├── mna/
│       │   ├── bridge_test.go
│       │   ├── convert.go
│       │   ├── engine.go
│       │   ├── adapter/
│       │   │   ├── bridge.go
│       │   │   ├── bridge_output.go
│       │   │   ├── factory.go
│       │   │   ├── factory_power.go
│       │   │   ├── geometry.go
│       │   │   ├── netlist.go
│       │   │   └── types.go
│       │   ├── elements/
│       │   │   ├── bjt.go
│       │   │   ├── common.go
│       │   │   ├── current_source.go
│       │   │   ├── diac.go
│       │   │   ├── diode.go
│       │   │   ├── diode_eval.go
│       │   │   ├── igbt.go
│       │   │   ├── jfet.go
│       │   │   ├── mosfet.go
│       │   │   ├── opamp.go
│       │   │   ├── optocoupler.go
│       │   │   ├── passive.go
│       │   │   ├── reactive.go
│       │   │   ├── regulator.go
│       │   │   ├── sources.go
│       │   │   ├── thyristor.go
│       │   │   ├── transformer.go
│       │   │   ├── transformer_ct.go
│       │   │   └── triac_diac.go
│       │   ├── solver/
│       │   │   ├── circuit.go
│       │   │   ├── element.go
│       │   │   ├── engine.go
│       │   │   ├── engine_step.go
│       │   │   ├── lu.go
│       │   │   ├── newton.go
│       │   │   ├── options.go
│       │   │   ├── preroll.go
│       │   │   ├── scope.go
│       │   │   ├── scope_measure.go
│       │   │   ├── stamper.go
│       │   │   ├── stats.go
│       │   │   ├── topology.go
│       │   │   ├── topology_islands.go
│       │   │   ├── wire_flow.go
│       │   │   └── wire_flow_mesh.go
│       │   └── tests/
│       │       ├── ac_rlc_test.go
│       │       ├── bench_phase2_test.go
│       │       ├── bjt_test.go
│       │       ├── diode_zener_test.go
│       │       ├── fet_test.go
│       │       ├── helpers_test.go
│       │       ├── opto_regulator_test.go
│       │       ├── power_switches_test.go
│       │       ├── topology_mode_race_test.go
│       │       └── transformer_opamp_test.go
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
    ├── tests/
    │   ├── oscilloscope_metrics.test.ts
    │   └── oscilloscope_viewport.test.ts
    └── src/
        ├── i18n.ts
        ├── main.ts
        ├── canvas/
        │   ├── current_flow.ts
        │   ├── export_bounds.ts
        │   ├── history.ts
        │   ├── id_utils.ts
        │   ├── interaction.ts
        │   ├── interaction_helpers.ts
        │   ├── palette_electronics.ts
        │   ├── palette_items.ts
        │   ├── palette_semiconductors.ts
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
        │   ├── symbols_elec_label.ts
        │   ├── symbols_electronics.ts
        │   ├── symbols_electronics_extra.ts
        │   ├── symbols_iec.ts
        │   ├── symbols_labels.ts
        │   ├── symbols_limit.ts
        │   ├── symbols_new.ts
        │   ├── symbols_semiconductors.ts
        │   ├── viewport.ts
        │   ├── voltage_color.ts
        │   ├── wire_geometry.ts
        │   └── wire_jumps.ts
        ├── config/
        │   └── app_info.ts
        ├── data/
        │   ├── motor_presets.ts
        │   └── semiconductor_presets.ts
        ├── services/
        │   ├── api.ts
        │   ├── audio.ts
        │   ├── clipboard.ts
        │   ├── favorites_store.ts
        │   └── settings_store.ts
        ├── styles/
        │   ├── electronics_ux.css
        │   ├── main.css
        │   ├── scope_ux.css
        │   ├── ui_faz235.css
        │   └── virtual_plant.css
        ├── types/
        │   ├── circuit.ts
        │   └── scope.ts
        ├── ui/
        │   ├── canvas_tooltip.ts
        │   ├── context_menu.ts
        │   ├── dialogs.ts
        │   ├── elec_control_panel.ts
        │   ├── elec_hud.ts
        │   ├── elec_hud_semi.ts
        │   ├── launcher.ts
        │   ├── menubar.ts
        │   ├── new_tab_modal.ts
        │   ├── oscilloscope.ts
        │   ├── oscilloscope_cursor.ts
        │   ├── oscilloscope_drag.ts
        │   ├── oscilloscope_draw.ts
        │   ├── oscilloscope_format.ts
        │   ├── oscilloscope_layout.ts
        │   ├── oscilloscope_menu.ts
        │   ├── oscilloscope_metrics.ts
        │   ├── oscilloscope_model.ts
        │   ├── oscilloscope_plot.ts
        │   ├── oscilloscope_props.ts
        │   ├── oscilloscope_ring.ts
        │   ├── oscilloscope_segment.ts
        │   ├── oscilloscope_signal.ts
        │   ├── oscilloscope_viewport.ts
        │   ├── oscilloscope_xy.ts
        │   ├── plc_placeholder.ts
        │   ├── properties.ts
        │   ├── properties_electronics.ts
        │   ├── properties_fields.ts
        │   ├── properties_motor.ts
        │   ├── properties_semiconductors.ts
        │   ├── settings_modal.ts
        │   ├── settings_sections.ts
        │   ├── sidebar.ts
        │   ├── slider_add_popup.ts
        │   ├── slider_defs.ts
        │   ├── slider_throttle.ts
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
            ├── workspace_mount.ts
            └── workspace_panels.ts
```

- **FAZ 3.2b-1 (`CU-MNA` Çekirdek Entegrasyonu, Varsayım Ayarı & Linux `-race` CI):**
  - **Tek-Repo Saf Go `CU-MNA` Geçişi (`backend/sim/mna/`):** `_import_mna/` altındaki `solver/`, `elements/`, `adapter/` ve `tests/` paketleri yerel `replace` eklenmeden `github.com/mkkurisu/cu-sim/backend/sim/mna/...` modül yollarıyla taşındı; GPLv3 + Falstad (`pfalstad/circuitjs1` / `mkkurisu/circuitjs1-CU-MNA`) atıfları korundu, geçici `_import_mna/` klasörü silindi.
  - **Tam Uyumluluk Cephesi & Controller Akışı (`mna/engine.go`, `mna/convert.go`, `solver/preroll.go`, `controller_mna.go`):** `UpdateCircuit`/`StepCurrent`, alt-adım adımlı arka plan `PreRoll`, AC `MeterValues`, `SemiStates`, `ActiveCompPaths`/`ActiveWires`, `EstimateFrequency` ve `EstimateDutyCycle` akışları yeni motor üzerinden bağlandı; **29/29** `CU-MNA` testi + köprü ve mevcut tüm `electromechanical`/`sim`/`app` testleri gerilemesiz geçti.
  - **`Elektronik Simülasyonu Varsayımı` (`app_scope.go`, `tab_manager.go`, `settings_sections.ts`, `settings_modal.ts`, `settings_store.ts`, `main.ts`):** `Ayarlar → Simülasyon ve Performans` altına Türkçe özel tooltip'li **`İdeal (Ders Kitabı)`** *(varsayılan)* ve **`Gerçeğe Yakın (Parazitikli)`** seçicisi eklendi; `localStorage` kalıcılığı, açılış senkronizasyonu ve aktif devrede kesintisiz canlı mod geçişi (`SetElectronicAssumption`) sağlandı.
  - **GitHub Actions Linux `-race` CI (`.github/workflows/build.yml`):** Mevcut Windows Wails build akışına dokunulmadan `ubuntu-latest` üzerinde `go vet ./...` ve `CGO_ENABLED=1 go test -race -v ./backend/...` koşan `go-test-race` işi eklendi.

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

- **FAZ 3.2b-1 (`CU-MNA` Çekirdek Entegrasyonu, Varsayım Ayarı & Linux `-race` CI):**
  - **Tek-Repo Saf Go `CU-MNA` Geçişi (`backend/sim/mna/`):** `_import_mna/` altındaki `solver/`, `elements/`, `adapter/` ve `tests/` paketleri yerel `replace` eklenmeden `github.com/mkkurisu/cu-sim/backend/sim/mna/...` modül yollarıyla taşındı; GPLv3 + Falstad (`pfalstad/circuitjs1` / `mkkurisu/circuitjs1-CU-MNA`) atıfları korundu, geçici `_import_mna/` klasörü silindi.
  - **Tam Uyumluluk Cephesi & Controller Akışı (`mna/engine.go`, `mna/convert.go`, `solver/preroll.go`, `controller_mna.go`):** `UpdateCircuit`/`StepCurrent`, alt-adım adımlı arka plan `PreRoll`, AC `MeterValues`, `SemiStates`, `ActiveCompPaths`/`ActiveWires`, `EstimateFrequency` ve `EstimateDutyCycle` akışları yeni motor üzerinden bağlandı; **29/29** `CU-MNA` testi + köprü ve mevcut tüm `electromechanical`/`sim`/`app` testleri gerilemesiz geçti.
  - **`Elektronik Simülasyonu Varsayımı` (`app_scope.go`, `tab_manager.go`, `settings_sections.ts`, `settings_modal.ts`, `settings_store.ts`, `main.ts`):** `Ayarlar → Simülasyon ve Performans` altına Türkçe özel tooltip'li **`İdeal (Ders Kitabı)`** *(varsayılan)* ve **`Gerçeğe Yakın (Parazitikli)`** seçicisi eklendi; `localStorage` kalıcılığı, açılış senkronizasyonu ve aktif devrede kesintisiz canlı mod geçişi (`SetElectronicAssumption`) sağlandı.
  - **GitHub Actions Linux `-race` CI (`.github/workflows/build.yml`):** Mevcut Windows Wails build akışına dokunulmadan `ubuntu-latest` üzerinde `go vet ./...` ve `CGO_ENABLED=1 go test -race -v ./backend/...` koşan `go-test-race` işi eklendi.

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

- **FAZ 3.2b-1 (`CU-MNA` Çekirdek Entegrasyonu, Varsayım Ayarı & Linux `-race` CI):**
  - **Tek-Repo Saf Go `CU-MNA` Geçişi (`backend/sim/mna/`):** `_import_mna/` altındaki `solver/`, `elements/`, `adapter/` ve `tests/` paketleri yerel `replace` eklenmeden `github.com/mkkurisu/cu-sim/backend/sim/mna/...` modül yollarıyla taşındı; GPLv3 + Falstad (`pfalstad/circuitjs1` / `mkkurisu/circuitjs1-CU-MNA`) atıfları korundu, geçici `_import_mna/` klasörü silindi.
  - **Tam Uyumluluk Cephesi & Controller Akışı (`mna/engine.go`, `mna/convert.go`, `solver/preroll.go`, `controller_mna.go`):** `UpdateCircuit`/`StepCurrent`, alt-adım adımlı arka plan `PreRoll`, AC `MeterValues`, `SemiStates`, `ActiveCompPaths`/`ActiveWires`, `EstimateFrequency` ve `EstimateDutyCycle` akışları yeni motor üzerinden bağlandı; **29/29** `CU-MNA` testi + köprü ve mevcut tüm `electromechanical`/`sim`/`app` testleri gerilemesiz geçti.
  - **`Elektronik Simülasyonu Varsayımı` (`app_scope.go`, `tab_manager.go`, `settings_sections.ts`, `settings_modal.ts`, `settings_store.ts`, `main.ts`):** `Ayarlar → Simülasyon ve Performans` altına Türkçe özel tooltip'li **`İdeal (Ders Kitabı)`** *(varsayılan)* ve **`Gerçeğe Yakın (Parazitikli)`** seçicisi eklendi; `localStorage` kalıcılığı, açılış senkronizasyonu ve aktif devrede kesintisiz canlı mod geçişi (`SetElectronicAssumption`) sağlandı.
  - **GitHub Actions Linux `-race` CI (`.github/workflows/build.yml`):** Mevcut Windows Wails build akışına dokunulmadan `ubuntu-latest` üzerinde `go vet ./...` ve `CGO_ENABLED=1 go test -race -v ./backend/...` koşan `go-test-race` işi eklendi.

---

## 4. FAZ 3.1 Tamamlanan Özellikler (Elektrik-Elektronik Modülü & Canlı Osiloskop)
- **Saf Go MNA Çözücüsü (`backend/sim/mna/`):**
  - Harici kütüphane olmadan kısmi pivotlu (partial pivoting) LU ayrıştırma (`matrix.go`) ve topoloji/anahtar/diyot iletim durumu değişmedikçe $G$/LU çarpan önbellekleme (`CacheHits` / `FactorCount`).
  - Kondansatör ($C$) ve Bobin ($L$) için alt adımlı (`5µs–100µs`) Backward Euler eşdeğer modelleri (`stamps.go`), Diyot/LED ($V_f \approx 0.7\text{V} / 2.0\text{V}$) iletim-kesim iterasyonu ve KCL tabanlı işaretli kablo kol akımı çözücüsü (`wire_flow.go`).
  - Devrede `gnd` düğümü olmadığında çökmeden kaynak negatif ucunu geçici 0V referansı kabul etme ve kullanıcıya nazik uyarı (`TickSnapshot.Warning`) iletme; mevcut `electromechanical` KCL çözücüsü ve Sanal Tesis tamamen korundu (`controller_mna.go`).
- **Elektrik-Elektronik Modülü & Temel Palet (`palette_electronics.ts`, `symbols_electronics.ts`, `current_flow.ts`):**
  - `Elektrik-Elektronik` sekmesinde tam çalışma alanı aktifleştirildi; `dc_source`, `ac_source`, `gnd`, `resistor`, `capacitor`, `inductor`, `diode`, `led`, `switch_spst`, `ammeter`, `voltmeter` ANSI/DIN/IEC uyumlu semboller, 2 pinli Falstad sürükleme, standart önekli ID'ler (`src_v1`, `gnd_1`, `res_r1`, `cap_c1`, `ind_l1`, `dio_d1`, `led_1`, `sw_s1`, `meas_v1`, `meas_a1`) ve canlı sürgüler eklendi.
  - LED ileri akımıyla orantılı parlaklık halosu, simülasyonda tıklanabilir SPST anahtar ve `CurrentFlowAnimator` ile gerçek kol akımı yönü/hızında (AC devrelerde frekansa bağlı ileri-geri salınımlı) `accentColor` akım noktaları eklendi.
- **Probsuz Çok Segmentli Canlı Osiloskop (`oscilloscope.ts`, `oscilloscope_draw.ts`, `oscilloscope_metrics.ts`, `app_scope.go`):**
  - Yalnızca osiloskop açıkken ve durdurulmamış hedefler için Go alt adımlarından toplanan `V(t)` / `I(t)` örnekleri `SetScopeWatch` üzerinden 60 FPS `sim:tick` paketine tamponlandı.
  - Her segmentte aç/kapa (`V` / `I`) toggle butonları, canlı **`Vrms`**, **`Vpp`**, **`Irms`** ve **`Frekans (Hz / DC)`** ölçüm değerleri, `+ Yakınlaştır` / `- Uzaklaştır` (`0.2ms–500ms/div`) ve `⏸ Durdur / ▶ Devam Et` kontrolleri eklendi.
- **FAZ 3.1r1 Düzeltmeleri (Zaman Ölçeği, Akıcı Tetikleme, Anahtar & Akım Görünürlüğü):**
  - `electronics` sekmeleri için `electromechanical` hızlarına (`0.1x/1x/2x/5x`) dokunmadan Falstad tarzı **Elektronik Zaman Ölçeği** (`1 ms/s`–`100 ms/s`, `1x`, varsayılan `10 ms/s`) ve `round6`/`round8` hassasiyet eklendi; 50 Hz stroboskopik donma çözüldü.
  - Osiloskop geçmiş tamponu `20.000` örneğe çıkarıldı, **Serbest Akış / Tetikleme (Trigger)** modu, orta-seviye histerezisli (Schmitt-trigger + lineer enterpolasyon) frekans ölçümü (yarım dalga `50 Hz` / tam dalga köprü `100 Hz`) ve **`Ctrl + Tekerlek` / `Ctrl + Shift + Tekerlek`** segment bazlı zoom eklendi.
  - `switch_spst` açık konumundaki yatay çizgi bug'ı giderildi; ayrı `gnd` sembolleri arasında KCL toprak dönüş akımı sağlandı ve `electronics` sekmelerinde `Sanal Tesis` butonu/paneli tamamen gizlendi.
- **FAZ 3.1r2 Düzeltmeleri, Falstad UX Paketi & Yeni Temel Elemanlar:**
  - **Kablo Akımı Hibrit Ağaç + Önbellekli Laplacian KCL Çözücüsü (`wire_flow.go`, `wire_flow_mesh.go`):** Paralel/döngü bakır yolları, çoklu `gnd` sembolleri arasındaki fiziksel dönüş telleri, bacak T-bağlantıları ve 3 pinli eleman akımları her alt adımda eksiksiz çözülür (`I_wire == I_R == I_L`).
  - **Osiloskop Geliştirmeleri (`oscilloscope*.ts`, `oscilloscope_cursor.ts`):** `Vmax` ve `Imax` başlık metrikleri, saf dirençte `V` ve `I` çakışmasını çözen kesikli `I(t)` çizgisi (`[5, 3]`), tüm açık segmentlerde senkron dikey imleç (`t`, `V`, `I` anlık okuma) ve segmente tıklanınca tuvalde eleman/kablo seçimi eklendi.
  - **Falstad Tarzı UX Paketi (`voltage_color.ts`, `elec_hud.ts`, `elec_control_panel.ts`, `settings_sections.ts`):** `Ayarlar → Görünüm` altında açılıp kapatılabilen **Gerilim Renklendirme** (`+Yeşil` / `0V Gri` / `−Kırmızı` yumuşak geçiş), sağ alt sabit yarı saydam canlı eleman/güç (`P`) bilgi kutusu ve `electronics` sağ kenarında sürekli **Simülasyon Hızı (`0.5 ms/s – 1x`)** ile bağımsız **Akım Noktası Hızı** paneli eklendi.
  - **Yeni Temel Elektronik Elemanları (`stamps.go`, `symbols_electronics_extra.ts`, `properties_electronics.ts`, `slider_defs.ts`):** `dc_current_source` (`src_i1`), 3 pinli sürgülü `potentiometer` (`res_pot1`, `R_aw = R·p`, `R_wb = R·(1−p)`), `pwm_source` (`src_pwm1`, `Vhigh/Vlow/Hz/Duty`) ve `dc_source` için opsiyonel **`İç Direnç (rInt, Ω)`** eklendi.
- **FAZ 3.1r3 Düzeltmeleri (Diyot İletimi, Yüksek Frekans & Osiloskop İyileştirmeleri):**
  - **Diyot İletim/Yüzen Düğüm & Canlı Temizlik (`stamps.go`, `stamps_eval.go`, `engine.go`, `engine_output.go`):** `diodeOffG` (`1e-13 S`) `gmin` (`1e-9 S`) altında tutularak açık katotta ters gerilim sızıntısı önlendi; izole/açık uçlu diyot/LED durumları anlık sıfırlandı ve yeşil/parlaklık yalnızca son alt adımın gerçek iletim + ileri akımına (`I > 1 µA`) bağlandı.
  - **Adaptif Yüksek Frekans Çözünürlüğü (`engine_output.go`, `engine.go`, `controller_mna.go`):** Periyot başına ≥ 56 alt adım (`min 0.5 µs`) ve PWM kenar tetiklemeli örnekleme ile `4 kHz` kare dalga dik ve doğru frekansla (`±%2`) yakalandı.
  - **Osiloskop & UX (`oscilloscope*.ts`, `netlist.go`, `workspace_mount.ts`, `palette_electronics.ts`):** İşaretli `Vmax / Vmin` ve `Imax / Imin`, sürüklenmeyen sabit `hoverRatio` crosshair, silinen/geri alınan eleman segmentlerinin otomatik temizlenmesi, sessiz `GND` fallback'i (`Warning` şeridi kaldırıldı), temiz `potentiometer` etiketi ve otomatik `wiperPos` sürgüsü eklendi.
- **FAZ 3.1r4 Geliştirmeleri (Kaynak Akım Yönü, Modüler Sürükle-Bırak/Undock Osiloskop, Gelişmiş Ölçümler, Tooltip & Tekerlek):**
  - **Kaynak Akım İşareti & `-0.0` Temizliği (`source_sign.go`, `oscilloscope_format.ts`, `symbols_elec_label.ts`):** Bağımsız kaynaklarda (`dc_source`, `ac_source`, `pwm_source`, `dc_current_source`) varsayılan akım yönü **Üreteç (`+` ucundan çıkan akım pozitif)** yapıldı; `Ayarlar → Simülasyon` altına `Kaynak Akım Yönü (Üreteç + / SPICE Pasif -)` seçeneği eklendi ve tüm sayısal biçimlendiricilerde `-0.0` temizlendi.
  - **Sürükle-Bırak Osiloskop Yerleşimi, Otomatik `Undock`/`Dock` & Satır Yüksekliği (`oscilloscope_layout.ts`, `oscilloscope_drag.ts`, `oscilloscope.ts`):** `⋮⋮` tutamacıyla alt/üst yeni satır ve sağ/sol yatay bölme önizlemeli yerleştirme, tuvale bırakınca otomatik yüzen pencere (`Undock`), geri sürükleyince/Sabitle ile `Dock`, bağımsız satır yükseklik ayarı (`76px–440px`) ve köşelerden boyutlandırılabilir yüzen pencereler eklendi.
  - **Temiz Başlık, Kenar Ölçümleri, Güç Kanalı (`P`) & Müfredat Ölçümleri (`oscilloscope_draw.ts`, `oscilloscope_metrics.ts`):** Taşmayan tek satır başlık, sol/sağ canvas içi yarı saydam `Vmax/Vmin` ve `Imax/Imin` etiketleri, anlık güç (`P`) kanalı + `Pavg`, tam periyot integralli `Vavg/Iavg`, `Duty Cycle %` ve `Faz Açısı (°)` eklendi.
  - **Sağ Tık Bağlam Menüsü, `Birleştir`, `CSV` & `Özellikler...` (`oscilloscope_menu.ts`, `oscilloscope_props.ts`):** Alt menülü `Birleştir (Combine)` + `Segmentleri Ayır`, `Dikey Ölçek (Auto / Max Scale / Manual)`, `Sıfırla`, Wails/tarayıcı `CSV Dışa Aktar...` ve `Varsayılan Olarak Kaydet` destekli `Özellikler...` modalı eklendi.
  - **Merkezi Özel Tooltip & Global Slider Tekerlek (`tooltip.ts`, `sliders.ts`):** Tarayıcı `title` baloncukları kaldırılarak koyu/açık temalı merkezi `TooltipManager` (`data-tooltip` + canvas kenar etiketi manual tooltip) ve tüm `<input type="range">` sürgülerinde `Shift + Tekerlek` hassas adımlı tekerlek kontrolü aktif edildi.
- **FAZ 3.1r5 Düzeltmeleri (Uzun Geçmiş Min/Max Osiloskop, Renk Seçici, Zoom Kilidi & Açık Devre Akım Kaynağı):**
  - **Çift Katmanlı Osiloskop Tamponu & 60 FPS Piksel Sütunu Seyreltme (`oscilloscope_buckets.ts`, `oscilloscope_draw.ts`, `oscilloscope_segment.ts`):** Son `8000` ham örneğe ek olarak `30 s` (`30.000` adet `1 ms` kova) `min/max/avg` özet tamponu ve piksel sütunu başına en fazla 2 (`min/max`) tepe çizen seyreltme ile `500 ms/div` ölçekte dahi kesintisiz ve 60 FPS çizim sağlandı; metrik hesapları 10 Hz önbelleğe alındı.
  - **Açık Devre & Compliance `dc_current_source` + Büyük Birimler (`current_source.go`, `oscilloscope_format.ts`, `symbols_elec_label.ts`):** Açık uçlu akım kaynağında yapay sızıntı/megavolt patlaması giderildi (`V=0, I=0`), yüksek yüklerde `±100 V` uygunluk gerilimi (compliance) sınırlaması ve `kV/MV/kW/MW/kA` birim ölçeklemesi eklendi.
  - **Kararlılık & Arayüz Düzeltmeleri (`settings_modal.ts`, `main.ts`, `main.go`, `scope_ux.css`, `properties_*.ts`):** Özel vurgu rengi seçicisine `Uygula` butonu eklenerek sürüklemede WebView2 çökmesi giderildi; `main.ts` + `windows.Options` ile WebView2 sayfa zoom'u kilitlendi (`Ctrl+Wheel` tuval/osiloskop zoom'u korunarak); yan yana segment başlıkları taşma/çakışma yapmayacak şekilde esnek sarıldı ve tüm sayısal `<input type="number">` alanlarına `step="any"` uygulandı.
- **FAZ 3.1r6 Düzeltmeleri (Tek Monoton Saat, Viewport Zoom/Pan, Kalem Kaldırma & Arka Plan Pre-Roll):**
  - **Tek Monoton Saat & Sıra Koruması (`controller*.go`, `mna/engine.go`, `simulation.go`, `workspace_mount.ts`):** Hem üst bar `T` / `simTime` hem de tüm MNA osiloskop örnekleri (`round7`) aynı `mna.Engine.simTime` saatine kilitlendi; `TickSnapshot.Seq` ile eski/mükerrer anlık görüntüler elendi; `t < lastT` durumunda hem `highRes` (`24.000` örnek) hem `bucket` (`30s`) tamponu birlikte sıfırlanır.
  - **Boşlukta Kalem Kaldırma & Kusursuz Birleşim (`oscilloscope_plot.ts`, `oscilloscope_draw.ts`):** Yalnızca gerçek veri `[tFirst, tLast]` aralığı çizilir, boşluklarda (`dt > max(window*0.05, medianDt*8)`) `moveTo()` ile kalem kaldırılarak sahte düz/çapraz çizgiler önlendi ve pencere geriye taştığında `bucket` ile `highRes` tek yol olarak birleştirildi.
  - **Gerçek Viewport Modeli (`oscilloscope_viewport.ts`, `oscilloscope_drag.ts`, `oscilloscope_segment.ts`):** `Ctrl+Tekerlek` (`Ctrl+Shift+Tekerlek` ince) imlecin altındaki `tCursor` zamanını piksel oranında korur; orta tuş sürükleme (ve duraklatılmışken `Alt+Sol Tık`) ile manuel pan yapılır ve geçmişe bakarken `⏭ Canlı` rozeti görünür.
  - **Arka Plan Pre-Roll, Roll Modu & Kararlı Tetikleme (`mna/preroll.go`, `app_scope.go`, `oscilloscope.ts`):** `electronics` devresi çalışırken her eleman/kablo için son `2s` (`≤2000` örnek) arka planda biriktirilerek `Osiloskopta İzle` tıklandığında geçmişle anında açılır; ilk dolumda soldan sağa roll akışı uygulanır; DC/tekil RC eğrilerinde `Auto-Fallback` ve manuel pan modunda tetikleme kilidi korunur.
- **FAZ 3.1r7 Düzeltmeleri (Tek Dairesel Tamponlu Osiloskop, Kenar Koruyucu Alt-Adım Akışı & T-Düğümü Kablo Akımı):**
  - **Kenar Koruyucu Alt-Adım Akışı (`mna/scope_capture.go`, `mna/engine.go`, `mna/preroll.go`, `controller_mna.go`):** `bucket` yama mimarisi ve naive decimation kaldırıldı; `substeps ≤ 256` iken tüm MNA alt adımları doğrudan, `> 256` iken her aralıkta kronolojik `(min, max)` çifti + PWM kenar geçişleri gönderilerek `3950 Hz` `%50` kare dalgada aliasing önlendi; pre-roll adımı yüksek frekansa uyarlandı (`1/(20·fMax)`).
  - **Tek `Float64Array` Dairesel Tampon & 60 FPS Çizim (`oscilloscope_ring.ts`, `oscilloscope_plot.ts`, `oscilloscope_draw.ts`, `oscilloscope_viewport.ts`):** Her iz için `65.536` örnek kapasiteli tek `ScopeRingBuffer` kullanıldı; `> 2·plotWidth` örnekte yalnızca çizim anında 1 px yatay sütun başına `min/max` aralığı çizilerek mor blok/kesik geçiş sorunu çözüldü, `followLive` sağ kenardan Falstad akışına alındı ve zoom-out üst sınırı ile `[tFirst, tLatest]` kelepçeleme eklendi.
  - **T-Düğümü ve Çoklu Kol Kablo Akımı (`mna/wire_flow.go`, `mna/wire_flow_mesh.go`, `mna/geometry.go`):** Bacak (`lead`) T-bağlantılarındaki erken `islandUF` atlama hatası giderilerek tüm bacak/kablo T-kavşakları eksiksiz bölündü ve `Spanning-Tree / BFS post-order KCL` + Laplacian çözücü ile `C3 || L2` ↔ `R3` birleşimindeki kabloların gerçek akımı (`0.000 A` olmadan) doğrulandı.
- **FAZ 3.2a (Diyot Fizik Düzeltmesi, Zener, BJT, JFET, D/E-MOSFET, Katalog Önayarları & Osiloskop X–Y Modu):**
  - **Topolojik `gMin` Ayrımı & Diyot Modelleri (`topology_gmin.go`, `semiconductors_diode.go`):** Kapalı döngü düğümlerinde `gminLoop = 1e-15 S` (`<< diodeRevG = 1e-12 S`), açık uçlu/yüzen düğümlerde `gminFloat = 1e-9 S` uygulanarak seri ters diyotların gerilimi simetrik (`50/50`) paylaşması ve sıfır akımda ileri diyot üzerinde `-0.70V` / `+0.70V` kalıntısının oluşmaması sağlandı. `Shockley` (`Is = 3.5e-15 A` varsayılan + `pnjlim`), `Pratik`, `İdeal`, `Komple (Vf + rd)` modelleri ve aşırı güç uyarılı `zener_diode` (`Vz`, `Zz`, `Vf`, `PzMax`) eklendi.
  - **Doğrusal Olmayan BJT & FET MNA Çözücüsü (`semiconductors_bjt.go`, `semiconductors_fet.go`, `engine_solve.go`):** `bjt_npn` / `bjt_pnp` (Ebers-Moll + `pnjlim`, `Kesim`/`Aktif`/`Doyum`), `jfet_n` / `jfet_p` (Shockley + Shichman-Hodges) ve `mosfet_n` / `mosfet_p` (`E-MOSFET` / `D-MOSFET` + opsiyonel gövde diyotu) eklendi; canlı çalışma bölgesi, `Vbe`/`Vce`/`Ib`/`Ic`/`Ie`/`Vgs`/`Vds`/`Id`/`gm` (`mS`) değerleri `SemiState` üzerinden `elec_hud_semi.ts` kutusuna aktarıldı.
  - **Katalog Önayarları, Semboller & Ayna (`semiconductor_presets.ts`, `symbols_semiconductors.ts`, `interaction_helpers.ts`):** Tüm yarı iletkenler için katalog önayar açılır listesi (`1N4007`, `1N4148`, `1N4733A`, `BC547B`, `2N2222A`, `2N5457`, `IRFZ44N` vb.), standart 2D Canvas semboller ve `X` / `Y` ekseninde yatay/dikey ayna (`flipX`/`flipY`) eklendi.
  - **Osiloskop X–Y Modu (Curve Tracer) & Yüzen Sürükleme Temizliği (`oscilloscope_xy.ts`, `oscilloscope_drag.ts`, `oscilloscope.ts`):** Dört bölgeli `(0,0)` merkezli `V–I` karakteristik çizimi + Q-noktası göstergesi, iki izli `İz 1 vs İz 2` X–Y modu ve yüzen pencere taşınır/boyutlandırılırken alttaki sabit segment crosshair/tooltip temizliği eklendi.
- **FAZ 3.2a-r1 Düzeltmeleri (Modül Bazlı Favoriler, Çoklu Ada Topraklama, PNP BJT Yakınsama, Slider Çökme Koruması, Akım Noktası Yönü & Etiket Denetimi):**
  - **Modül Bazlı İzole Favoriler (`favorites_store.ts`, `sidebar.ts`, `ui_faz235.css`):** Favoriler `cu-ecad:favorites:v2` anahtarında `ModuleId` bazında (`favoritesByMode`) izole edildi, eski ortak `v1` anahtarı temizlendi ve yıldız simgesi üzerindeki sayı (`15`) rozeti kaldırıldı.
  - **Çoklu Ada Topraklama & PNP BJT Yakınsama (`netlist_islands.go`, `netlist.go`, `stamps.go`, `semiconductors_bjt.go`, `engine_solve.go`):** `GND` bulunmayan her bağımsız devre adasına kendi geçici `0 V` referans düğümü atandı ve açık-uçlu kontrolleri bakır düğüm bazında ayrıştırıldı; BJT Newton-Raphson çözücüsüne çift yönlü `limitBJTJunction`, yineleme bazlı sönümleme (under-relaxation) ve `120` iterasyon desteği eklenerek saf DC'deki PNP salınımı giderildi.
  - **Eşzamanlılık Koruması, Derin Kopya & Sürgü Throttle (`models/clone.go`, `app_safe.go`, `app.go`, `sim/controller_safe.go`, `mna/engine.go`, `ui/slider_throttle.ts`):** `Project.Clone()` derin kopyası, `App.mu` / `mna.Engine.mu` kilitleri ve tüm simülasyon/Wails metodlarında `recover()` koruması ile hızlı canlı sürgü değişimlerinde yaşanan eşzamanlı map çökmesi engellendi; frontend'de `40 ms` `SliderPropDispatcher` + `inFlight` kilidi eklendi.
  - **Akım Noktası Yönü & Etiket Konumu Denetimi (`engine_output.go`, `current_flow.ts`, `pin_drag.ts`, `wire_jumps.ts`, `symbols_electronics.ts`, `symbols_labels.ts`):** Kaynak içi akım noktaları üreteç modunda `[1, 0]` (`-` → `+`) olarak hizalandı, `+`/`−` glifleri akım yolu ekseninden temizlenip kırmızı çakışma giderildi, yalnızca `VAC` hatların AC salınımı yapması sağlandı; tüm elektronik/elektromekanik eleman etiket ve alt değerleri (özellikle 3 pinli yarı iletkenlerde `x + r + 8`) dönme ve ayna yönlerine göre pin/gövde dışına alındı.
- **FAZ 3.2a-r2 Düzeltmeleri (Osiloskop 60 FPS, Sağ-Kenar Kilitli Zoom, P-MOSFET / JFET / BJT Fizik & T-Bağlantı Kararlılığı):**
  - **P-MOSFET / PNP Pin Düzeni & Pin Harfleri (`palette_semiconductors.ts`, `symbols_semiconductors.ts`, `symbols_elec_label.ts`, `pin_drag.ts`):** `mosfet_p` (`S` üstte, `D` altta) ve `bjt_pnp` (`E` üstte, `C` altta) standart yüksek-taraf şematik yönüne alındı; 3 pinli tüm yarı iletkenlerde döndürme/aynalama uyumlu **`B/C/E`** ve **`G/D/S`** pin harfleri eklendi.
  - **Yüzen Gate, JFET Kelepçesi & BJT Doyum (`semiconductors_fet.go`, `semiconductors_jfet.go`, `semiconductors_bjt.go`, `topology_gmin.go`):** Gate–Source arasına `100 MΩ` (`1e-8 S`) sızıntı iletkeni ve Gate düğümüne `gminLoop` uygulanarak boşta kalan Gate'in Source potansiyelinde (`Kesim`) kalması sağlandı, ters-kanal/bölge/telemetri tutarlılığı düzeltildi; JFET Gate–Source/Gate–Drain ileri polarmada diyot kelepçesi + `|Vgs| <= 0.7 V` kanal sınırı eklendi; BJT `|Vce| <= vceSat + 0.05 V` iletiminde `Doyum` etiketlendi.
  - **2 px T-Bağlantı & Topoloji Değişiminde Temiz DC Çözüm (`netlist.go`, `geometry.go`, `lead_geometry.go`, `wire_geometry.ts`, `engine.go`, `engine_solve.go`):** Hem Go netlist hem frontend geometride `<= 2 px` Öklid pin-on-wire T-bağlantısı sağlandı; `UpdateCircuit` topoloji hash'i değiştiğinde doğrusal olmayan eleman önbellekleri temizlenerek Gmin/kaynak basamaklı temiz DC çalışma noktası çözüldü.
  - **Osiloskop 60 FPS IPC & Çizim Optimizasyonu (`simulation.go`, `controller_scope.go`, `preroll.go`, `oscilloscope*.ts`):** Yalnızca aktif hedeflere 30 Hz (`~33 ms`) `ScopeSeries` (`t, v, i` düz diziler, `<= 160` nokta/paket) ve `<= 1024` nokta RAM ön-tamponu uygulandı; metrik/DOM güncellemeleri `110 ms` (~9 Hz) önbelleklendi, tek paylaşılan `requestAnimationFrame` döngüsü + `OffscreenCanvas` ızgara önbelleği + piksel başına 1 `(min, max)` çifti kullanıldı; zoom canlı modda sağ kenara (`tLatest`) kilitlendi, orta tuşla pan `<= tLatest` ile sınırlandı ve boş sol bölgeye soluk `0V/0A` taban çizgisi eklendi.

- **FAZ 3.2b-1 (`CU-MNA` Çekirdek Entegrasyonu, Varsayım Ayarı & Linux `-race` CI):**
  - **Tek-Repo Saf Go `CU-MNA` Geçişi (`backend/sim/mna/`):** `_import_mna/` altındaki `solver/`, `elements/`, `adapter/` ve `tests/` paketleri yerel `replace` eklenmeden `github.com/mkkurisu/cu-sim/backend/sim/mna/...` modül yollarıyla taşındı; GPLv3 + Falstad (`pfalstad/circuitjs1` / `mkkurisu/circuitjs1-CU-MNA`) atıfları korundu, geçici `_import_mna/` klasörü silindi.
  - **Tam Uyumluluk Cephesi & Controller Akışı (`mna/engine.go`, `mna/convert.go`, `solver/preroll.go`, `controller_mna.go`):** `UpdateCircuit`/`StepCurrent`, alt-adım adımlı arka plan `PreRoll`, AC `MeterValues`, `SemiStates`, `ActiveCompPaths`/`ActiveWires`, `EstimateFrequency` ve `EstimateDutyCycle` akışları yeni motor üzerinden bağlandı; **29/29** `CU-MNA` testi + köprü ve mevcut tüm `electromechanical`/`sim`/`app` testleri gerilemesiz geçti.
  - **`Elektronik Simülasyonu Varsayımı` (`app_scope.go`, `tab_manager.go`, `settings_sections.ts`, `settings_modal.ts`, `settings_store.ts`, `main.ts`):** `Ayarlar → Simülasyon ve Performans` altına Türkçe özel tooltip'li **`İdeal (Ders Kitabı)`** *(varsayılan)* ve **`Gerçeğe Yakın (Parazitikli)`** seçicisi eklendi; `localStorage` kalıcılığı, açılış senkronizasyonu ve aktif devrede kesintisiz canlı mod geçişi (`SetElectronicAssumption`) sağlandı.
  - **GitHub Actions Linux `-race` CI (`.github/workflows/build.yml`):** Mevcut Windows Wails build akışına dokunulmadan `ubuntu-latest` üzerinde `go vet ./...` ve `CGO_ENABLED=1 go test -race -v ./backend/...` koşan `go-test-race` işi eklendi.

---

## 5. Sonraki Aşamalar ve Gelecek Vizyon Kararları
- **FAZ 3.2 (Yarı İletkenler, Güç Elektroniği, Trafo & 1~ Motor + İleri Osiloskop Analizleri):**
  - Diyot model seçimi (İdeal / Pratik / Komple) & Zener ($V_Z, Z_Z$), BJT (NPN/PNP, $\beta$, $V_{BE}=0.7\text{V}$, $V_{CE\text{sat}}=0.3\text{V}$), JFET & D-MOSFET (Shockley $I_D = I_{DSS}(1 - V_{GS}/V_P)^2$), E-MOSFET ($I_D = k(V_{GS}-V_T)^2$), IGBT, SCR / GTO / DIAC / TRIAC, Optokuplör, `78XX` / `LM317` regülatör, 1 Fazlı Trafo (İdeal + Eşdeğer Devre $R_1,X_1,R_c,X_m,R_2,X_2$ + Orta Uçlu CT) ve 1~ Asenkron Motor + Güç Faktörü Kompanzasyonu + Hibrit Kuplaj.
  - **Gelişmiş Osiloskop Modları:** Osiloskop için **X–Y Modu (`V vs I` Curve Tracer)** ve **Frekans Spektrumu (FFT / Log Spectrum)** analiz ekranları; 3 fazlı elemanlarda (`src_3ph`, 3 faz motor/trafo vb.) `Osiloskopta İzle` seçildiğinde, otomatik olarak yan yana 3 segment (`Q1-L1`, `Q1-L2`, `Q1-L3`) halinde 0° / -120° / +120° faz açılı dalgaların açılması.
- **FAZ 4 (Sanal PLC — Siemens S7-200 CPU 224XP Standardı):**
  - 14 DI / 10 DO (`I0.0–I1.5`, `Q0.0–Q1.1`), 2 AI / 1 AQ (`AIW/AQW`), 2 analog pot (`SMB28/29`), gerçek PII→Program→PIQ tarama döngüsü, `RUN/TERM/STOP`, LAD editörü (`| |`, `|/|`, `|P|`, `|N|`, `( )`, çoklu bit `(S) N` / `(R) N`), `SM0.0–SM0.5` özel hafıza bitleri, S7-200 adres-çözünürlük tablolu `TON / TONR / TOF` (`T0–T255`) ve `CTU / CTD / CTUD` (`C0–C255`) blokları; ileride Modbus TCP / Siemens S7 gerçek PLC köprüsü.
- **FAZ 5 (Otomatik 2D Pano Yerleşimi & BOM):** Tuvaldeki devreden tek tıkla DIN rayı üzerine otomatik pano yerleşimi ve dışa aktarılabilir Malzeme Listesi (BOM) üretimi.
- **FAZ 6 (Kilitlenmeyen Eğitim Modu & Eksik Eleman):** Dersleri kilitlemeyen serbest müfredat ağacı + tamamlanma rozetleri + *"Serbest İnceleme"*, *"Eksik Elemanı Yerine Koy"* ve *"Arıza Bulma"* alt modları (`konu.md` + `devre.json` harici ders dokümanları ile).
