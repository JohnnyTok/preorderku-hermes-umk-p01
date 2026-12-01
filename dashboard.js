/* ==========================================================================
   PreOrderKu — papan pemuka peniaga
   Semua teks dinamik ditulis dengan textContent (tiada innerHTML untuk data).
   ========================================================================== */

(function () {
  "use strict";

  var CFG = window.PREORDERKU_CONFIG || {};
  var ADMIN_URL = (CFG.API_BASE || {}).admin || "";
  var TIMEOUT_MS = CFG.TIMEOUT_MS || 60000;
  var CUR = CFG.CURRENCY || "RM";
  var PIN_KEY = "preorderku_admin_pin";
  var TZ = "Asia/Kuala_Lumpur";

  var $ = function (id) { return document.getElementById(id); };

  var pinInput = $("pin");
  var pinSave = $("pin-save");
  var pinClear = $("pin-clear");
  var pinStatus = $("pin-status");
  var reloadBtn = $("reload-btn");

  var filterBar = $("filter-bar");
  var filterRange = $("filter-range");
  var listStatus = $("list-status");

  var summaryCard = $("summary-card");
  var summaryGrid = $("summary-grid");

  var ordersList = $("orders-list");
  var ordersEmpty = $("orders-empty");
  var ordersLoading = $("orders-loading");

  var orders = [];
  var busy = false;

  /* ---------- utiliti ---------- */

  function rupiah(n) {
    return CUR + (Number(n) || 0).toFixed(2);
  }

  function todayMY() {
    return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  }

  function addDays(isoDate, days) {
    var d = new Date(isoDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + (Number(days) || 0));
    return d.toISOString().slice(0, 10);
  }

  function formatTarikh(iso) {
    if (!iso) return "—";
    var p = String(iso).split("-");
    if (p.length !== 3) return String(iso);
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function setPinStatus(msg, tone) {
    pinStatus.textContent = msg || "";
    pinStatus.classList.remove("is-error", "is-success");
    if (tone === "error") pinStatus.classList.add("is-error");
    if (tone === "success") pinStatus.classList.add("is-success");
    pinStatus.hidden = !msg;
  }

  function setListStatus(msg, tone) {
    listStatus.textContent = msg || "";
    listStatus.classList.remove("is-error", "is-success");
    if (tone === "error") listStatus.classList.add("is-error");
    if (tone === "success") listStatus.classList.add("is-success");
    listStatus.hidden = !msg;
  }

  function getPin() {
    try { return window.sessionStorage.getItem(PIN_KEY) || ""; } catch (e) { return ""; }
  }

  function savePin(value) {
    try {
      if (value) window.sessionStorage.setItem(PIN_KEY, value);
      else window.sessionStorage.removeItem(PIN_KEY);
    } catch (e) { /* storan boleh disekat */ }
  }

  /* ---------- rangkaian ---------- */

  function fetchWithTimeout(url, options) {
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    var opts = Object.assign({}, options || {}, { signal: controller.signal });
    return fetch(url, opts).then(
      function (res) { window.clearTimeout(timer); return res; },
      function (err) { window.clearTimeout(timer); throw err; }
    );
  }

  function callAdmin(params) {
    if (!ADMIN_URL) return Promise.reject(new Error("URL admin belum dikonfigurasikan."));

    var pin = getPin();
    var headers = {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      Accept: "application/json"
    };
    if (pin) headers["X-Admin-Pin"] = pin;

    return fetchWithTimeout(ADMIN_URL, { method: "POST", headers: headers, body: params.toString() })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      });
  }

  /* ---------- penapis ---------- */

  function currentFilter() {
    var el = filterBar.querySelector('input[name="filter"]:checked');
    return el ? el.value : "hari-ini";
  }

  function rangeFor(filter) {
    var hari = todayMY();
    if (filter === "esok") return { dari: addDays(hari, 1), hingga: addDays(hari, 1), label: "Esok" };
    if (filter === "7-hari") return { dari: hari, hingga: addDays(hari, 7), label: "7 hari akan datang" };
    if (filter === "belum-diambil") {
      return { dari: addDays(hari, -30), hingga: addDays(hari, 60), label: "Semua belum diambil (30 hari lepas → 60 hari)" };
    }
    return { dari: hari, hingga: hari, label: "Hari ini" };
  }

  /* ---------- muat senarai ---------- */

  function loadOrders() {
    if (busy) return;
    busy = true;

    var filter = currentFilter();
    var range = rangeFor(filter);

    filterRange.textContent = range.label + " · " + formatTarikh(range.dari) + " → " + formatTarikh(range.hingga);
    setListStatus("Memuatkan pesanan…", null);
    ordersLoading.hidden = false;
    ordersEmpty.hidden = true;
    ordersList.textContent = "";
    summaryCard.hidden = true;

    if (!ADMIN_URL) {
      setListStatus("URL admin belum dikonfigurasikan dalam config.js.", "error");
      ordersLoading.hidden = true;
      busy = false;
      return;
    }

    var params = new URLSearchParams();
    params.set("aksi", "senarai");
    params.set("tarikh_dari", range.dari);
    params.set("tarikh_hingga", range.hingga);
    params.set("termasuk_batal", filter === "belum-diambil" ? "false" : "true");

    callAdmin(params)
      .then(function (result) {
        var data = result.data;
        if (!result.ok || !data || data.success !== true) {
          var mesej = data && data.error ? data.error : "Tidak dapat memuatkan pesanan (HTTP " + result.status + ").";
          setListStatus(mesej, "error");
          return;
        }
        orders = Array.isArray(data.orders) ? data.orders : [];
        if (filter === "belum-diambil") {
          orders = orders.filter(function (o) {
            var s = String(o.status || "").toLowerCase();
            return s !== "diambil" && s !== "batal";
          });
        }
        renderOrders();
        renderSummary();
        setListStatus(orders.length + " pesanan dijumpai.", "success");
      })
      .catch(function (err) {
        setListStatus(
          err && err.name === "AbortError"
            ? "Permintaan mengambil masa terlalu lama."
            : "Tidak dapat menghubungi pelayan admin. Pastikan webhook ujian n8n sedang mendengar.",
          "error"
        );
      })
      .then(function () {
        ordersLoading.hidden = true;
        busy = false;
      });
  }

  /* ---------- ringkasan item ---------- */

  /**
   * Admin API memulangkan `ringkasan_item` sebagai teks, contoh:
   *   "Kek Coklat Moist (Original) × 2, Tart Nenas × 1"
   * Kita jumlahkan kuantiti mengikut label item yang sama.
   */
  function parseRingkasan(text) {
    var hasil = [];
    var re = /([^,]+?)\s*[×x]\s*(\d+)/g;
    var m;
    while ((m = re.exec(String(text || ""))) !== null) {
      var label = m[1].trim();
      var qty = parseInt(m[2], 10);
      if (label && qty > 0) hasil.push({ label: label, qty: qty });
    }
    return hasil;
  }

  function renderSummary() {
    var totals = {};
    orders.forEach(function (o) {
      parseRingkasan(o.ringkasan_item).forEach(function (line) {
        totals[line.label] = (totals[line.label] || 0) + line.qty;
      });
    });

    summaryGrid.textContent = "";
    var labels = Object.keys(totals).sort();
    if (labels.length === 0) {
      summaryCard.hidden = true;
      return;
    }

    labels.forEach(function (label) {
      var row = document.createElement("div");
      row.className = "summary-row";
      var left = document.createElement("span");
      left.textContent = label;
      var right = document.createElement("strong");
      right.textContent = String(totals[label]);
      row.appendChild(left);
      row.appendChild(right);
      summaryGrid.appendChild(row);
    });

    summaryCard.hidden = false;
  }

  /* ---------- kad pesanan ---------- */

  function badgeFor(order) {
    var bayar = String(order.status_bayaran || "").toLowerCase();
    if (bayar === "menunggu_resit") {
      return { text: "⚠ Menunggu resit", cls: "badge badge-warn" };
    }
    if (bayar === "disahkan") {
      return { text: "✅ Bayaran disahkan", cls: "badge badge-ok" };
    }
    if (bayar === "ditolak") {
      return { text: "✖ Bayaran ditolak", cls: "badge badge-red" };
    }
    return { text: "Bayaran: " + (order.status_bayaran || "—"), cls: "badge badge-neutral" };
  }

  function renderOrders() {
    ordersList.textContent = "";
    ordersEmpty.hidden = orders.length > 0;

    orders.forEach(function (order) {
      var card = document.createElement("article");
      card.className = "order-card";

      var head = document.createElement("div");
      head.className = "order-head";

      var noOrder = document.createElement("div");
      noOrder.className = "order-no";
      noOrder.textContent = order.no_order || "—";

      var badge = badgeFor(order);
      var badgeEl = document.createElement("span");
      badgeEl.className = badge.cls;
      badgeEl.textContent = badge.text;

      head.appendChild(noOrder);
      head.appendChild(badgeEl);
      card.appendChild(head);

      var dl = document.createElement("dl");
      dl.className = "order-rows";

      function row(label, value) {
        var wrap = document.createElement("div");
        var dt = document.createElement("dt");
        dt.textContent = label;
        var dd = document.createElement("dd");
        dd.textContent = value === undefined || value === null || value === "" ? "—" : String(value);
        wrap.appendChild(dt);
        wrap.appendChild(dd);
        dl.appendChild(wrap);
      }

      row("Nama", order.nama);
      row("Slot", formatTarikh(order.tarikh_pickup) + " · " + (order.slot_pickup || "—"));
      row("Item", order.ringkasan_item);
      row("Jumlah", rupiah(order.jumlah));
      row("Baki", rupiah(order.baki));
      row("Catatan", order.catatan);
      row("Status", order.status);
      card.appendChild(dl);

      /* tindakan */
      var actions = document.createElement("div");
      actions.className = "order-actions btn-grid";

      if (String(order.status_bayaran || "").toLowerCase() !== "disahkan") {
        actions.appendChild(actionButton("Sahkan bayaran", "btn btn-secondary btn-sm", function () {
          kemasStatus(order, { status_bayaran: "disahkan" }, "Bayaran disahkan.");
        }));
      }

      if (String(order.status || "").toLowerCase() === "baru" || String(order.status || "").toLowerCase() === "disahkan") {
        actions.appendChild(actionButton("Siap", "btn btn-secondary btn-sm", function () {
          kemasStatus(order, { status: "siap" }, "Pesanan ditanda siap.");
        }));
      }

      if (String(order.status || "").toLowerCase() === "siap") {
        actions.appendChild(actionButton("Diambil", "btn btn-secondary btn-sm", function () {
          kemasStatus(order, { status: "diambil" }, "Pesanan ditanda diambil.");
        }));
      }

      actions.appendChild(actionButton("Batal", "btn btn-danger btn-sm", function () {
        if (window.confirm("Batalkan pesanan " + (order.no_order || "") + "? Tindakan ini menukar status kepada batal.")) {
          kemasStatus(order, { status: "batal" }, "Pesanan dibatalkan.");
        }
      }));

      card.appendChild(actions);

      /* WhatsApp pelanggan */
      var tel = String(order.telefon || "").replace(/[^0-9]/g, "");
      if (tel) {
        var waRow = document.createElement("div");
        waRow.className = "btn-row";
        waRow.style.marginTop = "0.5rem";

        var wa = document.createElement("a");
        wa.className = "btn btn-ghost btn-sm";
        wa.textContent = "WhatsApp pelanggan";
        wa.target = "_blank";
        wa.rel = "noopener";
        wa.href = "https://wa.me/" + tel + "?text=" + encodeURIComponent("PreOrderKu: pesanan " + (order.no_order || "") + ".");
        waRow.appendChild(wa);
        card.appendChild(waRow);
      }

      ordersList.appendChild(card);
    });
  }

  function actionButton(label, cls, handler) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = cls;
    btn.textContent = label;
    btn.addEventListener("click", function () {
      if (btn.disabled) return;
      handler();
    });
    return btn;
  }

  /* ---------- kemas status ---------- */

  function kemasStatus(order, patch, mesej) {
    if (busy) return;
    busy = true;
    setListStatus("Mengemas kini " + (order.no_order || "") + "…", null);

    var params = new URLSearchParams();
    params.set("aksi", "kemas_status");
    params.set("no_order", order.no_order || "");
    if (patch.status) params.set("status", patch.status);
    if (patch.status_bayaran) params.set("status_bayaran", patch.status_bayaran);

    callAdmin(params)
      .then(function (result) {
        var data = result.data;
        if (!result.ok || !data || data.success !== true) {
          var mesejRalat = data && data.error ? data.error : "Kemas kini gagal (HTTP " + result.status + ").";
          setListStatus(mesejRalat, "error");
          return;
        }
        setListStatus(mesej, "success");
        loadOrders();
      })
      .catch(function (err) {
        setListStatus(
          err && err.name === "AbortError"
            ? "Permintaan mengambil masa terlalu lama."
            : "Tidak dapat menghubungi pelayan admin.",
          "error"
        );
      })
      .then(function () { busy = false; });
  }

  /* ---------- PIN ---------- */

  pinSave.addEventListener("click", function () {
    var value = pinInput.value.trim();
    if (!value) {
      setPinStatus("Masukkan PIN terlebih dahulu.", "error");
      return;
    }
    savePin(value);
    pinInput.value = "";
    setPinStatus("PIN disimpan untuk sesi pelayar ini.", "success");
    loadOrders();
  });

  pinClear.addEventListener("click", function () {
    savePin("");
    pinInput.value = "";
    setPinStatus("PIN dilupakan.", "success");
  });

  reloadBtn.addEventListener("click", function () { loadOrders(); });

  filterBar.addEventListener("change", function () { loadOrders(); });

  /* ---------- mula ---------- */

  if (getPin()) {
    setPinStatus("PIN sesi dijumpai. Senarai dimuatkan secara automatik.", "success");
  } else {
    setPinStatus("Masukkan PIN admin untuk mula.", null);
  }

  loadOrders();
})();
