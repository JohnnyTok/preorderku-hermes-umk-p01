# PreOrderKu — Urus pre-order tanpa pening.

Aplikasi web ringkas untuk peniaga kuih dan kek dari rumah yang menerima tempahan melalui
WhatsApp: satu halaman pesanan untuk pelanggan, satu papan pemuka untuk peniaga.
Tiada npm, tiada build — HTML + CSS + JavaScript biasa, serasi dengan VS Code **Live Server**.

- **Folder projek:** `PreOrderKu-Hermes-UMK-P01`
- **Halaman pelanggan:** `index.html`
- **Papan pemuka peniaga:** `dashboard.html`

---

## 1. Fail

| Fail | Tujuan |
|---|---|
| `index.html` | Halaman pesanan pelanggan (menu, bakul, butiran, pengesahan) |
| `order.js` | Logik pesanan: muat menu, bakul, pengiraan, hantar, skrin pengesahan |
| `dashboard.html` | Papan pemuka peniaga (penapis, ringkasan item, kad pesanan, tindakan) |
| `dashboard.js` | Logik papan pemuka: PIN sesi, panggilan API admin, kemas kini status |
| `style.css` | Tema krim & karamel, mobile-first (360 px), butang besar |
| `config.js` | URL API untuk ujian setempat (**URL sahaja — tiada rahsia**) |
| `config.example.js` | Templat URL dengan pemegang tempat |
| `README.md` | Dokumen ini |

> **Penting:** `config.js` dihantar ke pelayar. Jangan sekali-kali masukkan kunci API, token,
> kata laluan atau kredensial ke dalam mana-mana fail di sini. Semua akses sensitif mesti
> melalui proksi pelayan, bukan dari pelayar.

---

## 2. Jalankan secara setempat

### Pilihan A — VS Code Live Server (disyorkan)

1. Buka folder ini dalam VS Code.
2. Pasang sambungan **Live Server** (Ritwick Dey).
3. Klik kanan `index.html` → **Open with Live Server** → `http://127.0.0.1:5500/index.html`.

### Pilihan B — pelayan statik ringkas

```bash
python -m http.server 5500
# buka http://127.0.0.1:5500/index.html
```

Jangan buka melalui `file://` — pelayar menyekat panggilan rentas asal daripada `file://`.

---

## 3. Konfigurasi API

`config.js` menunjuk ke webhook **ujian** n8n untuk ujian setempat:

```js
window.PREORDERKU_CONFIG = {
  API_BASE: {
    menu:  "https://<HOS_N8N>/webhook-test/preorderku-menu-umk-p01",   // GET
    order: "https://<HOS_N8N>/webhook-test/preorderku-order-umk-p01",  // POST
    admin: "https://<HOS_N8N>/webhook-test/preorderku-admin-umk-p01"   // POST
  },
  TIMEOUT_MS: 60000,
  CURRENCY: "RM"
};
```

| URL | Kaedah | Digunakan oleh |
|---|---|---|
| `/webhook-test/preorderku-menu-umk-p01` | GET | `order.js` — memuatkan menu + tetapan |
| `/webhook-test/preorderku-order-umk-p01` | POST (form-urlencoded) | `order.js` — menghantar pesanan |
| `/webhook-test/preorderku-admin-umk-p01` | POST (form-urlencoded) | `dashboard.js` — `senarai` / `kemas_status` |

**Webhook ujian** hanya hidup semasa editor n8n mendengar: buka workflow berkenaan →
**Execute workflow** → baru buka/refresh halaman ini. Untuk produksi, tukar kepada
`/webhook/...` selepas workflow diterbitkan, dan salin `config.example.js` sebagai asas.

### CORS

Workflow n8n dihadkan kepada asalan Live Server sahaja:
`http://127.0.0.1:5500` dan `http://localhost:5500`. Jika anda guna port lain
(contoh `python -m http.server 8123`), tambah asalan itu pada `allowedOrigins` nod Webhook.

