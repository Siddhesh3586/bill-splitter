"use strict";
/* BaantDost — group bill splitter. Pure logic first (unit-testable), UI below. */

var AVATAR_COLORS = ["#0e5a4a", "#d9603b", "#b07d10", "#38618c", "#7a4a7e", "#2e7d6b", "#a83a5c", "#5b6b2f"];

function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

function formatINR(n) {
  var neg = n < 0;
  var v = Math.abs(round2(n));
  var s = v.toLocaleString("en-IN", { minimumFractionDigits: v % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
  return (neg ? "−₹" : "₹") + s;
}

/* people: [{id,name}]  expenses: [{id,title,amount,payerId,participantIds,category}]
   Returns { total, paid:{id:amt}, share:{id:amt}, balance:{id:amt} }  balance>0 = lena hai */
function computeBalances(people, expenses) {
  var paid = {}, share = {}, balance = {}, total = 0;
  people.forEach(function (p) { paid[p.id] = 0; share[p.id] = 0; balance[p.id] = 0; });
  expenses.forEach(function (e) {
    var amt = Number(e.amount) || 0;
    if (amt <= 0 || !e.participantIds || e.participantIds.length === 0) return;
    total += amt;
    if (paid[e.payerId] !== undefined) paid[e.payerId] += amt;
    var each = amt / e.participantIds.length;
    e.participantIds.forEach(function (id) { if (share[id] !== undefined) share[id] += each; });
  });
  people.forEach(function (p) { balance[p.id] = round2(paid[p.id] - share[p.id]); });
  return { total: round2(total), paid: paid, share: share, balance: balance };
}

/* Greedy settlement: sabse bada dene wala -> sabse bada lene wala.
   Returns [{fromId,toId,amount}] with the fewest practical payments. */
function computeSettlement(people, balance) {
  var debtors = [], creditors = [];
  people.forEach(function (p) {
    var b = round2(balance[p.id] || 0);
    if (b < -0.005) debtors.push({ id: p.id, amt: -b });
    else if (b > 0.005) creditors.push({ id: p.id, amt: b });
  });
  debtors.sort(function (a, b) { return b.amt - a.amt; });
  creditors.sort(function (a, b) { return b.amt - a.amt; });
  var transfers = [], i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    var pay = round2(Math.min(debtors[i].amt, creditors[j].amt));
    if (pay > 0.005) transfers.push({ fromId: debtors[i].id, toId: creditors[j].id, amount: pay });
    debtors[i].amt = round2(debtors[i].amt - pay);
    creditors[j].amt = round2(creditors[j].amt - pay);
    if (debtors[i].amt <= 0.005) i++;
    if (creditors[j].amt <= 0.005) j++;
  }
  return transfers;
}

function quickSplit(bill, tipPct, peopleCount) {
  var b = Math.max(0, Number(bill) || 0);
  var t = Math.min(100, Math.max(0, Number(tipPct) || 0));
  var n = Math.max(1, Math.floor(Number(peopleCount) || 1));
  var total = round2(b * (1 + t / 100));
  return { total: total, perHead: round2(total / n) };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { computeBalances: computeBalances, computeSettlement: computeSettlement, quickSplit: quickSplit, formatINR: formatINR };
}

/* ---------------- UI ---------------- */
if (typeof document !== "undefined") (function () {
  var KEY = "baantdost-v1";
  var state = { people: [], expenses: [], seq: 1 };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && Array.isArray(saved.people) && Array.isArray(saved.expenses)) state = saved;
  } catch (e) { /* fresh start */ }

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    personForm: $("personForm"), personName: $("personName"), peopleList: $("peopleList"),
    peopleEmpty: $("peopleEmpty"), peopleHint: $("peopleHint"),
    expenseForm: $("expenseForm"), expTitle: $("expTitle"), expAmount: $("expAmount"),
    expPayer: $("expPayer"), expCategory: $("expCategory"), expError: $("expError"),
    splitPeople: $("splitPeople"), splitNote: $("splitNote"),
    statTotal: $("statTotal"), statPerHead: $("statPerHead"), statCount: $("statCount"), statTop: $("statTop"),
    settlementList: $("settlementList"), settleEmpty: $("settleEmpty"), settleActions: $("settleActions"),
    balanceList: $("balanceList"), balanceEmpty: $("balanceEmpty"),
    expenseList: $("expenseList"), expenseEmpty: $("expenseEmpty"), expCountPill: $("expCountPill"),
    toast: $("toast"), copyNote: $("copyNote")
  };
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var toastTimer = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function initials(name) {
    return name.trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join("") || "?";
  }
  function colorFor(id) {
    var idx = state.people.findIndex(function (p) { return p.id === id; });
    return AVATAR_COLORS[Math.abs(idx) % AVATAR_COLORS.length];
  }
  function personById(id) { return state.people.find(function (p) { return p.id === id; }); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    requestAnimationFrame(function () { els.toast.classList.add("show"); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove("show");
      setTimeout(function () { els.toast.hidden = true; }, 400);
    }, 2600);
  }
  function countUp(el, target, formatter) {
    if (reduced) { el.textContent = formatter(target); return; }
    var start = null, from = 0, dur = 700;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = formatter(from + (target - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function selectedParticipants() {
    return Array.prototype.map.call(
      els.splitPeople.querySelectorAll("input:checked"),
      function (c) { return c.value; }
    );
  }
  function updateSplitNote() {
    var n = selectedParticipants().length;
    var amt = parseFloat(els.expAmount.value);
    if (n === 0) { els.splitNote.textContent = "Koi chuna nahi hai — kam se kam ek dost chuno."; return; }
    els.splitNote.textContent = amt > 0
      ? n + " dost · har ek ka hissa " + formatINR(amt / n)
      : n + " dost mein bantega";
  }

  function render() {
    var data = computeBalances(state.people, state.expenses);
    var transfers = computeSettlement(state.people, data.balance);

    /* people */
    els.peopleEmpty.style.display = state.people.length ? "none" : "";
    els.peopleHint.textContent = state.people.length < 2
      ? "Kam se kam 2 dost chahiye hisaab ke liye."
      : state.people.length + " dost group mein hain. Kharcha add karo, hisaab apne aap banega.";
    els.peopleList.innerHTML = state.people.map(function (p) {
      var bal = data.balance[p.id] || 0;
      var meta = state.expenses.length === 0 ? "hisaab shuru hona baaki hai"
        : bal > 0.005 ? "lena hai " + formatINR(bal)
        : bal < -0.005 ? "dena hai " + formatINR(-bal) : "hisaab barabar ✓";
      return '<li class="person"><span class="avatar" style="background:' + colorFor(p.id) + '">' + esc(initials(p.name)) + "</span>" +
        '<span class="pname">' + esc(p.name) + '<br><span class="pmeta">' + esc(meta) + "</span></span>" +
        '<button type="button" class="icon-btn" data-remove-person="' + p.id + '" aria-label="' + esc(p.name) + ' ko hatao" title="Hatao">✕</button></li>';
    }).join("");

    /* payer select (keep selection) */
    var prevPayer = els.expPayer.value;
    els.expPayer.innerHTML = state.people.length
      ? state.people.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + "</option>"; }).join("")
      : '<option value="">Pehle dost add karo</option>';
    if (personById(prevPayer)) els.expPayer.value = prevPayer;

    /* split chips (keep checks; default all checked) */
    var prevChecked = selectedParticipants();
    var hadChips = els.splitPeople.children.length > 0;
    els.splitPeople.innerHTML = state.people.length
      ? state.people.map(function (p) {
          var checked = !hadChips || prevChecked.indexOf(p.id) !== -1;
          return '<label class="split-chip"><input type="checkbox" value="' + p.id + '"' + (checked ? " checked" : "") + ">" +
            '<span class="avatar" style="background:' + colorFor(p.id) + '">' + esc(initials(p.name)) + "</span>" + esc(p.name) + "</label>";
        }).join("")
      : '<span class="split-note">Dost add karte hi yahan dikhenge.</span>';
    updateSplitNote();

    /* stats */
    countUp(els.statTotal, data.total, formatINR);
    countUp(els.statPerHead, state.people.length ? data.total / state.people.length : 0, formatINR);
    countUp(els.statCount, state.expenses.length, function (n) { return String(Math.round(n)); });
    var top = null;
    state.people.forEach(function (p) { if (!top || (data.paid[p.id] || 0) > (data.paid[top.id] || 0)) top = p; });
    els.statTop.textContent = top && data.paid[top.id] > 0 ? top.name : "—";

    /* settlement */
    var hasHisaab = state.people.length >= 2 && state.expenses.length > 0;
    els.settleEmpty.style.display = hasHisaab ? "none" : "";
    els.settleActions.hidden = !hasHisaab;
    if (hasHisaab && transfers.length === 0) {
      els.settlementList.innerHTML = '<div class="all-settled"><span class="big">🎉</span>Sabka hisaab barabar hai!<br><span class="hint">Kisi ko kuch dena nahi hai.</span></div>';
    } else {
      els.settlementList.innerHTML = transfers.map(function (t, i) {
        var from = personById(t.fromId), to = personById(t.toId);
        return '<div class="transfer" style="animation-delay:' + i * 90 + 'ms">' +
          '<span class="avatar" style="background:' + colorFor(t.fromId) + '">' + esc(initials(from.name)) + "</span>" +
          '<span class="who"><b>' + esc(from.name) + "</b> dega</span>" +
          '<span class="arrow" aria-hidden="true">→</span>' +
          '<span class="avatar" style="background:' + colorFor(t.toId) + '">' + esc(initials(to.name)) + "</span>" +
          '<span class="who"><b>' + esc(to.name) + "</b> ko</span>" +
          '<span class="amt">' + formatINR(t.amount) + "</span></div>";
      }).join("");
    }

    /* balances */
    els.balanceEmpty.style.display = hasHisaab ? "none" : "";
    var maxAbs = Math.max.apply(null, state.people.map(function (p) { return Math.abs(data.balance[p.id] || 0); }).concat([1]));
    els.balanceList.innerHTML = hasHisaab ? state.people.map(function (p) {
      var bal = data.balance[p.id] || 0;
      var cls = bal > 0.005 ? "pos" : bal < -0.005 ? "neg" : "zero";
      var label = bal > 0.005 ? "+" + formatINR(bal) + " lena hai" : bal < -0.005 ? formatINR(-bal) + " dena hai" : "barabar ✓";
      return '<div class="balance"><div class="balance-top">' +
        '<span class="avatar" style="background:' + colorFor(p.id) + '">' + esc(initials(p.name)) + "</span>" +
        '<span class="bname">' + esc(p.name) + '</span><span class="bamt ' + cls + '">' + label + "</span></div>" +
        '<p class="balance-sub">Diye ' + formatINR(data.paid[p.id] || 0) + " · hissa " + formatINR(data.share[p.id] || 0) + "</p>" +
        '<div class="bar" aria-hidden="true"><i class="' + cls + '" data-w="' + Math.round(Math.abs(bal) / maxAbs * 100) + '"></i></div></div>';
    }).join("") : "";
    requestAnimationFrame(function () {
      els.balanceList.querySelectorAll(".bar i").forEach(function (bar) { bar.style.width = bar.getAttribute("data-w") + "%"; });
    });

    /* expenses */
    els.expenseEmpty.style.display = state.expenses.length ? "none" : "";
    els.expCountPill.textContent = state.expenses.length + (state.expenses.length === 1 ? " entry" : " entries");
    els.expenseList.innerHTML = state.expenses.slice().reverse().map(function (e) {
      var payer = personById(e.payerId);
      var names = e.participantIds.map(function (id) { var p = personById(id); return p ? p.name : "?"; });
      var catIcon = (e.category || "✨").split(" ")[0];
      return '<li class="expense"><span class="cat" aria-hidden="true">' + esc(catIcon) + "</span>" +
        '<span class="emain"><span class="etitle">' + esc(e.title) + "</span>" +
        '<span class="emeta"><br>' + esc(payer ? payer.name : "?") + " ne diye · " +
        (names.length === state.people.length ? "sab mein banta" : esc(names.join(", ")) + " mein banta") +
        " · har ek " + formatINR(e.amount / Math.max(1, e.participantIds.length)) + "</span></span>" +
        '<span class="eamt">' + formatINR(e.amount) + "</span>" +
        '<button type="button" class="icon-btn" data-remove-expense="' + e.id + '" aria-label="' + esc(e.title) + ' kharcha hatao" title="Hatao">✕</button></li>';
    }).join("");

    save();
  }

  function summaryText() {
    var data = computeBalances(state.people, state.expenses);
    var transfers = computeSettlement(state.people, data.balance);
    var lines = ["🧾 BaantDost hisaab", "Total kharcha: " + formatINR(data.total) +
      " · " + state.people.length + " dost · " + state.expenses.length + " entries", ""];
    if (transfers.length === 0) lines.push("🎉 Sabka hisaab barabar hai — kisi ko kuch dena nahi.");
    else {
      lines.push("Kaun kisko dega:");
      transfers.forEach(function (t) {
        lines.push("• " + personById(t.fromId).name + " → " + personById(t.toId).name + ": " + formatINR(t.amount));
      });
    }
    lines.push("", "Kharcha list:");
    state.expenses.forEach(function (e) {
      lines.push("• " + e.title + " — " + formatINR(e.amount) + " (" + (personById(e.payerId) || {}).name + " ne diye)");
    });
    return lines.join("\n");
  }

  /* events */
  els.personForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = els.personName.value.trim();
    if (!name) { toast("Pehle naam likho 🙂"); return; }
    if (state.people.some(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })) {
      toast(name + " pehle se group mein hai"); return;
    }
    state.people.push({ id: "p" + state.seq++, name: name });
    els.personName.value = "";
    render();
    toast(name + " add ho gaya ✓");
    els.personName.focus();
  });

  els.expenseForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var title = els.expTitle.value.trim();
    var amount = parseFloat(els.expAmount.value);
    var payerId = els.expPayer.value;
    var parts = selectedParticipants();
    var err = "";
    if (state.people.length < 2) err = "Pehle kam se kam 2 dost add karo.";
    else if (!title) err = "Kharcha kis cheez ka hai, woh likho.";
    else if (!(amount > 0)) err = "Amount sahi daalo — 0 se zyada hona chahiye.";
    else if (!payerId) err = "Paise kisne diye, woh chuno.";
    else if (parts.length === 0) err = "Ye kharcha kinmein baantna hai, kam se kam ek dost chuno.";
    els.expError.hidden = !err;
    els.expError.textContent = err;
    if (err) return;
    state.expenses.push({
      id: "e" + state.seq++, title: title, amount: round2(amount),
      payerId: payerId, participantIds: parts, category: els.expCategory.value
    });
    els.expTitle.value = ""; els.expAmount.value = "";
    render();
    toast("Kharcha jud gaya — hisaab update ✓");
    els.expTitle.focus();
  });

  document.addEventListener("click", function (ev) {
    var rp = ev.target.closest("[data-remove-person]");
    if (rp) {
      var id = rp.getAttribute("data-remove-person");
      var used = state.expenses.some(function (e) { return e.payerId === id || e.participantIds.indexOf(id) !== -1; });
      if (used) { toast("Ye dost kharcha list mein hai — pehle woh kharcha hatao"); return; }
      var name = (personById(id) || {}).name;
      state.people = state.people.filter(function (p) { return p.id !== id; });
      render(); toast(name + " hata diya"); return;
    }
    var re = ev.target.closest("[data-remove-expense]");
    if (re) {
      state.expenses = state.expenses.filter(function (e) { return e.id !== re.getAttribute("data-remove-expense"); });
      render(); toast("Kharcha hata diya — hisaab update ✓");
    }
  });

  els.splitPeople.addEventListener("change", updateSplitNote);
  els.expAmount.addEventListener("input", updateSplitNote);
  $("splitAll").addEventListener("click", function () {
    els.splitPeople.querySelectorAll("input").forEach(function (c) { c.checked = true; });
    updateSplitNote();
  });
  $("splitNone").addEventListener("click", function () {
    els.splitPeople.querySelectorAll("input").forEach(function (c) { c.checked = false; });
    updateSplitNote();
  });

  var PRESETS = {
    dinner: {
      label: "Dinner night",
      people: ["Aarav", "Meera", "Rohit", "Sana"],
      expenses: [
        ["Pizza + pasta", 1800, 0, [0, 1, 2, 3], "🍽️ Khana-peena"],
        ["Cab (aana-jaana)", 640, 2, [0, 1, 2, 3], "🚕 Travel"],
        ["Dessert + coffee", 720, 1, [0, 1, 3], "🍽️ Khana-peena"]
      ]
    },
    goa: {
      label: "Goa trip",
      people: ["Kabir", "Isha", "Dev", "Ananya", "Vikram"],
      expenses: [
        ["Hotel (2 raat)", 15000, 0, [0, 1, 2, 3, 4], "🏨 Stay"],
        ["Scooty rent + petrol", 3500, 2, [0, 1, 2, 3, 4], "🚕 Travel"],
        ["Beach shack dinner", 4200, 1, [0, 1, 2, 3, 4], "🍽️ Khana-peena"],
        ["Scuba diving", 6000, 3, [1, 3], "🎟️ Masti / tickets"]
      ]
    },
    flat: {
      label: "Flat ka mahina",
      people: ["Nikhil", "Priya", "Arjun"],
      expenses: [
        ["Ghar ka rent", 24000, 0, [0, 1, 2], "💡 Bill / rent"],
        ["Bijli bill", 1860, 1, [0, 1, 2], "💡 Bill / rent"],
        ["Groceries", 4350, 2, [0, 1, 2], "🛒 Ghar ka saaman"],
        ["Wi-Fi recharge", 999, 1, [0, 1, 2], "💡 Bill / rent"]
      ]
    }
  };
  document.querySelectorAll("[data-preset]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var preset = PRESETS[btn.getAttribute("data-preset")];
      if (!preset) return;
      if (state.expenses.length && !window.confirm("Sample hisaab load karne se abhi wala hisaab hat jayega. Chalega?")) return;
      state = { people: [], expenses: [], seq: 1 };
      preset.people.forEach(function (name) { state.people.push({ id: "p" + state.seq++, name: name }); });
      preset.expenses.forEach(function (row) {
        state.expenses.push({
          id: "e" + state.seq++, title: row[0], amount: row[1],
          payerId: state.people[row[2]].id,
          participantIds: row[3].map(function (i) { return state.people[i].id; }),
          category: row[4]
        });
      });
      els.splitPeople.innerHTML = ""; /* reset split chips to all-checked */
      render();
      toast("Sample hisaab load ho gaya — " + preset.label + " (try karne ke liye hai)");
    });
  });

  $("clearAll").addEventListener("click", function () {
    if (!state.people.length && !state.expenses.length) { toast("Pehle se hi sab saaf hai 🙂"); return; }
    if (!window.confirm("Poora hisaab saaf kar dein? Dost aur kharcha dono hat jayenge.")) return;
    state = { people: [], expenses: [], seq: 1 };
    els.splitPeople.innerHTML = "";
    render();
    toast("Sab saaf ho gaya — naya hisaab shuru karo");
  });

  $("copySummary").addEventListener("click", function () {
    var text = summaryText();
    function done() {
      els.copyNote.textContent = "Hisaab copy ho gaya — WhatsApp ya kahin bhi paste kar do ✓";
      toast("Hisaab copy ho gaya 📋");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  });
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }
  $("downloadSummary").addEventListener("click", function () {
    var blob = new Blob([summaryText()], { type: "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "baantdost-hisaab.txt";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast("Hisaab download ho gaya ⬇");
  });

  /* quick split */
  function renderQuick() {
    var r = quickSplit($("qBill").value, $("qTip").value, $("qPeople").value);
    $("qTotal").textContent = formatINR(r.total);
    $("qPerHead").textContent = formatINR(r.perHead);
  }
  ["qBill", "qTip", "qPeople"].forEach(function (id) { $(id).addEventListener("input", renderQuick); });
  document.querySelectorAll("[data-tip]").forEach(function (btn) {
    btn.addEventListener("click", function () { $("qTip").value = btn.getAttribute("data-tip"); renderQuick(); });
  });

  /* staggered reveal */
  var items = document.querySelectorAll(".reveal");
  if (reduced || !("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        io.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -4% 0px" });
    items.forEach(function (el, i) { el.style.transitionDelay = Math.min(i, 4) * 70 + "ms"; io.observe(el); });
  }

  renderQuick();
  render();
})();
