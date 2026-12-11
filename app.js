// Application : sélection étudiant, progression (localStorage), QCM, TP Python (Pyodide)
(function () {
  const $ = (s) => document.querySelector(s);
  const STUDENTS = window.RAG_STUDENTS, CHAPTERS = window.RAG_CHAPTERS;
  const KEY = (id) => "rag3d_v1_student_" + id;
  const hex = (n) => "#" + n.toString(16).padStart(6, "0");

  let student = null, save = null; // save = { progress:{1:{unlocked,qcmDone,tpDone}}, codes:{cellId:code}, best:{} }

  function freshSave() {
    const progress = {};
    CHAPTERS.forEach((c) => (progress[c.id] = { unlocked: c.id === 1, qcmDone: false, tpDone: false }));
    return { progress, codes: {}, best: {} };
  }
  function loadSave(id) {
    try {
      const s = JSON.parse(localStorage.getItem(KEY(id)));
      if (s && s.progress) {
        CHAPTERS.forEach((c) => { if (!s.progress[c.id]) s.progress[c.id] = { unlocked: c.id === 1, qcmDone: false, tpDone: false }; });
        s.codes = s.codes || {}; s.best = s.best || {};
        return s;
      }
    } catch (e) {}
    return freshSave();
  }
  function persist() { localStorage.setItem(KEY(student.id), JSON.stringify(save)); }
  function doneCount(s) { return CHAPTERS.filter((c) => s.progress[c.id].qcmDone && s.progress[c.id].tpDone).length; }

  // ---------- Écran de sélection ----------
  let selected = null;
  function renderGrid(filter) {
    const f = (filter || "").toLowerCase().trim();
    const grid = $("#student-grid");
    grid.innerHTML = "";
    STUDENTS.filter((s) => !f || (s.fullName + " " + s.nom).toLowerCase().includes(f)).forEach((s) => {
      let n = 0;
      try { const sv = JSON.parse(localStorage.getItem(KEY(s.id))); if (sv) n = doneCount(sv); } catch (e) {}
      const b = document.createElement("button");
      b.className = "stu" + (selected && selected.id === s.id ? " sel" : "");
      b.innerHTML = `<span class="dot" style="background:${hex(s.avatar.jacket)}">${s.id}</span>
        <span class="nm">${s.prenom} ${s.nom}<small>${s.personality.badge} ${s.personality.titre}</small></span>
        ${n ? `<span class="done">${n}/6 ✔</span>` : ""}`;
      b.onclick = () => select(s);
      grid.appendChild(b);
    });
  }
  function select(s) {
    selected = s;
    renderGrid($("#search").value);
    const p = s.personality;
    $("#card-info").innerHTML = `<h3>${s.prenom} ${s.nom}</h3>
      <div class="tt">${p.badge} ${p.titre}</div>
      <div class="quote">« ${p.devise} »</div>
      ${[["Logique", p.stats.logique], ["Sémantique", p.stats.semantique], ["Prompting", p.stats.prompting]]
        .map(([k, v]) => `<div class="stat"><span>${k}</span><i style="width:${v * 0.9}px"></i>${v}</div>`).join("")}`;
    $("#btn-start").disabled = false;
    try { World3D.renderPreview($("#preview"), s); } catch (e) { console.error(e); }
  }
  $("#search").addEventListener("input", (e) => renderGrid(e.target.value));
  $("#btn-start").onclick = () => selected && startGame(selected);
  renderGrid();

  // ---------- Jeu ----------
  function startGame(s) {
    student = s;
    save = loadSave(s.id);
    $("#screen-select").classList.add("hidden");
    ["#hud"].forEach((x) => $(x).classList.remove("hidden"));
    if (matchMedia("(hover:none), (pointer:coarse)").matches) $("#touch").classList.remove("hidden");
    $("#hud-name").textContent = s.fullName;
    $("#hud-title").textContent = s.personality.badge + " " + s.personality.titre;
    World3D.init($("#game"), s, CHAPTERS, save.progress, { onPromptChange: showPrompt, onInteract: interact });
    updateHud();
    if (!localStorage.getItem("rag3d_seen_help")) { openHelp(); localStorage.setItem("rag3d_seen_help", "1"); }
  }
  function updateHud() {
    const n = doneCount(save);
    $("#hud-bar").style.width = (n / CHAPTERS.length) * 100 + "%";
    $("#hud-progress").textContent = `${n}/${CHAPTERS.length} chapitres terminés`;
  }
  function showPrompt(f) {
    const p = $("#prompt");
    if (!f) return p.classList.add("hidden");
    p.textContent = f.label;
    p.classList.toggle("locked", f.unlocked === false);
    p.classList.remove("hidden");
  }
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), 3500);
  }
  function chapter(id) { return CHAPTERS.find((c) => c.id === id); }

  function interact(f) {
    if (f.type === "chapter") {
      if (!f.unlocked) return toast(f.label);
      World3D.enterInterior(f.chapterId);
    } else if (f.type === "qcm") openQcm(f.chapterId);
    else if (f.type === "tp") { if (!f.unlocked) return toast(f.label); openTp(f.chapterId); }
    else if (f.type === "exit") World3D.enterStreet(f.chapterId);
  }

  // ---------- Modale ----------
  function openModal(html) {
    $("#modal-content").innerHTML = html;
    $("#modal").classList.remove("hidden");
    document.body.classList.add("modal-open");
    $("#modal-box").scrollTop = 0;
  }
  function closeModal() {
    $("#modal").classList.add("hidden");
    document.body.classList.remove("modal-open");
  }
  $("#modal-close").onclick = closeModal;
  window.addEventListener("keydown", (e) => { if (e.code === "Escape" && !$("#modal").classList.contains("hidden")) closeModal(); });
  $("#btn-help").onclick = openHelp;
  $("#btn-switch").onclick = () => { if (confirm("Changer d'étudiant ? (ta progression est sauvegardée)")) location.reload(); };
  $("#touch-e").onclick = () => World3D.triggerInteract();
  document.querySelectorAll(".dpad button").forEach((b) => {
    const set = (on) => World3D.setTouchMove(on ? +b.dataset.dx : 0, on ? +b.dataset.dz : 0);
    b.addEventListener("touchstart", (e) => { e.preventDefault(); set(true); });
    b.addEventListener("touchend", () => set(false));
    b.addEventListener("touchcancel", () => set(false));
  });

  function openHelp() {
    openModal(`<h2>🏙️ Bienvenue ${student ? student.prenom : ""} !</h2>
      <p class="sub">Comment jouer</p>
      <ul>
        <li><b>Déplacement :</b> flèches ou Z/Q/S/D (W/A/S/D).</li>
        <li><b>Interagir :</b> touche <b>E</b> (ou Entrée / Espace) près d'une porte.</li>
        <li><b>Porte 1</b> est ouverte. Les autres s'ouvrent quand tu <b>termines le TP</b> du chapitre précédent.</li>
        <li>Dans chaque chapitre : <b>sous-porte 1 = QCM</b> (réussis-le pour débloquer la <b>sous-porte 2 = TP Python</b> style Colab).</li>
        <li><b>Échap</b> : fermer une fenêtre / sortir d'un bâtiment.</li>
        <li>La progression est sauvegardée dans ce navigateur.</li>
      </ul>`);
  }

  // ---------- QCM ----------
  function openQcm(chId) {
    const ch = chapter(chId);
    const need = Math.ceil(ch.qcmPassRatio * ch.qcm.length);
    const answers = new Array(ch.qcm.length).fill(-1);
    const best = save.best[chId];
    function render(result) {
      openModal(`<h2>📝 QCM — ${ch.title}</h2>
        <p class="sub">Il faut au moins ${need}/${ch.qcm.length} bonnes réponses.${best != null ? ` Meilleur score : ${best}/${ch.qcm.length}.` : ""}</p>
        <div id="qs">${ch.qcm.map((q, i) => `<div class="q"><h4>${i + 1}. ${q.q}</h4>
          ${q.options.map((o, j) => {
            let cls = "opt";
            if (result) cls += j === q.answer ? " right" : answers[i] === j ? " wrong" : "";
            else if (answers[i] === j) cls += " picked";
            return `<button class="${cls}" data-i="${i}" data-j="${j}">${String.fromCharCode(65 + j)}. ${o}</button>`;
          }).join("")}
          ${result ? `<div class="expl">💡 ${q.explain}</div>` : ""}</div>`).join("")}</div>
        ${result ? `<div class="result ${result.pass ? "pass" : "fail"}">Score : ${result.score}/${ch.qcm.length} — ${result.pass ? "Bravo ! La sous-porte TP est déverrouillée 🔓" : "Pas encore. Relis les explications puis réessaie."}</div>` : ""}
        <div class="actions">
          ${result ? (result.pass ? `<button class="btn primary" id="q-ok">Continuer</button>` : `<button class="btn primary" id="q-retry">Réessayer</button>`)
            : `<button class="btn primary" id="q-submit">Valider mes réponses</button>`}
        </div>`);
      if (!result) {
        document.querySelectorAll("#qs .opt").forEach((b) => (b.onclick = () => {
          answers[+b.dataset.i] = +b.dataset.j;
          document.querySelectorAll(`#qs .opt[data-i="${b.dataset.i}"]`).forEach((x) => x.classList.toggle("picked", x === b));
        }));
        $("#q-submit").onclick = () => {
          if (answers.includes(-1)) return toast("Réponds à toutes les questions d'abord.");
          const score = ch.qcm.filter((q, i) => answers[i] === q.answer).length;
          const pass = score >= need;
          save.best[chId] = Math.max(save.best[chId] || 0, score);
          if (pass) { save.progress[chId].qcmDone = true; }
          persist(); World3D.setProgress(save.progress); updateHud();
          render({ score, pass });
        };
      } else if (result.pass) $("#q-ok").onclick = closeModal;
      else $("#q-retry").onclick = () => { answers.fill(-1); render(null); };
    }
    render(null);
  }

  // ---------- Pyodide ----------
  let pyPromise = null, py = null;
  function loadPy(setStatus) {
    if (pyPromise) return pyPromise;
    pyPromise = new Promise((resolve, reject) => {
      setStatus("⏳ Chargement de Python (première fois ~10 s, connexion Internet requise)…");
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
      s.onload = async () => {
        try {
          py = await loadPyodide();
          setStatus("⏳ Chargement de NumPy…");
          await py.loadPackage("numpy");
          resolve(py);
        } catch (e) { reject(e); }
      };
      s.onerror = () => reject(new Error("Impossible de charger Pyodide (vérifie ta connexion Internet)."));
      document.head.appendChild(s);
    });
    pyPromise.catch(() => { pyPromise = null; });
    return pyPromise;
  }
  async function runPy(ns, code) {
    let out = [];
    py.setStdout({ batched: (l) => out.push(l) });
    py.setStderr({ batched: (l) => out.push(l) });
    try {
      await py.runPythonAsync(code, { globals: ns });
      return { ok: true, out: out.join("\n") };
    } catch (e) {
      const lines = String(e.message || e).trim().split("\n");
      // garder la fin de la trace (la plus utile)
      return { ok: false, out: (out.length ? out.join("\n") + "\n" : "") + lines.slice(-4).join("\n") };
    }
  }

  // ---------- TP style Colab ----------
  function openTp(chId) {
    const ch = chapter(chId), cells = ch.tp.cells;
    const passed = cells.map((c) => !!save.codes["ok_" + c.id]);
    if (save.progress[chId].tpDone) passed.fill(true);
    const getCode = (c) => (save.codes[c.id] != null ? save.codes[c.id] : c.starterCode);
    let ns = null, executed = cells.map(() => false);

    openModal(`<div class="nb-top"><span class="logo">CO</span><h2 style="margin:0">TP ${ch.id} — ${ch.title}</h2></div>
      <div id="py-status">Python non chargé</div>
      <p class="sub">${ch.tp.intro}</p>
      <div id="cells"></div>
      <div id="tp-final"></div>`);
    const setStatus = (t) => ($("#py-status").textContent = t);
    const box = $("#cells");

    cells.forEach((c, i) => {
      const el = document.createElement("div");
      el.className = "cell"; el.id = "cell-" + i;
      el.innerHTML = `<div class="cell-head"><span>${c.title}</span><span class="st"></span></div>
        <div class="cell-instr">${c.instructions.replace(/`([^`]+)`/g, "<code>$1</code>")}</div>
        <textarea class="code" spellcheck="false"></textarea>
        <div class="hintbox"></div>
        <div class="cell-bar">
          <button class="btn small run">▶ Exécuter</button>
          <button class="btn small ok verify">✔ Vérifier</button>
          <button class="btn small hint">💡 Indice</button>
          <button class="btn small reset">↺ Réinitialiser</button>
        </div>
        <pre class="out"></pre>`;
      box.appendChild(el);
      const ta = el.querySelector(".code");
      ta.value = getCode(c);
      ta.rows = Math.min(24, ta.value.split("\n").length + 1);
      ta.addEventListener("input", () => { save.codes[c.id] = ta.value; persist(); });
      ta.addEventListener("keydown", (e) => {
        if (e.key === "Tab") { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText("    ", s, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); }
        if (e.key === "Enter" && (e.ctrlKey || e.shiftKey)) { e.preventDefault(); el.querySelector(".run").click(); }
        e.stopPropagation();
      });
      ta.addEventListener("keyup", (e) => e.stopPropagation());
      el.querySelector(".hint").onclick = () => { const h = el.querySelector(".hintbox"); h.textContent = "💡 " + c.hint; h.classList.toggle("show"); };
      el.querySelector(".reset").onclick = () => { ta.value = c.starterCode; save.codes[c.id] = c.starterCode; persist(); };
      el.querySelector(".run").onclick = () => exec(i, false);
      el.querySelector(".verify").onclick = () => exec(i, true);
    });

    function refreshLocks() {
      cells.forEach((c, i) => {
        const el = $("#cell-" + i);
        const unlocked = i === 0 || passed[i - 1];
        el.classList.toggle("locked", !unlocked);
        el.classList.toggle("passed", passed[i]);
        el.querySelector(".st").textContent = passed[i] ? "✅ Validée" : unlocked ? "" : "🔒 Valide la cellule précédente";
      });
      if (passed.every(Boolean)) {
        $("#tp-final").innerHTML = `<div class="result pass">🎉 TP terminé !${chId < CHAPTERS.length ? ` La Porte ${chId + 1} est maintenant déverrouillée dans la rue.` : " Tu as terminé tout le parcours RAG — félicitations !"}</div>
          <div class="actions"><button class="btn primary" id="tp-done">Retour au bâtiment</button></div>`;
        $("#tp-done").onclick = closeModal;
      }
    }
    refreshLocks();

    async function exec(i, verify) {
      const el = $("#cell-" + i), out = el.querySelector(".out");
      out.className = "out show"; out.textContent = "⏳ Exécution…";
      try { await loadPy(setStatus); } catch (e) { out.className = "out show err"; out.textContent = e.message; return setStatus("❌ Python indisponible"); }
      setStatus("🟢 Python prêt");
      if (!ns) ns = py.globals.get("dict")();
      // Rejouer silencieusement les cellules précédentes non exécutées dans cette session
      for (let k = 0; k < i; k++) {
        if (!executed[k]) {
          const r = await runPy(ns, getCode(cells[k]));
          if (!r.ok) { out.className = "out show err"; out.textContent = `Erreur dans la cellule ${k + 1} (exécutée avant celle-ci) :\n` + r.out; return; }
          executed[k] = true;
        }
      }
      const code = el.querySelector(".code").value;
      const r = await runPy(ns, code);
      executed[i] = r.ok;
      if (!r.ok) { out.className = "out show err"; out.textContent = r.out; return; }
      if (!verify) { out.textContent = r.out || "(aucune sortie)"; return; }
      const t = await runPy(ns, cells[i].testCode);
      if (t.ok) {
        out.textContent = (r.out ? r.out + "\n" : "") + "✅ Test réussi !";
        passed[i] = true; save.codes["ok_" + cells[i].id] = true;
        if (passed.every(Boolean)) {
          save.progress[chId].tpDone = true;
          if (chId < CHAPTERS.length) save.progress[chId + 1].unlocked = true;
        }
        persist(); World3D.setProgress(save.progress); updateHud(); refreshLocks();
      } else {
        out.className = "out show err";
        const m = t.out.match(/AssertionError:?\s*(.*)/);
        out.textContent = (r.out ? r.out + "\n" : "") + "❌ Test échoué : " + (m && m[1] ? m[1] : t.out);
      }
    }
  }
})();