> **Belum disahkan:** header tersuai `X-Admin-Pin` mencetuskan **preflight CORS** (`OPTIONS`).
> Sama ada n8n menjawab preflight itu belum diuji dalam sesi ini. Jika papan pemuka gagal
> dengan ralat CORS, laluan yang betul ialah proksi pelayan (lihat bahagian 6), bukan
> melonggarkan CORS.

---

## 4. Halaman pelanggan (`index.html`)

1. **Muat menu** — `GET` menu API; tunjuk tulang loading, ralat + butang “Cuba lagi”.
2. **Kad menu** — nama, harga/unit, dropdown perisa (jika ada), butang `−` / `+`, “Tambah item”.
3. **Bakul** — senarai item, kuantiti × harga, butang buang; jumlah dikira semula.
4. **Butiran** — nama, telefon (`inputmode="tel"`), tarikh pickup (minimum = hari ini +
   `min_hari_tempahan`), slot pickup (butang chip), deposit/penuh, catatan (maks 300),
   persetujuan PDPA, honeypot `website` tersembunyi.
5. **Ringkasan harga langsung** — Jumlah / Deposit / Baki, dikira dari harga menu (paparan sahaja;
   pelayan mengira semula dan itulah nilai rasmi).
6. **Hantar** — `POST` `application/x-www-form-urlencoded` dengan
   `nama, telefon, tarikh_pickup, slot_pickup, jenis_bayaran, items_json, catatan, setuju_pdpa, website`.
   `items_json` dihantar sebagai **string JSON**: `[{"menu_id":4,"perisa":"","kuantiti":2}]`.
   Butang dilumpuhkan + spinner semasa menghantar.
7. **Skrin pengesahan** — `no_order` besar, ringkasan, jumlah, deposit, baki, tarikh & slot,
   nota “📸 Sila screenshot skrin ini”, dan butang **Hantar resit di WhatsApp** ke
   `https://wa.me/<no_whatsapp_peniaga>?text=...` — teks mengandungi **nombor pesanan sahaja**,
   dengan peringatan untuk melampirkan gambar resit.

**Pengesahan pihak klien:** bakul tidak kosong, nama wajib, telefon format Malaysia,
tarikh ≥ minimum, slot dipilih, catatan ≤300, PDPA ditanda. Ralat dipaparkan sebaris di bawah medan.

---

## 5. Papan pemuka peniaga (`dashboard.html`)

- **PIN admin** disimpan **hanya dalam `sessionStorage`** (`preorderku_admin_pin`) dan dihantar
  sebagai header `X-Admin-Pin`. Ia bukan pengesahan sebenar — pelayan/proksi mesti mengesahkannya.
- **Penapis:** Hari ini · Esok · 7 hari · Semua belum diambil · butang **Muat semula**.
- **Ringkasan item:** kuantiti dijumlahkan daripada teks `ringkasan_item`
  (contoh `Kek Coklat Moist (Original) × 2`) — anggaran untuk perancangan penyediaan.
- **Kad pesanan:** `no_order`, nama, slot, ringkasan item, jumlah, baki, catatan, status, dan
  lencana **“⚠ Menunggu resit”** / **“✅ Bayaran disahkan”** / “✖ Bayaran ditolak”.
- **Tindakan:** Sahkan bayaran (`status_bayaran=disahkan`), Siap, Diambil, Batal (dengan
  pengesahan `confirm()`), dan pautan WhatsApp kepada pelanggan (dibina daripada nombor telefon
  pesanan itu).
- Semua tindakan memanggil Admin API dengan `aksi=kemas_status&no_order=...&status=...`.

---

## 6. Keselamatan & pengeluaran

| Perkara | Keadaan sekarang | Sebelum produksi |
|---|---|---|
| Pengesahan webhook | `Authentication: none` (ujian sintetik) | Header/Basic Auth pada nod Webhook |
| PIN admin | header `X-Admin-Pin`, sessionStorage | sahkan di **proksi pelayan**; jangan percaya pelayar |
| CORS | dua asalan Live Server | hadkan kepada domain sebenar sahaja |
| Data pelanggan | telefon disimpan dalam jadual | dasar privasi PDPA, had akses, log audit |
| Nombor pesanan | `PO-####` | pastikan unik & tidak boleh diramal jika perlu |

