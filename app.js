(function () {
  "use strict";

  const CFG = window.PERCUGAGA_CONFIG || {};
  let RYTHMES = [];
  const PUBLIC = window.PERCUGAGA_PUBLIC || [];
  let membre = false;

  const INSTR = {
    djembe:   { label: "Djembé",   ico: "🥁" },
    dunun:    { label: "Dunun",    ico: "🪘" },
    sangban:  { label: "Sangban",  ico: "🪘" },
    kenkeni:  { label: "Kenkeni",  ico: "🪘" },
    ensemble: { label: "Ensemble", ico: "👥" }
  };
  const NIVEAUX = { 1: "Débutant", 2: "Intermédiaire", 3: "Avancé" };
  const RATES = [0.5, 0.75, 1];

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Stockage local ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pg_" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pg_" + k, JSON.stringify(v)); } catch { /* indisponible */ } }
  };
  const favs = new Set(store.get("fav", []));
  const done = new Set(store.get("done", []));
  const saveSets = () => { store.set("fav", [...favs]); store.set("done", [...done]); };

  /* ---------- État des filtres ---------- */
  const state = { q: "", instr: "", niveau: 0 };

  /* ---------- Accès adhérents : le catalogue est chiffré avec le code ---------- */
  const CAT = window.PERCUGAGA_CATALOGUE;
  const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  async function dechiffrer(code) {
    if (!window.crypto || !crypto.subtle) throw new Error("https");
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: unb64(CAT.salt), iterations: CAT.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(CAT.iv) }, key, unb64(CAT.data));
    return JSON.parse(new TextDecoder().decode(clair));
  }

  /* ---------- Statistiques de visite anonymes (GoatCounter, sans cookie) ---------- */
  const fileStats = [];
  function compter(path, title, event) {
    if (!CFG.stats) return;
    const gc = window.goatcounter;
    if (gc && gc.count) gc.count({ path, title, event: !!event });
    else fileStats.push({ path, title, event: !!event });
  }
  if (CFG.stats && /^https:$/.test(location.protocol)) {
    window.goatcounter = { no_onload: true };
    const sc = document.createElement("script");
    sc.async = true;
    sc.src = "https://gc.zgo.at/count.js";
    sc.dataset.goatcounter = "https://" + CFG.stats + ".goatcounter.com/count";
    sc.onload = () => {
      const gc = window.goatcounter;
      if (!gc || !gc.count) return;
      fileStats.splice(0).forEach(e => gc.count(e));
    };
    document.head.appendChild(sc);
  }

  function afficher(id) {
    ["#lock", "#app", "#vitrine"].forEach(sel => $(sel).classList.toggle("hidden", sel !== id));
  }

  async function init() {
    $("#lockTitle").textContent = CFG.nomAsso || "PercuGaGa";
    if (!CAT) { RYTHMES = PUBLIC.concat(window.PERCUGAGA_RYTHMES || []); membre = true; }
    else {
      const memo = store.get("code", null);
      if (memo) {
        try { RYTHMES = PUBLIC.concat(await dechiffrer(memo)); membre = true; }
        catch { store.set("code", null); $("#lockErr").textContent = "Le code d'accès a changé : saisissez le nouveau code."; }
      }
    }
    const btn = $("#lockForm button[type=submit]");
    $("#lockForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = $("#code").value.trim().toLowerCase();
      if (!code) return;
      btn.disabled = true; btn.textContent = "Vérification…"; $("#lockErr").textContent = "";
      try {
        RYTHMES = PUBLIC.concat(await dechiffrer(code));
        membre = true;
        store.set("code", code);
        compter("connexion", "Nouvelle connexion (code saisi)", true);
        if (location.hash && location.hash !== "#morceaux") location.hash = "morceaux"; else route();
      } catch (err) {
        $("#lockErr").textContent = err.message === "https" ? "Ouvrez l'app via son adresse https." : "Code incorrect.";
        $("#code").select();
      } finally { btn.disabled = false; btn.textContent = "Entrer"; }
    });
    $("#toVitrine").onclick = () => { location.hash = "vitrine"; };
    route();
  }

  /* ---------- Utilitaires ---------- */
  function lvlHtml(n) {
    n = Number(n) || 0;
    if (!n) return "";
    return `<span class="lvl" title="${NIVEAUX[n] || ""}">${"●".repeat(n)}<i>${"●".repeat(3 - n)}</i></span>`;
  }
  function partMatches(p) {
    if (state.instr && p.instrument !== state.instr) return false;
    if (state.niveau && Number(p.niveau) !== state.niveau) return false;
    return true;
  }
  function findPart(partId) {
    for (const r of RYTHMES) for (const p of r.parties || []) if (p.id === partId) return { r, p };
    return null;
  }
  function youtubeId(v) {
    if (!v) return "";
    v = v.trim();
    const m = v.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/);
    if (m) return m[1];
    return /^[\w-]{11}$/.test(v) ? v : "";
  }
  function fmt(t) {
    t = Math.max(0, Math.floor(t || 0));
    return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  }

  /* ---------- En-tête ---------- */
  const LOGO = `<img class="mini-logo" src="icons/logo.png" alt="">`;
  function header({ title, sub, back }) {
    $("#topRow").innerHTML = (back
      ? `<button class="back" id="backBtn" aria-label="Retour"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button>`
      : LOGO) +
      `<div><h2>${esc(title)}</h2>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
    if (back) $("#backBtn").onclick = () => { history.length > 1 ? history.back() : (location.hash = "morceaux"); };
    $("#topExtra").innerHTML = "";
  }
  function setTab(name) {
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
  }

  /* ---------- Vue : liste des morceaux ---------- */
  function rythmeCard(r) {
    const parts = r.parties || [];
    const instrs = [...new Set(parts.map(p => p.instrument))];
    const nbDone = parts.filter(p => done.has(p.id)).length;
    const pct = parts.length ? Math.round(nbDone / parts.length * 100) : 0;
    return `<button class="card" data-r="${esc(r.id)}">
      <h3>${esc(r.nom)}</h3>
      <div class="meta">${esc(r.origine || "")}${r.origine ? " · " : ""}${parts.length} vidéo${parts.length > 1 ? "s" : ""}</div>
      <div class="tags">${instrs.map(i => `<span class="tag i-${esc(i)}">${esc(INSTR[i]?.label || i)}</span>`).join("")}</div>
      <div class="progress" title="${nbDone}/${parts.length} maîtrisées"><span style="width:${pct}%"></span></div>
    </button>`;
  }

  function viewMorceaux() {
    setTab("morceaux");
    header({ title: CFG.nomAsso || "PercuGaGa", sub: CFG.sousTitre });
    const instrChips = [["", "Tous"], ...Object.entries(INSTR).map(([k, v]) => [k, v.label])]
      .filter(([k]) => !k || RYTHMES.some(r => (r.parties || []).some(p => p.instrument === k)));
    $("#topExtra").innerHTML = `
      <input class="search" id="q" type="search" placeholder="Rechercher un morceau ou un tuto…" value="${esc(state.q)}">
      <div class="chips ${instrChips.length > 2 ? "" : "hidden"}" id="chipsI">${instrChips.map(([k, l]) => `<button class="chip ${state.instr === k ? "on" : ""}" data-i="${k}">${esc(l)}</button>`).join("")}</div>
      ${RYTHMES.some(r => (r.parties || []).some(p => Number(p.niveau))) ? "" : "<!--"}<div class="chips" id="chipsN">${[[0, "Tous niveaux"], [1, "Débutant"], [2, "Intermédiaire"], [3, "Avancé"]].map(([k, l]) => `<button class="chip ${state.niveau === k ? "on" : ""}" data-n="${k}">${l}</button>`).join("")}</div>${RYTHMES.some(r => (r.parties || []).some(p => Number(p.niveau))) ? "" : "-->"}`;
    $("#q").addEventListener("input", e => { state.q = e.target.value; renderList(); });
    $("#chipsI").addEventListener("click", e => { const b = e.target.closest(".chip"); if (!b) return; state.instr = b.dataset.i; viewMorceaux(); });
    $("#chipsN") && $("#chipsN").addEventListener("click", e => { const b = e.target.closest(".chip"); if (!b) return; state.niveau = Number(b.dataset.n); viewMorceaux(); });
    renderList();
  }

  function renderList() {
    const q = state.q.trim().toLowerCase();
    const list = RYTHMES.filter(r => {
      const parts = (r.parties || []).filter(partMatches);
      if (!parts.length) return false;
      if (!q) return true;
      return [r.nom, r.origine, ...parts.map(p => p.titre)].join(" ").toLowerCase().includes(q);
    }).sort((a, b) => (a.type === "tuto") - (b.type === "tuto") || (a.type === "tuto" ? 0 : a.nom.localeCompare(b.nom, "fr")));
    const rep = list.filter(r => r.type !== "tuto");
    const tut = list.filter(r => r.type === "tuto");
    $("#view").innerHTML = list.length
      ? (rep.length ? `<div class="section-title">Répertoire · ${rep.length} morceau${rep.length > 1 ? "x" : ""}</div><div class="grid">${rep.map(rythmeCard).join("")}</div>` : "")
        + (tut.length ? `<div class="section-title" style="margin-top:26px">Technique et conseils</div><div class="grid">${tut.map(rythmeCard).join("")}</div>` : "")
      : `<div class="empty">Aucun morceau ne correspond.</div>`;
    $("#view").querySelectorAll("[data-r]").forEach(b => b.onclick = () => { location.hash = "r-" + b.dataset.r; });
  }

  /* ---------- Vue : favoris ---------- */
  function partRow(r, p, active) {
    const instr = INSTR[p.instrument] || { label: p.instrument, ico: "🥁" };
    return `<button class="part ${active ? "active" : ""}" data-p="${esc(p.id)}">
      <span class="ico">${instr.ico}</span>
      <span class="txt"><b>${esc(p.titre)}</b><span>${r ? esc(r.nom) + " · " : ""}${esc(instr.label)}${Number(p.niveau) ? " · " + lvlHtml(p.niveau) : ""}</span></span>
      ${done.has(p.id) ? `<span class="done-dot" title="Maîtrisé">✔</span>` : ""}
      ${favs.has(p.id) ? `<span class="fav-dot" title="Favori">♥</span>` : ""}
    </button>`;
  }

  function viewFavoris() {
    setTab("favoris");
    header({ title: "Mes favoris", sub: "Les parties que je travaille" });
    const items = [...favs].map(findPart).filter(Boolean);
    $("#view").innerHTML = items.length
      ? items.map(({ r, p }) => partRow(r, p)).join("")
      : `<div class="empty">Aucun favori pour l'instant.<br>Touchez ♥ sur une vidéo pour la retrouver ici.</div>`;
    $("#view").querySelectorAll("[data-p]").forEach(b => b.onclick = () => { location.hash = "p-" + b.dataset.p; });
  }

  /* ---------- Vue : infos ---------- */
  function viewInfos() {
    setTab("infos");
    header({ title: "Infos", sub: CFG.slogan || CFG.nomAsso });
    const total = RYTHMES.reduce((n, r) => n + (r.parties || []).length, 0);
    const lieux = CFG.lieux || [];
    const contacts = CFG.contacts || [];
    $("#view").innerHTML = `
      ${CFG.infos ? `<div class="info-box">${esc(CFG.infos)}</div>` : ""}
      <div class="section-title">Ma progression</div>
      <div class="info-box">${done.size} partie${done.size > 1 ? "s" : ""} maîtrisée${done.size > 1 ? "s" : ""} sur ${total}<div class="progress" style="margin-top:10px"><span style="width:${total ? Math.round(done.size / total * 100) : 0}%"></span></div></div>
      ${lieux.length ? `<div class="section-title">${lieux.length > 1 ? "Lieux de répétition" : "Lieu de répétition"}</div>${lieux.map(l => `<div class="lieu"><b>${esc(l.ville)}</b><div>${esc(l.salle)}</div><div class="h">${esc(l.horaires)}</div></div>`).join("")}` : ""}
      ${contacts.length ? `<div class="section-title">Contact</div><div class="info-box">${contacts.map(c => `${esc(c.label)} : <b>${esc(c.valeur)}</b>`).join("<br>")}</div>` : ""}
      ${CFG.site ? `<div class="section-title">Site de l'association</div><div class="info-box"><a href="${esc(CFG.site)}">${esc(CFG.site.replace(/^https?:\/\//, ""))}</a></div>` : ""}
      ${CFG.youtube ? `<div class="section-title">Chaîne YouTube</div><div class="info-box"><a href="${esc(CFG.youtube)}">${esc(CFG.youtube.replace(/^https?:\/\/(www\.)?/, ""))}</a></div>` : ""}
      ${(CFG.liens || []).length ? `<div class="section-title">Pour aller plus loin</div>${CFG.liens.map(l => `<div class="lieu"><b>${esc(l.titre)}</b>${l.description ? `<div>${esc(l.description)}</div>` : ""}<div><a href="${esc(l.url)}" target="_blank" rel="noopener" style="color:var(--orange-d);font-weight:700">Ouvrir sur YouTube ›</a></div></div>`).join("")}` : ""}
      <div class="section-title">Vitrine publique</div>
      <div class="info-box">La page ouverte à tous (prestations, concerts, contact) : <a href="#vitrine">voir la vitrine ›</a></div>
      <div class="section-title">Installer l'app</div>
      <div class="info-box">iPhone : bouton Partager ▸ « Sur l'écran d'accueil ».\nAndroid : menu ⋮ ▸ « Installer l'application ».</div>
      ${CFG.stats ? `<div class="section-title">Confidentialité</div><div class="info-box">L'app compte les visites de façon anonyme (sans cookie, sans nom) pour savoir si elle est utilisée.</div>` : ""}
      <div class="section-title">Notation</div>
      <div class="info-box">B = basse · T = tonique · C = claqué · . = silence</div>
      <p style="margin-top:20px"><button class="btn ghost" id="logout">Se déconnecter</button></p>`;
    $("#logout").onclick = () => { store.set("code", null); store.set("auth", null); location.hash = ""; location.reload(); };
  }

  /* ---------- Lecteur vidéo (YouTube ou MP4) ---------- */
  let ytReady = null;
  function loadYT() {
    if (ytReady) return ytReady;
    ytReady = new Promise((resolve) => {
      if (window.YT && window.YT.Player) return resolve();
      window.onYouTubeIframeAPIReady = () => resolve();
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    });
    return ytReady;
  }

  let player = null;
  let loopTimer = null;

  function destroyPlayer() {
    clearInterval(loopTimer); loopTimer = null;
    if (player && player.destroy) try { player.destroy(); } catch { /* rien */ }
    player = null;
  }

  async function createPlayer(box, p) {
    destroyPlayer();
    const yt = youtubeId(p.youtube);
    const start = Number(p.debut) || 0;
    if (yt) {
      const ytLink = `https://www.youtube.com/watch?v=${yt}${start ? "&t=" + start + "s" : ""}`;
      const fallback = (msg) => {
        box.innerHTML = `<div class="no-video"><div>${msg}<br><br><a class="btn" style="text-decoration:none;background:#fff;color:var(--brun)" href="${ytLink}" target="_blank" rel="noopener">▶ Regarder sur YouTube</a></div></div>`;
      };
      if (!/^https?:$/.test(location.protocol)) {
        fallback("La lecture intégrée fonctionne une fois l'app en ligne (adresse http/https).");
        return null;
      }
      box.innerHTML = `<div id="ytp"></div>`;
      await loadYT();
      return new Promise((resolve) => {
        const ytp = new YT.Player("ytp", {
          videoId: yt,
          host: "https://www.youtube.com",
          playerVars: { start, rel: 0, modestbranding: 1, playsinline: 1, origin: location.origin },
          events: {
            onReady: () => resolve(ytp),
            onError: (e) => {
              const code = e && e.data;
              fallback(code === 101 || code === 150 ? "Cette vidéo n'autorise pas la lecture intégrée." : "Lecture impossible ici.");
              resolve(null);
            }
          }
        });
        player = {
          destroy: () => ytp.destroy(),
          time: () => (ytp.getCurrentTime ? ytp.getCurrentTime() : 0),
          seek: (t) => ytp.seekTo(t, true),
          rate: (r) => ytp.setPlaybackRate && ytp.setPlaybackRate(r),
          play: () => ytp.playVideo()
        };
      });
    }
    if (p.fichier) {
      box.innerHTML = `<video src="${esc(p.fichier)}" controls playsinline preload="metadata"></video>`;
      const v = box.querySelector("video");
      if (start) v.addEventListener("loadedmetadata", () => { v.currentTime = start; }, { once: true });
      player = {
        destroy: () => { v.pause(); v.removeAttribute("src"); v.load(); },
        time: () => v.currentTime,
        seek: (t) => { v.currentTime = t; },
        rate: (r) => { v.playbackRate = r; },
        play: () => v.play()
      };
      return player;
    }
    box.innerHTML = `<div class="no-video"><div>🎬<br>Vidéo bientôt disponible</div></div>`;
    return null;
  }

  /* ---------- Vue : un rythme ---------- */
  function viewRythme(r, partId) {
    setTab("morceaux");
    const parts = r.parties || [];
    const cur = parts.find(p => p.id === partId) || parts[0];
    header({ title: r.nom, sub: r.origine, back: true });

    if (!cur) { $("#view").innerHTML = `<div class="empty">Aucune vidéo pour ce rythme.</div>`; return; }
    const rate = store.get("rate", 1);

    $("#view").innerHTML = `
      <div class="detail">
        <div>
          <div class="player-wrap" id="pbox"></div>
          <div class="actions">
            <button class="btn ghost ${favs.has(cur.id) ? "fav-on" : ""}" id="favBtn">${favs.has(cur.id) ? "♥ Favori" : "♡ Favori"}</button>
            <button class="btn ghost ${done.has(cur.id) ? "done-on" : ""}" id="doneBtn">${done.has(cur.id) ? "✔ Maîtrisé" : "Je maîtrise"}</button>
          </div>
          <div class="controls" id="ctrls">
            <div class="ctrl-row">
              <span class="ctrl-label">Vitesse</span>
              <div class="seg" id="rates">${RATES.map(x => `<button data-rate="${x}" class="${x === rate ? "on" : ""}">${x === 1 ? "Normale" : "×" + String(x).replace(".", ",")}</button>`).join("")}</div>
              <button class="pill" id="back5">↺ 5 s</button>
            </div>
            <div class="ctrl-row">
              <span class="ctrl-label">Boucle sur un passage</span>
              <button class="pill" id="setA">Début [A</button>
              <button class="pill" id="setB">Fin B]</button>
              <button class="pill" id="clearAB">Effacer</button>
              <span class="loop-info" id="loopInfo">Aucune boucle</span>
            </div>
          </div>
          ${cur.notation ? `<div class="section-title">Phrasé</div><div class="notation">${esc(cur.notation)}<div class="legend">B = basse · T = tonique · C = claqué · . = silence</div></div>` : ""}
        </div>
        <div>
          ${r.description ? `<div class="section-title">À propos</div><div class="info-box">${esc(r.description)}</div>` : ""}
          <div class="section-title">Vidéos</div>
          <div id="partList">${parts.map(p => partRow(null, p, p.id === cur.id)).join("")}</div>
        </div>
      </div>`;

    $("#partList").querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
      history.replaceState(null, "", "#p-" + b.dataset.p);
      viewRythme(r, b.dataset.p);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    $("#favBtn").onclick = () => { favs.has(cur.id) ? favs.delete(cur.id) : favs.add(cur.id); saveSets(); refreshButtons(); };
    $("#doneBtn").onclick = () => { done.has(cur.id) ? done.delete(cur.id) : done.add(cur.id); saveSets(); refreshButtons(); };
    function refreshButtons() {
      const f = $("#favBtn"), d = $("#doneBtn");
      f.classList.toggle("fav-on", favs.has(cur.id)); f.textContent = favs.has(cur.id) ? "♥ Favori" : "♡ Favori";
      d.classList.toggle("done-on", done.has(cur.id)); d.textContent = done.has(cur.id) ? "✔ Maîtrisé" : "Je maîtrise";
      $("#partList").innerHTML = parts.map(p => partRow(null, p, p.id === cur.id)).join("");
      $("#partList").querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
        history.replaceState(null, "", "#p-" + b.dataset.p); viewRythme(r, b.dataset.p); window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    // Lecteur et commandes
    const loop = { a: null, b: null };
    const ctrls = $("#ctrls");
    ctrls.style.opacity = ".5"; ctrls.style.pointerEvents = "none";

    compter("video-" + cur.id, r.nom + " · " + cur.titre, true);
    createPlayer($("#pbox"), cur).then((pl) => {
      if (!pl || !player) return;
      ctrls.style.opacity = ""; ctrls.style.pointerEvents = "";
      player.rate(rate);

      $("#rates").onclick = (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const x = Number(b.dataset.rate);
        player.rate(x); store.set("rate", x);
        $("#rates").querySelectorAll("button").forEach(y => y.classList.toggle("on", y === b));
      };
      $("#back5").onclick = () => player.seek(Math.max(0, player.time() - 5));
      const info = () => {
        $("#setA").classList.toggle("on", loop.a !== null);
        $("#setB").classList.toggle("on", loop.b !== null);
        $("#loopInfo").textContent = loop.a === null ? "Aucune boucle"
          : loop.b === null ? `Départ ${fmt(loop.a)} — choisissez la fin`
          : `Boucle ${fmt(loop.a)} → ${fmt(loop.b)}`;
      };
      $("#setA").onclick = () => { loop.a = player.time(); if (loop.b !== null && loop.b <= loop.a) loop.b = null; info(); };
      $("#setB").onclick = () => {
        const t = player.time();
        if (loop.a === null || t <= loop.a + 0.5) { $("#loopInfo").textContent = "Placez d'abord le début, puis la fin plus loin."; return; }
        loop.b = t; player.seek(loop.a); info();
      };
      $("#clearAB").onclick = () => { loop.a = loop.b = null; info(); };
      loopTimer = setInterval(() => {
        if (player && loop.a !== null && loop.b !== null && player.time() >= loop.b) player.seek(loop.a);
      }, 150);
    });
  }

  /* ---------- Vitrine publique (sans code) ---------- */
  let allerResa = false;
  const vignette = (r) => {
    const p = (r.parties || []).find(x => youtubeId(x.youtube));
    return p ? `https://i.ytimg.com/vi/${youtubeId(p.youtube)}/hqdefault.jpg` : "";
  };
  const telLien = (txt) => esc(txt).replace(/(0\d(?:[ .]?\d{2}){4})/g, m => `<a href="tel:${m.replace(/[ .]/g, "")}">${m}</a>`);

  function viewVitrine() {
    const V = CFG.vitrine || {};
    const concerts = PUBLIC.slice().sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const lieux = CFG.lieux || [], contacts = CFG.contacts || [];
    $("#vview").innerHTML = `
      <section class="v-hero">
        <img class="v-logo" src="icons/logo.png" alt="PercuGaGa">
        <div class="v-band">Rochefort-du-Gard</div>
        <h1>${esc(V.titre || CFG.nomAsso || "PercuGaGa")}</h1>
        <p class="v-slogan">${esc(CFG.slogan || "")}</p>
        <div class="v-cta">
          <button class="btn" id="vResaBtn">Réserver le groupe</button>
          <button class="btn ghost" id="vMembres">Espace adhérents</button>
        </div>
      </section>
      <div class="v-main">
        ${V.presentation ? `<p class="v-lead">${esc(V.presentation)}</p>` : ""}
        ${(V.prestations || []).length ? `<h2 class="v-h2">Nos prestations</h2>
          <div class="v-grid">${V.prestations.map(x => `<div class="v-card"><b>${esc(x.titre)}</b>${x.texte ? `<span>${esc(x.texte)}</span>` : ""}</div>`).join("")}</div>` : ""}
        ${concerts.length ? `<h2 class="v-h2">En concert</h2>
          <div class="v-concerts">${concerts.map(r => {
            const img = vignette(r), n = (r.parties || []).length;
            return `<button class="v-concert" data-v="${esc(r.id)}">
              <span class="v-thumb">${img ? `<img src="${img}" alt="" loading="lazy" onerror="this.remove()">` : ""}<span class="v-play">▶</span></span>
              <b>${esc(r.nom)}</b><small>${n} vidéo${n > 1 ? "s" : ""}</small></button>`;
          }).join("")}</div>` : ""}
        <h2 class="v-h2" id="v-resa">Réserver le groupe</h2>
        <div class="info-box">${esc(V.reservation || "")}${contacts.length ? `<div class="v-contacts">${contacts.map(c => `<div>${esc(c.label)} : <b>${telLien(c.valeur)}</b></div>`).join("")}</div>` : ""}</div>
        ${V.cours || lieux.length ? `<h2 class="v-h2">Jouer avec nous</h2>
          ${V.cours ? `<div class="info-box">${esc(V.cours)}</div>` : ""}
          ${lieux.map(l => `<div class="lieu" style="margin-top:10px"><b>${esc(l.ville)}</b><div>${esc(l.salle)}</div><div class="h">${esc(l.horaires)}</div></div>`).join("")}` : ""}
        <div class="v-liens">
          ${CFG.site ? `<a href="${esc(CFG.site)}" target="_blank" rel="noopener">Site de l'association ›</a>` : ""}
          ${CFG.youtube ? `<a href="${esc(CFG.youtube)}" target="_blank" rel="noopener">Chaîne YouTube ›</a>` : ""}
        </div>
        <p class="v-pied">${esc(CFG.slogan || "")}</p>
      </div>`;
    $("#vResaBtn").onclick = () => $("#v-resa").scrollIntoView({ behavior: "smooth" });
    $("#vMembres").onclick = () => { location.hash = "adherents"; };
    $("#vview").querySelectorAll("[data-v]").forEach(b => b.onclick = () => { location.hash = "v-" + b.dataset.v; });
    if (allerResa) { allerResa = false; setTimeout(() => $("#v-resa").scrollIntoView(), 50); }
  }

  function viewConcert(id, partId) {
    const r = PUBLIC.find(x => x.id === id);
    if (!r) { location.hash = "vitrine"; return; }
    const parts = r.parties || [];
    const cur = parts.find(p => p.id === partId) || parts[0];
    $("#vview").innerHTML = `
      <div class="v-top">
        <button class="back" id="vBack" aria-label="Retour"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button>
        <div><h2>${esc(r.nom)}</h2><small>PercuGaGa en concert</small></div>
      </div>
      <div class="v-main">
        <div class="player-wrap" id="pbox"></div>
        ${parts.length > 1 ? `<div class="section-title">Versions</div>${parts.map(p => `<button class="part ${p.id === cur.id ? "active" : ""}" data-vp="${esc(p.id)}"><span class="ico">🎬</span><span class="txt"><b>${esc(p.titre)}</b></span></button>`).join("")}` : ""}
        <button class="btn full" id="vResa2" style="margin-top:16px">Réserver le groupe</button>
      </div>`;
    $("#vBack").onclick = () => { location.hash = "vitrine"; };
    $("#vResa2").onclick = () => { allerResa = true; location.hash = "vitrine"; };
    $("#vview").querySelectorAll("[data-vp]").forEach(b => b.onclick = () => { destroyPlayer(); viewConcert(id, b.dataset.vp); });
    if (cur) { compter("vitrine-video-" + cur.id, r.nom + " · " + cur.titre, true); createPlayer($("#pbox"), cur); }
  }

  /* ---------- Routage ---------- */
  function route() {
    destroyPlayer();
    const h = decodeURIComponent(location.hash.slice(1));
    compter("/" + (h || "morceaux"), document.title);
    window.scrollTo(0, 0);
    if (h === "vitrine" || h.startsWith("v-")) {
      afficher("#vitrine");
      return h === "vitrine" ? viewVitrine() : viewConcert(h.slice(2));
    }
    if (!membre) { afficher("#lock"); return; }
    afficher("#app");
    if (h.startsWith("p-")) {
      const f = findPart(h.slice(2));
      if (f) return viewRythme(f.r, f.p.id);
    }
    if (h.startsWith("r-")) {
      const r = RYTHMES.find(x => x.id === h.slice(2));
      if (r) return viewRythme(r);
    }
    if (h === "favoris") return viewFavoris();
    if (h === "infos") return viewInfos();
    return viewMorceaux();
  }

  window.addEventListener("hashchange", () => route());
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]"); if (!b) return;
    location.hash = b.dataset.tab;
  });

  /* ---------- Installation (PWA) ---------- */
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  init();
})();
