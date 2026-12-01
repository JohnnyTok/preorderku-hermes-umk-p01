/**
 * PreOrderKu — contoh konfigurasi (TEMPLATE).
 *
 * Salin fail ini menjadi `config.js` dan isi hos n8n anda sendiri:
 *     copy config.example.js config.js        (Windows)
 *     cp config.example.js config.js          (macOS/Linux)
 *
 * Tiada kredensial di sini dan tiada kredensial patut ditambah:
 * hanya URL awam sahaja yang dibenarkan dalam fail konfigurasi pelayar.
 */
window.PREORDERKU_CONFIG = {
  API_BASE: {
    // GET  — webhook menu awam
    menu: "https://N8N_HOST/webhook/preorderku-menu-umk-p01",
    // POST — webhook pesanan pelanggan
    order: "https://N8N_HOST/webhook/preorderku-order-umk-p01",
    // POST — webhook admin (dilindungi oleh proksi pelayan + PIN)
    admin: "https://N8N_HOST/webhook/preorderku-admin-umk-p01"
  },
  TIMEOUT_MS: 60000,
  CURRENCY: "RM"
};