**Proksi pelayan (disyorkan untuk produksi):** pelayar → proksi anda (mengesahkan PIN/sesi) →
webhook n8n dengan kredensial sebenar. Dengan cara ini tiada rahsia dalam `config.js`, dan
preflight CORS diselesaikan oleh proksi anda sendiri.

---

## 7. Penyelesaian masalah

| Gejala | Punca / tindakan |
|---|---|
| “Menu tidak dapat dimuatkan” | Webhook ujian tidak mendengar → klik **Execute workflow** di n8n |
| “Tidak dapat menghubungi pelayan” semasa hantar | Sama seperti di atas, atau asalan CORS tidak dibenarkan |
| Papan pemuka kosong | Pastikan `aksi=senarai` berjaya; semak julat tarikh penapis |
| Ralat CORS pada papan pemuka | Header `X-Admin-Pin` mencetuskan preflight — guna proksi pelayan |
| Gaya tidak dimuatkan | `style.css` mesti berada dalam folder yang sama |
| Tarikh tidak boleh dipilih | `min` ditetapkan daripada `min_hari_tempahan` dalam tetapan |

---

## 8. Nota pembangunan

- Semua teks daripada API/pengguna ditulis dengan `textContent`; tiada `innerHTML` untuk data.
- Keadaan dimuatkan/dijaya/ralat disediakan pada kedua-dua halaman.
- Tiada pergantungan luar, tiada rangka kerja, tiada langkah build.
- Fail ini dibina untuk ujian setempat; **tiada permintaan dihantar** semasa pembinaan.

---

## 9. Persediaan repositori (untuk pembangun baharu)

Repositori ini **tidak** mengandungi `config.js` — ia dikecualikan melalui `.gitignore` kerana URL
webhook adalah khusus persekitaran. Selepas `git clone`:

```bash
cp config.example.js config.js      # macOS/Linux
copy config.example.js config.js    # Windows (cmd)
```

Kemudian isi `API_BASE.menu`, `API_BASE.order`, `API_BASE.admin` dengan URL webhook n8n anda sendiri
(`https://<HOS_N8N>/webhook/...` untuk produksi, `/webhook-test/...` semasa ujian) dan jalankan
melalui **VS Code Live Server** atau `python -m http.server 5500`.

Fail yang dijejaki dalam Git:

```
index.html  dashboard.html  style.css  order.js  dashboard.js
config.example.js  README.md  .gitignore
docs/workflow/01-…json … 04-…json
```

## 10. Skema Data Table

### `PreOrderKu_Menu_UMK_P01` (katalog)

| Lajur | Jenis | Nota |
|---|---|---|
| `nama` | string | nama paparan |
| `kategori` | string | label bebas |
| `harga` | number | harga seunit (RM) |
| `unit` | string | contoh: biji, balang, kotak |
| `pilihan_perisa` | string | senarai dipisah koma; kosong jika tiada |
| `aktif` | boolean | penapis menu awam |
| `susunan` | number | susunan paparan menaik |

### `PreOrderKu_Orders_UMK_P01` (transaksi)

| Lajur | Jenis | Nota |
|---|---|---|
| `no_order` | string | `PO-####`, ditulis selepas baris dicipta |
| `nama`, `telefon` | string | telefon dinormalisasi ke `60XXXXXXXXX` |
| `tarikh_pickup` | string | `YYYY-MM-DD` (sengaja string) |
| `slot_pickup` | string | mesti salah satu slot dalam tetapan |
| `items_json` | string | array JSON `{menu_id, nama, perisa, kuantiti, harga}` |
| `ringkasan_item` | string | teks manusia, contoh `Nama (Perisa) × 2` |
| `jumlah`, `deposit`, `baki` | number | dikira di pelayan, 2 titik perpuluhan |
| `jenis_bayaran` | string | `deposit` / `penuh` |
| `status_bayaran` | string | `menunggu_resit` / `disahkan` / `ditolak` |
| `status` | string | `baru` / `disahkan` / `siap` / `diambil` / `batal` |
| `catatan` | string | maksimum 300 aksara |
| `sumber` | string | asal pesanan (borang / saluran) |
| `setuju_pdpa` | boolean | persetujuan PDPA |

