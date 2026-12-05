# CU-ECAD — Proje Durum Özeti (`PROJECT_STATE.md`)

**Güncel Durum:** FAZ 2.4r3 TAMAMLANDI (FAZ 3'E HAZIR) — Kablo Atlama Yayı Z-Order & Yön Düzeltmesi, Dışa Aktarmada Pin Gizleme / Yalnızca Gerçek Düğüm Noktası, 1/3+ Pinli Elemanlarda Eksenel Pin Uzatma, `Ctrl + Tık` Çoklu Seçim ve Bağlam Menüsü `Sürgü Ekle` Temizliği TAMAMLANDI  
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
    "updatedAt": "2026-12-04T21:00:00Z"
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

## 3. FAZ 2.2 – FAZ 2.3.5 Tamamlanan Özellikler & Fizik Kalibrasyonları
- **Markalama (`CU-ECAD`), Merkezi Sürüm Sabiti & Üst Menü Barı (`config/app_info.ts`, `ui/menubar.ts`, `i18n.ts`):**
  - Uygulama adı `CU-ECAD`, sürüm sabiti `APP_VERSION = 'dev-0.0.1'` olarak merkezileştirildi.
  - Üst menü barı **Dosya** (`Aç (.cusim / .cuecad)`, `Kaydet`, `Farklı Kaydet`, `Dışa Aktar .png/.jpg/.pdf`), **Simülasyon** (`Hız 0.1x/1x/2x/5x`, `Akım Gösterimi`, `Sesleri Kapat (Mute)`) ve doğrudan **Ayarlar (⚙)** butonuna sadeleştirildi; `Döndür`, `Sil` ve `Metin` butonları sağ tık bağlam menüsüne taşındı (`R`, `Del` kısayolları korundu).
- **Antigravity Tarzı Ayarlar Penceresi (`ui/settings_modal.ts`, `services/settings_store.ts`):**
  - Sol kenar çubuğunda `Ayarlarda ara...` kutusu, `Genel`, `Görünüm`, `Simülasyon & Performans` (`Düşük Sistem Optimizasyonu` varsayılan **Açık**) ve `Kısayollar` kategorileri ile sol alt sabit `CU-ECAD` / `Versiyon: dev-0.0.1` kimlik kartı eklendi; tercihler `localStorage` üzerinde saklanır.
- **AutoCAD Tarzı Sekmeli Yapı & Go Çoklu Sekme Motoru (`ui/tabbar.ts`, `ui/new_tab_modal.ts`, `workspace/tab_session.ts`, `backend/sim/tab_manager.go`):**
  - Sabit `Başlangıç` sekmesi, modül sekmeleri (`Elektromekanik 1`, `Elektronik 1`), yalnızca açık proje sekmesi varken görünen `+` butonuyla ekran ortasında açılan **Yeni Sekme Aç** modalı ve kapatmada kaydedilmemiş değişiklik uyarısı eklendi.
  - Sekme çubuğundaki dikey scroll kaldırıldı ve render-key diff koruması ile simülasyon çalışırken sekme geçişi/kapatma/açma kilitlenmesi giderildi.
  - `TabManager` her sekme için bağımsız `*Controller` yönetir: `Düşük Sistem Optimizasyonu` açıkken sekme değişiminde önceki sekme duraklatılır; kapalıyken açık sekmeler arka planda kendi goroutine'inde koşar ancak `sim:tick` IPC yayını ve Buzzer sesi **yalnızca aktif sekme** için üretilir. Aktif sekmenin sağına FAZ 2.4 Sanal Tesis paneli için `.virtual-plant-slot` alanı ayrıldı.
- **Sağ Tık Bağlam Menüsü & Özel Min/Max Sürgü Ekleme (`ui/context_menu.ts`, `canvas/interaction.ts`, `ui/slider_add_popup.ts`, `ui/sliders.ts`):**
  - `contextmenu` olayı üzerinden açılan ve `z-index: 9999` ile `document.body` üzerine konumlanan bağlam menüsü eklendi (eleman: `Düzenle`, `Kopyala`, `Döndür (90°)`, `Sil`, `Sürgü Ekle`, `Osiloskopta İzle`, `Bilgi`; kablo: `Kopyala`, `Sil`, `Osiloskopta İzle`; boş tuval: `Yapıştır`, `Metin`; `Başlat`/`Duraklat`/`Sıfırla` ile pano temizlenir).
  - Sürgü kartlarında `preventDefault` tekerlek hassas ayarı (`(Max - Min) / 100` normal adım, `Shift + Tekerlek` 10× ince ayar) eklendi.
- **Probsuz Çok Segmentli Osiloskop, Sıkı Hitbox, Favoriler, `4.8A` Termik & Filigran:**
  - `probes.go` ve palet osiloskop probları tamamen kaldırıldı; alt osiloskop paneli seçilebilir çoklu segmentlere (`+ Yakınlaştır`, `- Uzaklaştır`, `⏸ Durdur / ▶ Devam Et` yalnızca seçili segmente uygulanır) dönüştürüldü.
  - `getCompBodyRect` ile seçim/tıklama hitbox'ı ana gövdeye daraltıldı ve kablo seçimine yüksek öncelik verildi.
  - Palet kategorilerine `★ Favoriler` eklendi; yıldız sıra numarası (`1, 2, 3...`), çıkarılınca otomatik kaydırma, `||` ile sürükle-bırak sıralama ve `localStorage` kalıcılığı sağlandı.
  - Termik röle varsayılan anma akımı `4.8A` yapıldı (`protection.go`, `palette_items.ts`, `properties_fields.ts`, `symbols.ts`, `tooltip.ts`).
  - **Tüm `.png`, `.jpg` ve `.pdf` dışa aktarmalarının sağ alt köşesine çakışmasız `CU-ECAD` / `dev-0.0.1` filigranı eklendi (`export_bounds.ts`, `renderer.ts`).**
- **FAZ 2.4 — Sekme `+` Kuralı, Vektörel `.svg` Dışa Aktarma, Sınır Anahtarı (`limit_switch`) ve Sanal Tesis (`virtual_plant.ts`, `backend/sim/scenarios.go`):**
  - `ui/tabbar.ts`: Aktif sekme `Başlangıç` ekranındayken `+` (yeni sekme) butonu tamamen gizlenir; yalnızca bir proje sekmesi aktifken görünür.
  - Gerçek Vektörel `.svg` Dışa Aktarma (`canvas/svg_context.ts`, `canvas/export_bounds.ts`, `ui/menubar.ts`, `backend/project/export.go`, `backend/app_files.go`): `Dosya → Dışa Aktar` menüsüne `.svg` eklendi; tuvaldeki kablolar, semboller, metinler ve sağ alt `CU-ECAD` / `dev-0.0.1` filigranı gerçek vektörel `<svg>`, `<path>`, `<line>`, `<circle>`, `<rect>`, `<text>` olarak dışa aktarılır.
  - Sınır Anahtarı / Limit Switch (`limit_switch` — `canvas/symbols_limit.ts`, `canvas/palette_items.ts`, `canvas/interaction.ts`, `ui/context_menu.ts`): `Butonlar` kategorisinde 3 pinli (`COM`, `NC`, `NO`), ANSI/DIN/IEC makaralı sembollü eleman eklendi. Simülasyon sırasında tıklanarak manuel test edilebilir (sağ tıktan veya özelliklerden `Yaylı / Momentary` veya `Kalıcı / Latching` seçilebilir) ve Sanal Tesis sensör etiketleriyle otomatik tetiklenir.
  - Sağ Taraf Açılır-Kapanır Sanal Tesis / Senaryo Paneli (`.virtual-plant-slot`, `ui/virtual_plant.ts`, `ui/virtual_plant_draw.ts`, `ui/virtual_plant_draw_extra.ts`, `backend/sim/scenarios.go`): Varsayılan kapalı başlar, sağ kenardaki butonla açılır ve sol kenarından genişliği ayarlanır. Saf HTML5 2D Canvas 60 FPS görselleştirme ve serbest Etiket Eşleştirme (Tag Binding) sunar; tüm fizik hesapları Go `Controller` döngüsünde `dt` ve simülasyon hız çarpanına (`0.1x–5x`) tam senkronize çalışır (`elevator`, `conveyor`, `gate`, `water_tank`).
- **FAZ 2.4r1 — Motor Fren/Frekans Fiziği ve Sanal Tesis Güvenlik Revizyonları (`motor.go`, `motor_6pin.go`, `scenarios_physics.go`, `properties_motor.ts`, `virtual_plant_ui.ts`):**
  - 3 ve 6 uçlu motorlara varsayılan açık (`true`) **Elektromanyetik Fren (Balata)** (`hasBrake`) eklendi (`~0.15s` hızlı duruş); fren kapalıyken atalet yavaşlaması `loadRatio` ile doğru orantılı sürtünmeyle hızlanır; bağlı faz kaynağının frekansı (`freqHz`) ile hedef hız `100 * (freqHz / 50)` olarak ölçeklenir.
  - Sanal Tesis motor dönüşleri ve hareketleri `virtualSpeed` ile senkronize edildi, `Duraklat` durumunda animasyonlar donduruldu ve `Kalıcı (Latching)` sınır anahtarlarının yükselen kenarda kilitli kalması sağlandı.
  - Tüm tesislerde güvenlik payı ve hata ile durdurma (`SimError` + kırmızı toast + tesis uyarı şeridi) eklendi: Asansör mekanik çarpma, Konveyör banttan düşme + opsiyonel `MO2`/`LS3` Pres İstasyonu ezilme koruması, Garaj Kapısı `<= %2` engel kilidi + mekanik zorlama koruması, Hidrofor `>= %15` gerçek alt şamandıra mantığı + taşma koruması + opsiyonel `MO3` tahliye pompası modu.
- **FAZ 2.4r2 — CAD Etkileşimleri, Canlı Düzenleme, Önekli ID Sistemi ve Sıkışma Fiziği:**
  - **Sekme Yatay Kaydırma, Undo/Redo, `.cuecad` ve Modül Ekranları (`tabbar.ts`, `menubar.ts`, `history.ts`, `plc_placeholder.ts`, `app_files.go`):** 11+ sekmede yatay kaydırma + fare tekerleği kaydırma + yeni sekmeye otomatik odaklanma eklendi; her sekmede son 40 işlem izole Undo/Redo (`Ctrl+Z`/`Ctrl+Y`) ile `Kablo (W)` ve `Başlat` ortasına `↶ Geri Al` / `↷ İleri Al` ikon butonları eklendi; `Aç` diyalogu yalnızca `.cuecad` / `.json` olarak sadeleştirildi; `Elektrik-Elektronik`, `Sanal PLC`, `Hibrit Proje` ve `Eğitim & Müfredat` modüllerine faz bazlı "Çok Yakında" ekranı eklendi.
  - **Temiz Dışa Aktarma, Kablo Atlama Yayı & Eleman İçi Akım (`svg_context.ts`, `wire_jumps.ts`, `renderer.ts`, `renderer_effects.ts`, `helpers.go`):** `.svg/.png/.jpg/.pdf` dışa aktarmalarında pin noktaları gizlendi ve SVG `<text>` konum/font/baseline dönüşümü düzeltildi; düğümsüz kablo-kablo ve kablo-pin bacağı kesişimlerine `r = 5px` yarım daire atlama köprüleri eklendi; akım noktaları `activeCompPaths` üzerinden enerjili eleman gövdeleri/bacakları içinde de kesintisiz `accentColor` renginde akacak ve pin noktaları nötr gümüş-gri (`#94a3b8`) çizilecek şekilde ayrıştırıldı.
  - **2 Pinli Falstad Pin Sürükleme & Metin Düzeltmeleri (`pin_drag.ts`, `interaction.ts`, `symbols*.ts`, `context_menu.ts`):** 2 pinli elemanların pininden tutularak eksen boyunca orantılı uzatma/kısaltma ve dik eksende karşı pin sabitken grid yapışmalı döndürme eklendi; `text_note` metni artık gerçekten döner ve sağ tık menüsü yalnızca `Düzenle`, `Kopyala`, `Döndür`, `Sil` gösterir.
  - **Canlı Düzenleme, Global Pano & İngilizce Önekli ID (`id_utils.ts`, `clipboard.ts`, `id_match.go`, `controller.go`):** Simülasyon `Running` durumundayken tüm düzenleme kilitleri kaldırıldı ve mevcut motor hızları/termik ısıları korunarak Go backend'e canlı senkronizasyon sağlandı; global pano `domain` bilgisiyle sekmeler arası kalıcı yapıldı; iç ID'ler `coil_k1`, `cont_k1_1`, `tmr_t1`, `prot_fr1`, `eng_mo1` formatına taşındı ve kopyalama artışı yalnızca aynı öneke sahip elemanlara bakacak şekilde düzeltildi.
  - **Asansör & Garaj Kapısı Mekanik Sıkışma Rampası (`scenarios.go`, `scenarios_physics.go`, `motor.go`, `protection.go`):** Fiziksel sınırda (`%0`/`%100`) zorlanan motor `~2.75s` içinde kayıtlı `loadRatio` ayarını bozmadan efektif yükü `%100 → %300` bandında tırmandırır; uygun termik/sigorta devreyi açarak korur, koruma yoksa `%300` sınırında `SimError` verir (`"HATA: Mekanik sıkışma — Aşırı yük (%300) nedeniyle motor hasar gördü!"`).
- **FAZ 2.4r3 — Kablo Atlama Yayı, SVG Temizliği, Pin Uzatma ve Seçim İyileştirmeleri:**
  - **Z-Order Kablo Atlama Yayı (`wire_jumps.ts`, `renderer.ts`):** Kesişen düğümsüz kablolarda yalnızca sonradan çizilen (üstteki) kablo kendi eksenine göre (`yatay → yukarı`, `dikey → sağa`) `r = 5px` atlama yayı çizer; çizim sırası eklenme sırasına sadık kalarak üstteki yayın kesilmesini önler (tuval ve `.svg/.png/.jpg/.pdf` dışa aktarmalarında birebir aynıdır).
  - **Dışa Aktarmada Pin / Düğüm Ayrımı (`wire_geometry.ts`, `renderer_effects.ts`, `renderer.ts`):** Tüm dışa aktarmalarda eleman bağlantı pin noktaları tamamen gizlenir; yalnızca 3 veya daha fazla elektriksel hattın birleştiği gerçek kavşaklarda (`deg >= 3`) düğüm noktası çizilir.
  - **1 Pinli & 3+ Pinli Eksenel Pin Uzatma (`pin_drag.ts`, `interaction.ts`, `symbols*.ts`):** 2 pinli Falstad pin sürükleme korunurken; 1 pinli (`L1`, `L2`, `L3`, `N`, `PE`) ve 3+ pinli (`motor_3ph`, `motor_3ph_6pin`, `src_3ph`, `contact_3no/nc`, `fuse_3ph`, `thermal_relay`, `cam_switch`, `limit_switch`, `jog_*`) elemanların pinlerinden tutulup yalnızca o pinin çıkış ekseni boyunca minimum gövde sınırının altına inmeden uzatılıp kısaltılabilmesi eklendi.
  - **`Ctrl + Tık` Çoklu Seçim & `Sürgü Ekle` Temizliği (`interaction.ts`, `state.ts`, `context_menu.ts`):** `Ctrl + Tık` ile eleman ve kabloların çoklu seçime eklenip çıkarılması (toggle) ve toplu taşıma/kopyalama/silme/geçmiş desteği sağlandı; sağ tık bağlam menüsünde canlı sürgü parametresi bulunmayan elemanlarda `Sürgü Ekle` seçeneği kaldırıldı.

---

## 4. Sonraki Aşamalar İçin Mimari Kararlar (FAZ 3 ve FAZ 6)
- **FAZ 3 (Hibrit Çözücü + 1~ Motor + Kompanzasyon + Canlı Osiloskop):**
  - Mevcut KCL / [topology.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/topology.go) + [branch_current.go](file:///c:/Users/Kurisu/Documents/Project_CU-SIM/backend/sim/branch_current.go) çözücüsü elektromekanik modül için korunacaktır; yalnızca `electronics` alt ağları MNA matris çözücüsüne bağlanıp kuplaj düğümleri üzerinden haberleşecektir.
  - 1 Fazlı Asenkron Motor (`motor_1ph`), kondansatörler, reaktif güç kompanzasyonu ve canlı osiloskop segmentlerinde gerçek zamanlı RMS/Frekans/`cos φ` ölçüm kutucukları eklenecektir.
- **FAZ 6 (Eğitim & Arıza Bulma Modu):**
  - Hocaların ders dokümanlarıyla uyumlu hazır deney föyleri (`konu.md` + `devre.json`), otomatik devre doğrulama kuralları ve **Arıza Bulma (Troubleshooting)** modu eklenecektir.
