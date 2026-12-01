/* ==========================================================================
   PreOrderKu — halaman pesanan pelanggan
   Vanilla JS. Semua teks dinamik ditulis dengan textContent (tiada innerHTML).
   ========================================================================== */

(function () {
  "use strict";

  var CFG = window.PREORDERKU_CONFIG || {};
  var MENU_URL = (CFG.API_BASE || {}).menu || "";
  var ORDER_URL = (CFG.API_BASE || {}).order || "";
  var TIMEOUT_MS = CFG.TIMEOUT_MS || 60000;
  var CUR = CFG.CURRENCY || "RM";

  var MIN_ENQUIRY = 0; // tiada minimum untuk catatan
  var CATATAN_MAX = 300;

  /* ---------- elemen ---------- */
  var $ = function (id) { return document.getElementById(id); };

  var pageOrder = $("page-order");
  var pageConfirm = $("page-confirm");
  var menuList = $("menu-list");
  var menuLoading = $("menu-loading");
  var menuError = $("menu-error");
  var menuErrorText = $("menu-error-text");
  var menuRetry = $("menu-retry");

  var form = $("order-form");
  var namaEl = $("nama");
  var telefonEl = $("telefon");
  var tarikhEl = $("tarikh");
  var slotGroup = $("slot-group");
  var jenisGroup = $("jenis-group");
  var catatanEl = $("catatan");
  var catatanCount = $("catatan-count");
  var pdpaEl = $("pdpa");
  var websiteEl = $("website");

  var totalJumlah = $("total-jumlah");
  var totalDeposit = $("total-deposit");
  var totalBaki = $("total-baki");
  var depositNote = $("deposit-note");
  var bankInfo = $("bank-info");
  var tarikhHint = $("tarikh-hint");

  var cartList = $("cart-list");
  var cartEmpty = $("cart-empty");

  var submitBtn = $("submit-btn");
  var formStatus = $("form-status");

  /* ---------- keadaan ---------- */
  var menu = [];          // [{id,nama,kategori,harga,unit,pilihan_perisa[]}]
  var settings = {};      // {min_hari_tempahan, slot_pickup, deposit_peratus, ...}
  var cart = [];          // [{menu_id,nama,perisa,kuantiti,harga}]
  var isSending = false;

  /* ---------- utiliti ---------- */

  function rupiah(n) {
    var v = Number(n) || 0;
    return CUR + v.toFixed(2);
  }

  function todayMY() {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
  }

  function addDays(isoDate, days) {
    var d = new Date(isoDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + (Number(days) || 0));
    return d.toISOString().slice(0, 10);
  }

  function formatTarikh(iso) {
    if (!iso) return "—";
    var bahagian = String(iso).split("-");
    if (bahagian.length !== 3) return String(iso);
    return bahagian[2] + "/" + bahagian[1] + "/" + bahagian[0];
  }

  function setStatus(message, tone) {
    formStatus.textContent = message || "";
    formStatus.classList.remove("is-error", "is-success");
    if (tone === "error") formStatus.classList.add("is-error");
    if (tone === "success") formStatus.classList.add("is-success");
    formStatus.hidden = !message;
  }

  function showFieldError(id, message) {
    var err = $(id + "-error");
    var input = $(id);
    if (err) { err.textContent = message; err.hidden = false; }
    if (input && input.closest) {
      var wrap = input.closest(".field");
      if (wrap) wrap.classList.add("has-error");
    }
  }

  function clearFieldError(id) {
    var err = $(id + "-error");
    var input = $(id);
    if (err) { err.textContent = ""; err.hidden = true; }
    if (input && input.closest) {
      var wrap = input.closest(".field");
      if (wrap) wrap.classList.remove("has-error");
    }
  }

  function clearAllFieldErrors() {
    ["nama", "telefon", "tarikh", "catatan", "pdpa"].forEach(clearFieldError);
    var se = $("slot-error"); if (se) { se.textContent = ""; se.hidden = true; }
  }

  /* ---------- muat menu ---------- */

  function fetchWithTimeout(url, options) {
    var controller = new AbortController();
    var timer = window.setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    var opts = Object.assign({}, options || {}, { signal: controller.signal });
    return fetch(url, opts).then(
      function (res) { window.clearTimeout(timer); return res; },
      function (err) { window.clearTimeout(timer); throw err; }
    );
  }

  function loadMenu() {
    menuError.hidden = true;
    menuLoading.hidden = false;
    menuList.textContent = "";

    if (!MENU_URL) {
      showMenuError("URL menu belum dikonfigurasikan dalam config.js.");
      return Promise.resolve();
    }

    return fetchWithTimeout(MENU_URL, { method: "GET", headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || data.success !== true || !Array.isArray(data.items)) {
          throw new Error("Bentuk respons tidak dijangka.");
        }
        menu = data.items.filter(function (it) { return it && it.nama; });
        settings = data.settings || {};
        renderMenu();
        renderSettings();
        menuLoading.hidden = true;
        if (menu.length === 0) {
          showMenuError("Tiada menu aktif buat masa ini.");
        }
      })
      .catch(function (err) {
        showMenuError(
          err && err.name === "AbortError"
            ? "Permintaan mengambil masa terlalu lama."
            : "Menu tidak dapat dimuatkan. Pastikan webhook ujian n8n sedang mendengar."
        );
      });
  }

  function showMenuError(msg) {
    menuLoading.hidden = true;
    menuError.hidden = false;
    menuErrorText.textContent = msg;
  }

  /* ---------- paparan menu ---------- */

  function renderMenu() {
    menuList.textContent = "";

    menu.forEach(function (item) {
      var card = document.createElement("div");
      card.className = "menu-item";

      var head = document.createElement("div");
      head.className = "menu-item-head";

      var left = document.createElement("div");
      var nameEl = document.createElement("div");
      nameEl.className = "menu-name";
      nameEl.textContent = item.nama;
      var meta = document.createElement("div");
      meta.className = "menu-meta";
      meta.textContent = (item.kategori || "menu") + " · " + (item.unit || "unit");
      left.appendChild(nameEl);
      left.appendChild(meta);

      var price = document.createElement("div");
      price.className = "price";
      price.textContent = rupiah(item.harga) + " / " + (item.unit || "unit");

      head.appendChild(left);
      head.appendChild(price);
      card.appendChild(head);

      var controls = document.createElement("div");
      controls.className = "menu-controls";

      var flavourWrap = document.createElement("div");
      var flavours = Array.isArray(item.pilihan_perisa) ? item.pilihan_perisa : [];
      var select = null;

      if (flavours.length > 0) {
        var label = document.createElement("label");
        label.className = "field-label";
        label.textContent = "Perisa";
        label.setAttribute("for", "perisa-" + item.id);

        select = document.createElement("select");
        select.id = "perisa-" + item.id;
        flavours.forEach(function (f) {
          var opt = document.createElement("option");
          opt.value = f;
          opt.textContent = f;
          select.appendChild(opt);
        });

        flavourWrap.appendChild(label);
        flavourWrap.appendChild(select);
      }

      var qty = document.createElement("div");
      qty.className = "qty";
      qty.setAttribute("role", "group");
      qty.setAttribute("aria-label", "Kuantiti " + item.nama);

      var minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.setAttribute("aria-label", "Kurangkan " + item.nama);

      var output = document.createElement("output");
      output.textContent = "0";

      var plus = document.createElement("button");
      plus.type = "button";
      plus.textContent = "+";
      plus.setAttribute("aria-label", "Tambah " + item.nama);

      var value = 0;
      function paint() {
        output.textContent = String(value);
        minus.disabled = value <= 0;
        plus.disabled = value >= 50;
      }

      minus.addEventListener("click", function () { if (value > 0) { value -= 1; paint(); } });
      plus.addEventListener("click", function () { if (value < 50) { value += 1; paint(); } });
      paint();

      qty.appendChild(minus);
      qty.appendChild(output);
      qty.appendChild(plus);

      var addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn btn-secondary btn-sm";
      addBtn.textContent = "Tambah item";
      addBtn.addEventListener("click", function () {
        if (value < 1) {
          setStatus("Pilih kuantiti sekurang-kurangnya 1 untuk " + item.nama + ".", "error");
          return;
        }
        var perisa = select ? select.value : "";
        addToCart(item, perisa, value);
        value = 0;
        paint();
        setStatus(item.nama + " ditambah ke bakul.", "success");
      });

      controls.appendChild(flavourWrap);
      controls.appendChild(qty);
      controls.appendChild(addBtn);
      card.appendChild(controls);

      menuList.appendChild(card);
    });
  }

  function renderSettings() {
    var minHari = Number(settings.min_hari_tempahan || 0);
    var minDate = addDays(todayMY(), minHari);
    tarikhEl.min = minDate;
    tarikhHint.textContent =
      "Tempahan perlu dibuat sekurang-kurangnya " + minHari + " hari lebih awal. Tarikh paling awal: " +
      formatTarikh(minDate) + ".";

    var slots = String(settings.slot_pickup || "")
      .split(",")
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });

    slotGroup.textContent = "";
    if (slots.length === 0) {
      slotGroup.textContent = "";
      var none = document.createElement("p");
      none.className = "field-hint";
      none.textContent = "Tiada slot ditetapkan oleh peniaga.";
      slotGroup.appendChild(none);
      return;
    }

    slots.forEach(function (slot, index) {
      var label = document.createElement("label");
      label.className = "chip";
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "slot_pickup";
      input.value = slot;
      if (index === 0) input.checked = true;
      var span = document.createElement("span");
      span.textContent = slot;
      label.appendChild(input);
      label.appendChild(span);
      slotGroup.appendChild(label);
    });

    var pct = Number(settings.deposit_peratus || 0);
    depositNote.textContent = "Deposit " + pct + "% daripada jumlah. Baki dibayar semasa pickup.";

    bankInfo.textContent = settings.bank_maklumat || "Sila hubungi peniaga untuk maklumat bayaran.";
  }

  /* ---------- bakul ---------- */

  function addToCart(item, perisa, qty) {
    var key = String(item.id) + "|" + String(perisa || "");
    var found = null;
    for (var i = 0; i < cart.length; i += 1) {
      if (String(cart[i].menu_id) + "|" + String(cart[i].perisa || "") === key) { found = cart[i]; break; }
    }
    if (found) {
      found.kuantiti = Math.min(50, found.kuantiti + qty);
    } else {
      cart.push({
        menu_id: item.id,
        nama: item.nama,
        perisa: perisa || "",
        kuantiti: qty,
        harga: Number(item.harga) || 0
      });
    }
    renderCart();
    recalc();
  }

  function renderCart() {
    cartList.textContent = "";
    cartEmpty.hidden = cart.length > 0;

    cart.forEach(function (line, index) {
      var row = document.createElement("div");
      row.className = "menu-item";

      var head = document.createElement("div");
      head.className = "menu-item-head";

      var left = document.createElement("div");
      var name = document.createElement("div");
      name.className = "menu-name";
      name.textContent = line.perisa ? line.nama + " (" + line.perisa + ")" : line.nama;
      var meta = document.createElement("div");
      meta.className = "menu-meta";
      meta.textContent = line.kuantiti + " × " + rupiah(line.harga);
      left.appendChild(name);
      left.appendChild(meta);

      var total = document.createElement("div");
      total.className = "price";
      total.textContent = rupiah(line.harga * line.kuantiti);

      head.appendChild(left);
      head.appendChild(total);
      row.appendChild(head);

      var actions = document.createElement("div");
      actions.className = "btn-row";
      actions.style.marginTop = "0.5rem";

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost btn-sm";
      remove.textContent = "Buang";
      remove.addEventListener("click", function () {
        cart.splice(index, 1);
        renderCart();
        recalc();
      });

      actions.appendChild(remove);
      row.appendChild(actions);
      cartList.appendChild(row);
    });
  }

  function cartTotal() {
    var sum = 0;
    cart.forEach(function (l) { sum += (Number(l.harga) || 0) * (Number(l.kuantiti) || 0); });
    return Math.round(sum * 100) / 100;
  }

  function pctDeposit() {
    return Number(settings.deposit_peratus || 0);
  }

  function recalc() {
    var jumlah = cartTotal();
    var jenis = selectedJenis();
    var deposit = jenis === "deposit" ? Math.round(jumlah * pctDeposit()) / 100 : jumlah;
    var baki = Math.round((jumlah - deposit) * 100) / 100;

    totalJumlah.textContent = rupiah(jumlah);
    totalDeposit.textContent = rupiah(deposit);
    totalBaki.textContent = rupiah(baki);
  }

  function selectedJenis() {
    var el = form.querySelector('input[name="jenis_bayaran"]:checked');
    return el ? el.value : "deposit";
  }

  function selectedSlot() {
    var el = form.querySelector('input[name="slot_pickup"]:checked');
    return el ? el.value : "";
  }

  /* ---------- pengesahan ---------- */

  function validate() {
    var ok = true;
    clearAllFieldErrors();

    if (cart.length === 0) {
      setStatus("Bakul anda kosong. Tambah sekurang-kurangnya satu item.", "error");
      ok = false;
    }
    var nama = namaEl.value.trim();
    if (!nama) { showFieldError("nama", "Nama diperlukan."); ok = false; }
    else if (nama.length > 120) { showFieldError("nama", "Nama terlalu panjang (maksimum 120 aksara)."); ok = false; }

    var tel = telefonEl.value.replace(/[^0-9]/g, "");
    if (!tel) { showFieldError("telefon", "Nombor telefon diperlukan."); ok = false; }
    else if (!/^(60|0)[0-9]{8,11}$/.test(tel)) {
      showFieldError("telefon", "Nombor telefon tidak sah. Contoh: 01X-XXXXXXX.");
      ok = false;
    }

    var tarikh = tarikhEl.value;
    if (!tarikh) { showFieldError("tarikh", "Tarikh pickup diperlukan."); ok = false; }
    else if (tarikhEl.min && tarikh < tarikhEl.min) {
      showFieldError("tarikh", "Tarikh pickup terlalu awal. Pilih " + formatTarikh(tarikhEl.min) + " atau selepasnya.");
      ok = false;
    }

    if (!selectedSlot()) {
      var se = $("slot-error");
      if (se) { se.textContent = "Sila pilih slot pickup."; se.hidden = false; }
      ok = false;
    }

    if (catatanEl.value.length > CATATAN_MAX) {
      showFieldError("catatan", "Catatan melebihi " + CATATAN_MAX + " aksara.");
      ok = false;
    }

    if (!pdpaEl.checked) {
      showFieldError("pdpa", "Persetujuan PDPA diperlukan.");
      ok = false;
    }

    if (!ok && cart.length > 0) {
      setStatus("Sila lengkapkan medan yang ditanda.", "error");
    }

    return ok;
  }

  /* ---------- penghantaran ---------- */

  function setSending(sending) {
    isSending = sending;
    submitBtn.disabled = sending;
    submitBtn.classList.toggle("is-loading", sending);
    submitBtn.setAttribute("aria-busy", sending ? "true" : "false");
    var label = submitBtn.querySelector(".btn-label");
    if (label) label.textContent = sending ? "Menghantar…" : "Hantar Pesanan";
  }

  function submitOrder(event) {
    event.preventDefault();
    if (isSending) return;
    if (!validate()) return;

    if (!ORDER_URL) {
      setStatus("URL pesanan belum dikonfigurasikan dalam config.js.", "error");
      return;
    }

    var items = cart.map(function (l) {
      return { menu_id: l.menu_id, perisa: l.perisa, kuantiti: l.kuantiti };
    });

    var body = new URLSearchParams();
    body.set("nama", namaEl.value.trim());
    body.set("telefon", telefonEl.value.trim());
    body.set("tarikh_pickup", tarikhEl.value);
    body.set("slot_pickup", selectedSlot());
    body.set("jenis_bayaran", selectedJenis());
    body.set("items_json", JSON.stringify(items));
    body.set("catatan", catatanEl.value.trim());
    body.set("setuju_pdpa", "true");
    body.set("website", websiteEl ? websiteEl.value : "");

    setSending(true);
    setStatus("Menghantar pesanan anda…", null);

    fetchWithTimeout(ORDER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        Accept: "application/json"
      },
      body: body.toString()
    })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      })
      .then(function (result) {
        var data = result.data;
        if (!data || data.success !== true) {
          var mesej = data && data.error ? data.error : "Pesanan tidak dapat diterima. Sila cuba lagi.";
          setStatus(mesej, "error");
          return;
        }
        showConfirmation(data);
      })
      .catch(function (err) {
        setStatus(
          err && err.name === "AbortError"
            ? "Permintaan mengambil masa terlalu lama. Sila cuba lagi."
            : "Tidak dapat menghubungi pelayan. Pastikan webhook ujian n8n sedang mendengar.",
          "error"
        );
      })
      .then(function () { setSending(false); });
  }

  /* ---------- skrin pengesahan ---------- */

  function showConfirmation(data) {
    var jenis = selectedJenis();
    var jumlah = Number(data.jumlah) || 0;
    var deposit = Number(data.deposit) || 0;
    var baki = Number(data.baki) || 0;

    $("no_order").textContent = data.no_order || "—";
    $("confirm-nama").textContent = namaEl.value.trim();
    $("confirm-ringkasan").textContent = data.ringkasan || ringkasanCart();
    $("confirm-jumlah").textContent = rupiah(jumlah);
    $("confirm-deposit").textContent = rupiah(deposit) + (jenis === "deposit" ? " (deposit)" : " (penuh)");
    $("confirm-baki").textContent = rupiah(baki);
    $("confirm-pickup").textContent = formatTarikh(data.tarikh_pickup || tarikhEl.value);
    $("confirm-slot").textContent = data.slot_pickup || selectedSlot();

    var wa = $("wa-link");
    var nombor = String(settings.no_whatsapp_peniaga || "").replace(/[^0-9]/g, "");
    var teks = "Saya dah order " + (data.no_order || "") + ". Ini resit bayaran saya.";
    if (nombor) {
      wa.href = "https://wa.me/" + nombor + "?text=" + encodeURIComponent(teks);
      wa.hidden = false;
    } else {
      wa.href = "#";
      wa.hidden = true;
      $("footer-note").textContent = "Nombor WhatsApp peniaga belum ditetapkan.";
    }

    pageOrder.hidden = true;
    pageConfirm.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function ringkasanCart() {
    return cart
      .map(function (l) { return (l.perisa ? l.nama + " (" + l.perisa + ")" : l.nama) + " × " + l.kuantiti; })
      .join(", ");
  }

  function resetOrder() {
    cart = [];
    renderCart();
    recalc();
    form.reset();
    clearAllFieldErrors();
    setStatus("", null);
    pageConfirm.hidden = true;
    pageOrder.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    loadMenu();
  }

  /* ---------- ikatan peristiwa ---------- */

  form.addEventListener("submit", submitOrder);

  jenisGroup.addEventListener("change", recalc);

  catatanEl.addEventListener("input", function () {
    catatanCount.textContent = String(catatanEl.value.length);
    if (catatanEl.value.length > CATATAN_MAX) {
      showFieldError("catatan", "Catatan melebihi " + CATATAN_MAX + " aksara.");
    } else {
      clearFieldError("catatan");
    }
  });

  [namaEl, telefonEl, tarikhEl].forEach(function (el) {
    el.addEventListener("input", function () { clearFieldError(el.id); });
  });

  pdpaEl.addEventListener("change", function () { if (pdpaEl.checked) clearFieldError("pdpa"); });

  menuRetry.addEventListener("click", function () { loadMenu(); });

  $("btn-order-again").addEventListener("click", resetOrder);

  /* ---------- mula ---------- */

  loadMenu();
})();