### `PreOrderKu_Settings_UMK_P01` (tetapan)

| `kunci` | Maksud |
|---|---|
| `min_hari_tempahan` | hari minimum sebelum tarikh pickup |
| `kuota_harian` | bilangan pesanan maksimum sehari |
| `slot_pickup` | senarai slot dipisah koma |
| `deposit_peratus` | peratus deposit |
| `tutup_order` | `'true'` menutup tempahan |
| `no_whatsapp_peniaga` | nombor peniaga untuk pautan `wa.me` |
| `bank_maklumat` | teks maklumat bayaran untuk dipaparkan |

Semua nilai tetapan ialah **string**; tukar jenis di tepi (`Number(...)`, `=== 'true'`).

## 11. Workflow n8n (rujukan)

Eksport **disanitasi** ada dalam `docs/workflow/` — kredensial, pengecam dalaman, pautan projek dan
id jadual telah dibuang atau diganti dengan pemegang tempat (`<DATA_TABLE_MENU_ID>`,
`<DATA_TABLE_ORDERS_ID>`, `<DATA_TABLE_SETTINGS_ID>`). Ia berguna sebagai rujukan reka bentuk, bukan
import satu-klik:

| Fail | Workflow | Peranan |
|---|---|---|
| `01-preorderku-menu-api-umk-p01.json` | Menu API | `GET` menu aktif + tetapan awam |
| `02-preorderku-order-api-umk-p01.json` | Order API | terima pesanan, kira harga, semak kuota, `PO-####` |
| `03-preorderku-senarai-esok-umk-p01.json` | Senarai Esok | ringkasan 21:00 ke Telegram |
| `04-preorderku-admin-api-umk-p01.json` | Admin API | `senarai` / `kemas_status` |

Untuk mengimport: cipta semula jadual, ganti pemegang tempat id jadual, pasang kredensial anda sendiri,
dan tetapkan workflow timezone `Asia/Kuala_Lumpur`.

## 12. Had (limitations) — baca sebelum menganggap ini “siap”

1. **Pengesahan webhook dimatikan** (`authentication: none`) untuk ujian sintetik. Ia mesti diganti
   dengan Header/Basic Auth sebelum sebarang penggunaan sebenar.
2. **PIN admin bukan pengesahan.** Ia dihantar sebagai header `X-Admin-Pin` dari pelayar dan boleh
   dipalsukan; endpoint admin memulangkan nombor telefon pelanggan. Proksi pelayan diperlukan.
3. **CORS** dihadkan kepada asalan Live Server; header tersuai juga mencetuskan preflight `OPTIONS`
   yang belum diuji terhadap n8n.
4. **Panggilan hujung-ke-hujung belum disahkan**: setiap percubaan ke `/webhook-test/` memulangkan
   `404 not registered` kerana editor tidak mendengar. Laluan `Insert → Update → Respond` belum
   pernah diperhatikan berjaya dalam runtime sebenar.
5. **Telegram belum dihantar sebenar.** Kredensial dan chat id perlu disediakan; nod akan gagal jika
   kedua-duanya tiada.
6. **Ringkasan 21:00 belum berbunyi** — hanya struktur, zon masa dan logik mesej yang disahkan.
7. **Tiada pengesahan pembayaran automatik.** Status bayaran dikemas kini secara manual oleh peniaga;
   tiada gateway pembayaran, tiada resit dimuat naik ke sistem.
8. **Item pesanan disimpan sebagai JSON string**, bukan baris item berasingan — laporan agregat
   dikira daripada teks `ringkasan_item`.
9. **Tiada ujian automatik berterusan** dalam repo ini; ujian UI dijalankan secara manual dengan
   `fetch` yang distub.
10. **Data pelanggan**: jangan sekali-kali commit eksport jadual (`.csv`, `.db`) — `.gitignore` sudah
    mengecualikannya, tetapi tanggungjawab itu kekal pada pembangun.

