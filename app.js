/* =====================================================
   CineCatálogo — catálogo legal de filmes, séries e animes
   Dados: API oficial TMDB (https://www.themoviedb.org)
   ===================================================== */

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";
const KEY_STORAGE = "tmdb_api_key";

// ===== Genres (TMDB → pt-BR) =====
const GENRES = {
  28: "Ação", 12: "Aventura", 16: "Animação", 35: "Comédia", 80: "Crime",
  99: "Documentário", 18: "Drama", 10751: "Família", 14: "Fantasia", 36: "História",
  27: "Terror", 10402: "Música", 9648: "Mistério", 10749: "Romance",
  878: "Ficção Científica", 10770: "Cinema-TV", 53: "Suspense", 10752: "Guerra", 37: "Faroeste",
  10759: "Ação & Aventura", 10762: "Infantil", 10763: "Notícias", 10764: "Reality",
  10765: "Sci-Fi & Fantasia", 10766: "Novela", 10767: "Talk Show", 10768: "Guerra & Política",
};

// ===== Fileiras por aba =====
const ROWS = {
  filmes: [
    { title: "🔥 Em alta esta semana", path: "/trending/movie/week", type: "movie" },
    { title: "⭐ Populares", path: "/movie/popular", type: "movie" },
    { title: "🏆 Mais bem avaliados", path: "/movie/top_rated", type: "movie" },
    { title: "🎬 Próximos lançamentos", path: "/movie/upcoming", type: "movie" },
  ],
  series: [
    { title: "🔥 Em alta esta semana", path: "/trending/tv/week", type: "tv" },
    { title: "⭐ Populares", path: "/tv/popular", type: "tv" },
    { title: "🏆 Mais bem avaliados", path: "/tv/top_rated", type: "tv" },
  ],
  animes: [
    {
      title: "🇯🇵 Filmes de anime populares", path: "/discover/movie", type: "movie",
      params: { with_genres: "16", with_original_language: "ja", sort_by: "popularity.desc", "vote_count.gte": "30" },
    },
    {
      title: "📺 Séries de anime", path: "/discover/tv", type: "tv",
      params: { with_genres: "16", with_original_language: "ja", sort_by: "popularity.desc" },
    },
    {
      title: "🏆 Animes mais bem avaliados", path: "/discover/movie", type: "movie",
      params: { with_genres: "16", with_original_language: "ja", sort_by: "vote_average.desc", "vote_count.gte": "500" },
    },
  ],
};

// ===== Internet Archive — filmes grátis (acervo aberto / domínio público) =====
const IA_BASE = "collection:feature_films AND mediatype:(movies)";
const IA_FIELDS = ["identifier", "title", "year", "downloads", "addeddate", "avg_rating", "num_reviews", "creator"];

const GRATIS_ROWS = [
  { title: "🔥 Clássicos mais populares", q: IA_BASE, sort: "downloads" },
  { title: "🆕 Adicionados recentemente", q: IA_BASE, sort: "addeddate" },
  { title: "🚀 Ficção científica", q: `${IA_BASE} AND subject:"science fiction"`, sort: "downloads" },
  { title: "👻 Terror e suspense", q: `${IA_BASE} AND (subject:"horror" OR subject:"thriller")`, sort: "downloads" },
  { title: "😂 Comédias clássicas", q: `${IA_BASE} AND subject:"comedy"`, sort: "downloads" },
  { title: "💥 Ação e aventura", q: `${IA_BASE} AND (subject:"action" OR subject:"adventure")`, sort: "downloads" },
  { title: "🤠 Faroeste", q: `${IA_BASE} AND subject:"western"`, sort: "downloads" },
  { title: "🎨 Animação clássica", q: `${IA_BASE} AND subject:"animation"`, sort: "downloads" },
  { title: "💘 Romance", q: `${IA_BASE} AND subject:"romance"`, sort: "downloads" },
  { title: "🎵 Musicais", q: `${IA_BASE} AND subject:"musical"`, sort: "downloads" },
];

async function iaSearch(q, rows = 60) {
  const url = new URL("https://archive.org/advancedsearch.php");
  url.searchParams.set("q", q);
  IA_FIELDS.forEach((f) => url.searchParams.append("fl[]", f));
  url.searchParams.set("rows", String(rows));
  url.searchParams.set("page", "1");
  url.searchParams.set("output", "json");
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error("Falha ao consultar o Internet Archive");
  const data = await res.json();
  return (data.response?.docs || []).filter((d) => d.identifier && d.title);
}

function formatCount(n) {
  n = Number(n) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",") + " mi";
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(".", ",") + " mil";
  return String(n);
}

function iaCardHTML(item) {
  const thumb = `https://archive.org/services/img/${encodeURIComponent(item.identifier)}`;
  return `
    <div class="card" data-type="ia" data-id="${esc(item.identifier)}" title="${esc(item.title)}">
      <img class="card-poster" src="${thumb}" alt="Pôster de ${esc(item.title)}" loading="lazy"
           onerror="this.outerHTML='<div class=card-fallback>🎞️</div>'">
      <span class="card-badge free">▶ GRÁTIS</span>
      <span class="card-type">Clássico</span>
      <div class="card-info">
        <div class="card-title">${esc(item.title)}</div>
        <div class="card-meta">${item.year ? item.year + " · " : ""}⬇ ${formatCount(item.downloads)}</div>
      </div>
    </div>`;
}

async function renderGratis() {
  const rid = ++state.requestId;
  state.tab = "gratis";
  $search.value = "";
  $main.innerHTML = GRATIS_ROWS.map((r) => `
    <section class="row" data-iarow="${esc(r.title)}">
      <h2 class="row-title">${esc(r.title)} <span class="row-sub">· Internet Archive</span></h2>
      <div class="row-scroller">${skeletonRowHTML()}</div>
    </section>`).join("");

  GRATIS_ROWS.forEach(async (row) => {
    const section = $main.querySelector(`[data-iarow="${CSS.escape(row.title)}"]`);
    const scroller = section?.querySelector(".row-scroller");
    if (!scroller) return;
    try {
      let items = await iaSearch(row.q);
      if (rid !== state.requestId) return;
      items.sort((a, b) => (Number(b[row.sort]) || 0) - (Number(a[row.sort]) || 0));
      items = items.slice(0, 20);
      scroller.innerHTML = items.length
        ? items.map(iaCardHTML).join("")
        : `<p style="color:var(--muted);padding:20px">Nada encontrado.</p>`;
    } catch (err) {
      if (rid !== state.requestId) return;
      scroller.innerHTML = `<div class="state" style="padding:30px"><div class="big">⚠️</div><p>${esc(err.message)}</p></div>`;
    }
  });
}

async function renderGratisSearch(query) {
  const rid = ++state.requestId;
  // sanitiza para a sintaxe de busca do Archive (Lucene)
  const safe = query.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, " ").trim();
  if (!safe) return renderGratis();
  $main.innerHTML = `
    <section class="row">
      <h2 class="row-title">🔍 Filmes grátis para "${esc(query)}"</h2>
      <div class="grid">${skeletonRowHTML(12)}</div>
    </section>`;
  try {
    let items = await iaSearch(`${IA_BASE} AND (${safe})`, 60);
    if (rid !== state.requestId) return;
    items.sort((a, b) => (Number(b.downloads) || 0) - (Number(a.downloads) || 0));
    const grid = $main.querySelector(".grid");
    grid.innerHTML = items.length
      ? items.map(iaCardHTML).join("")
      : `<div class="state" style="grid-column:1/-1"><div class="big">🤷</div><h3>Nada encontrado</h3><p>Tente outros termos de busca.</p></div>`;
  } catch (err) {
    if (rid !== state.requestId) return;
    $main.querySelector(".grid").innerHTML = `<div class="state" style="grid-column:1/-1"><div class="big">⚠️</div><p>${esc(err.message)}</p></div>`;
  }
}

async function openIADetails(identifier) {
  $modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $modalCard.innerHTML = `<div class="modal-loading"><span class="spin">🎞️</span><p>Carregando player...</p></div>`;
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`);
    if (!res.ok) throw new Error("Filme não encontrado no Internet Archive");
    const meta = await res.json();
    const m = meta.metadata || {};
    const title = m.title || identifier;
    const desc = String(m.description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const subjects = (Array.isArray(m.subject) ? m.subject : m.subject ? [m.subject] : []).map(String);
    const creator = Array.isArray(m.creator) ? m.creator.join(", ") : m.creator;

    $modalCard.innerHTML = `
      <button class="modal-close" data-close>✕</button>
      <div class="modal-hero" style="background-image:url('https://archive.org/services/img/${esc(identifier)}')"></div>
      <div class="modal-body">
        <h2 class="modal-title">${esc(title)}</h2>
        <div class="modal-meta">
          <span class="pill gold">▶ Grátis e legal</span>
          ${m.year ? `<span class="pill">📅 ${esc(String(m.year))}</span>` : ""}
          ${creator ? `<span class="pill">🎬 ${esc(creator)}</span>` : ""}
          ${subjects.slice(0, 4).map((s) => `<span class="pill red">${esc(s.slice(0, 30))}</span>`).join("")}
        </div>
        <h3>Player oficial (Internet Archive)</h3>
        <div class="trailer-wrap">
          <iframe src="https://archive.org/embed/${esc(identifier)}" title="${esc(title)}"
                  allow="fullscreen; autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>
        </div>
        ${desc ? `<p class="modal-overview" style="margin-top:18px">${esc(desc.slice(0, 600))}${desc.length > 600 ? "…" : ""}</p>` : ""}
        <div class="providers" style="margin-top:16px">
          <a class="provider" href="https://archive.org/details/${esc(identifier)}" target="_blank" rel="noopener">
            📼 <span><span class="p-name">Abrir no Internet Archive</span><br><span class="p-type">Ficha completa e download →</span></span>
          </a>
        </div>
        <p class="no-trailer" style="margin-top:12px">Filme fornecido pelo acervo aberto do <a href="https://archive.org" target="_blank" rel="noopener">Internet Archive</a>. O player é incorporado diretamente do Archive.</p>
      </div>`;
  } catch (err) {
    $modalCard.innerHTML = `<button class="modal-close" data-close>✕</button>
      <div class="modal-loading"><div style="font-size:2.6rem">⚠️</div><p>${esc(err.message)}</p></div>`;
  }
}

// ===== Estado =====
const state = { tab: "filmes", requestId: 0 };

// ===== DOM =====
const $main = document.getElementById("main");
const $modal = document.getElementById("modal");
const $modalCard = document.getElementById("modalCard");
const $keyOverlay = document.getElementById("keyOverlay");
const $keyInput = document.getElementById("keyInput");
const $keyError = document.getElementById("keyError");
const $search = document.getElementById("searchInput");

// ===== Chave de API =====
function getKey() { return localStorage.getItem(KEY_STORAGE) || ""; }
function saveKey(k) { localStorage.setItem(KEY_STORAGE, k.trim()); }
function isV4Token(k) { return k.startsWith("eyJ") || k.length > 40; }

// ===== Chamada à API =====
async function api(path, params = {}) {
  const key = getKey();
  if (!key) throw Object.assign(new Error("NO_KEY"), { code: "NO_KEY" });

  const url = new URL(API + path);
  url.searchParams.set("language", "pt-BR");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const headers = { accept: "application/json" };
  if (isV4Token(key)) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  const res = await fetch(url.toString(), { headers });
  if (res.status === 401) throw Object.assign(new Error("Chave inválida"), { code: "AUTH" });
  if (!res.ok) throw Object.assign(new Error("Erro " + res.status), { code: "HTTP" });
  return res.json();
}

// ===== Helpers =====
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function posterUrl(item, size = "w342") {
  return item.poster_path ? IMG + "/" + size + item.poster_path : null;
}

function yearOf(item) {
  const d = item.release_date || item.first_air_date || "";
  return d ? d.slice(0, 4) : "";
}

function ratingOf(item) {
  return item.vote_average ? item.vote_average.toFixed(1) : null;
}

function debounce(fn, ms) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ===== Card =====
function cardHTML(item, type) {
  const poster = posterUrl(item);
  const rating = ratingOf(item);
  const year = yearOf(item);
  const img = poster
    ? `<img class="card-poster" src="${esc(poster)}" alt="Pôster de ${esc(item.title || item.name)}" loading="lazy"
         onerror="this.outerHTML='<div class=card-fallback>🎬</div>'">`
    : `<div class="card-fallback">🎬</div>`;
  return `
    <div class="card" data-type="${esc(type || item._type || "movie")}" data-id="${item.id}" title="${esc(item.title || item.name)}">
      ${img}
      ${rating ? `<span class="card-badge">⭐ ${rating}</span>` : ""}
      <span class="card-type">${type === "tv" || item._type === "tv" ? "Série" : "Filme"}</span>
      <div class="card-info">
        <div class="card-title">${esc(item.title || item.name)}</div>
        <div class="card-meta">${year ? year + " · " : ""}${rating ? "⭐ " + rating + "/10" : "Sem nota"}</div>
      </div>
    </div>`;
}

function skeletonRowHTML(n = 8) {
  return Array.from({ length: n }, () =>
    `<div class="skel"><div class="sk-img"></div><div class="sk-line"></div><div class="sk-line short"></div></div>`
  ).join("");
}

// ===== Render de fileiras (aba) =====
async function renderTab(tab) {
  const rid = ++state.requestId;
  state.tab = tab;
  $search.value = "";

  const rows = ROWS[tab];
  $main.innerHTML = rows.map((r) => `
    <section class="row" data-row="${esc(r.title)}">
      <h2 class="row-title">${esc(r.title)}</h2>
      <div class="row-scroller">${skeletonRowHTML()}</div>
    </section>`).join("");

  // Busca todas em paralelo e preenche conforme chegam
  rows.forEach(async (row, i) => {
    const section = $main.querySelector(`[data-row="${CSS.escape(row.title)}"]`);
    const scroller = section?.querySelector(".row-scroller");
    if (!scroller) return;
    try {
      const data = await api(row.path, row.params || {});
      if (rid !== state.requestId) return; // aba mudou enquanto carregava
      const items = (data.results || []).filter((x) => x.poster_path || x.backdrop_path).slice(0, 24);
      items.forEach((it) => (it._type = row.type));
      scroller.innerHTML = items.length
        ? items.map((it) => cardHTML(it, row.type)).join("")
        : `<p style="color:var(--muted);padding:20px">Nada encontrado aqui.</p>`;

      // Hero: primeiro item com backdrop da primeira fileira com sucesso
      if (i === 0) {
        const hero = items.find((it) => it.backdrop_path);
        if (hero) renderHero(hero);
      }
    } catch (err) {
      if (rid !== state.requestId) return;
      handleError(err, scroller);
    }
  });
}

function renderHero(item) {
  const hero = document.createElement("section");
  hero.className = "hero";
  const rating = ratingOf(item);
  hero.innerHTML = `
    <div class="hero-bg" style="background-image:url('${IMG}/w1280${esc(item.backdrop_path)}')"></div>
    <div class="hero-content">
      <div class="hero-kicker">🔥 Destaque</div>
      <h1 class="hero-title">${esc(item.title || item.name)}</h1>
      <div class="hero-meta">
        ${rating ? `<span>⭐ ${rating}/10</span>` : ""}
        ${yearOf(item) ? `<span>📅 ${yearOf(item)}</span>` : ""}
        <span>🎬 ${item._type === "tv" ? "Série" : "Filme"}</span>
      </div>
      <p class="hero-overview">${esc(item.overview || "")}</p>
      <button class="hero-btn" data-type="${esc(item._type)}" data-id="${item.id}">▶ Ver detalhes</button>
    </div>`;
  $main.prepend(hero);
}

function handleError(err, container) {
  if (err.code === "NO_KEY" || err.code === "AUTH") {
    container.innerHTML = `
      <div class="state" style="grid-column:1/-1">
        <div class="big">🔑</div>
        <h3>${err.code === "AUTH" ? "Chave de API inválida" : "Configure sua chave de API"}</h3>
        <p>O CineCatálogo usa a API gratuita do TMDB para funcionar.</p>
        <button data-open-key>Configurar chave</button>
      </div>`;
    return;
  }
  container.innerHTML = `
    <div class="state" style="grid-column:1/-1">
      <div class="big">⚠️</div>
      <h3>Algo deu errado</h3>
      <p>${esc(err.message)}</p>
      <button onclick="location.reload()">Tentar de novo</button>
    </div>`;
}

// ===== Busca =====
async function renderSearch(query) {
  const rid = ++state.requestId;
  $main.innerHTML = `
    <section class="row">
      <h2 class="row-title">🔍 Resultados para "${esc(query)}"</h2>
      <div class="grid">${Array.from({ length: 12 }, () =>
        `<div class="skel"><div class="sk-img"></div><div class="sk-line"></div><div class="sk-line short"></div></div>`).join("")}</div>
    </section>`;

  try {
    const data = await api("/search/multi", { query, include_adult: "false", page: 1 });
    if (rid !== state.requestId) return;
    const items = (data.results || []).filter((x) => (x.media_type === "movie" || x.media_type === "tv") && (x.poster_path || x.backdrop_path));
    const grid = $main.querySelector(".grid");
    grid.innerHTML = items.length
      ? items.map((it) => cardHTML(it, it.media_type)).join("")
      : `<div class="state" style="grid-column:1/-1"><div class="big">🤷</div><h3>Nada encontrado</h3><p>Tente outros termos de busca.</p></div>`;
  } catch (err) {
    if (rid !== state.requestId) return;
    handleError(err, $main.querySelector(".grid"));
  }
}

// ===== Modal de detalhes =====
async function openDetails(type, id) {
  $modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $modalCard.innerHTML = `<div class="modal-loading"><span class="spin">🎬</span><p>Carregando...</p></div>`;

  try {
    const d = await api(`/${type}/${id}`, { append_to_response: "videos,credits,watch/providers" });

    const title = d.title || d.name;
    const year = yearOf(d);
    const rating = ratingOf(d);
    const runtime = type === "movie" ? d.runtime : (d.episode_run_time?.[0] || null);
    const genres = (d.genres || []).map((g) => GENRES[g.id] || g.name).slice(0, 4);
    const cast = (d.credits?.cast || []).slice(0, 12);

    // Trailer (YouTube)
    const vids = d.videos?.results || [];
    const trailer =
      vids.find((v) => v.site === "YouTube" && v.type === "Trailer") ||
      vids.find((v) => v.site === "YouTube" && v.type === "Teaser") ||
      vids.find((v) => v.site === "YouTube");

    // Onde assistir (Brasil)
    const br = d["watch/providers"]?.results?.BR;
    const sections = [
      { key: "free", label: "🆓 Grátis" },
      { key: "ads", label: "📺 Grátis com anúncios" },
      { key: "flatrate", label: "Streaming (incluso na assinatura)" },
      { key: "rent", label: "Alugar" },
      { key: "buy", label: "Comprar" },
    ];
    let providersHTML = "";
    if (br) {
      for (const s of sections) {
        const list = br[s.key];
        if (!list?.length) continue;
        providersHTML += `<h3 style="font-size:.9rem;color:var(--muted);margin:14px 0 8px">${s.label}</h3><div class="providers">`;
        for (const p of list.slice(0, 6)) {
          providersHTML += `
            <a class="provider" href="${esc(br.link || "#")}" target="_blank" rel="noopener">
              ${p.logo_path ? `<img src="${IMG}/w92${esc(p.logo_path)}" alt="${esc(p.provider_name)}" onerror="this.style.display='none'">` : ""}
              <span><span class="p-name">${esc(p.provider_name)}</span><br><span class="p-type">Ver na plataforma →</span></span>
            </a>`;
        }
        providersHTML += `</div>`;
      }
      if (!providersHTML) providersHTML = `<p class="no-trailer">Não encontrado no Brasil — veja <a href="https://www.themoviedb.org" target="_blank" rel="noopener">no TMDB</a>.</p>`;
    } else {
      providersHTML = `<p class="no-trailer">Sem informação de onde assistir no Brasil.</p>`;
    }

    $modalCard.innerHTML = `
      <button class="modal-close" data-close>✕</button>
      <div class="modal-hero" style="background-image:url('${IMG}/${d.backdrop_path ? "w1280" + esc(d.backdrop_path) : "w780" + esc(d.poster_path || "")}')"></div>
      <div class="modal-body">
        <h2 class="modal-title">${esc(title)} ${year ? `<span style="color:var(--muted);font-weight:400">(${year})</span>` : ""}</h2>
        ${d.tagline ? `<p class="modal-tagline">"${esc(d.tagline)}"</p>` : ""}
        <div class="modal-meta">
          ${rating ? `<span class="pill gold">⭐ ${rating}/10</span>` : ""}
          <span class="pill">${type === "tv" ? "Série" : "Filme"}</span>
          ${runtime ? `<span class="pill">⏱ ${runtime} min</span>` : ""}
          ${d.status ? `<span class="pill">${esc(d.status)}</span>` : ""}
          ${genres.map((g) => `<span class="pill red">${esc(g)}</span>`).join("")}
        </div>
        <p class="modal-overview">${esc(d.overview || "Sem sinopse disponível.")}</p>

        ${cast.length ? `
          <h3>Elenco</h3>
          <div class="cast">
            ${cast.map((c) => `
              <div class="cast-item">
                ${c.profile_path
                  ? `<img src="${IMG}/w185${esc(c.profile_path)}" alt="${esc(c.name)}" loading="lazy" onerror="this.outerHTML='<div class=cast-ph>👤</div>'">`
                  : `<div class="cast-ph">👤</div>`}
                <div class="cast-name">${esc(c.name)}</div>
                <div class="cast-char">${esc(c.character || "")}</div>
              </div>`).join("")}
          </div>` : ""}

        <h3>📺 Trailer</h3>
        ${trailer
          ? `<div class="trailer-wrap"><iframe src="https://www.youtube.com/embed/${esc(trailer.key)}" title="Trailer de ${esc(title)}" allow="fullscreen" allowfullscreen loading="lazy"></iframe></div>`
          : `<p class="no-trailer">Nenhum trailer disponível.</p>`}

        <h3>🍿 Onde assistir (Brasil — plataformas oficiais)</h3>
        ${providersHTML}
      </div>`;
  } catch (err) {
    $modalCard.innerHTML = `
      <button class="modal-close" data-close>✕</button>
      <div class="modal-loading"><div class="big" style="font-size:2.6rem">⚠️</div><p>${esc(err.message)}</p></div>`;
    if (err.code === "AUTH" || err.code === "NO_KEY") setTimeout(openKeyOverlay, 600);
  }
}

function closeModal() {
  $modal.classList.add("hidden");
  $modalCard.innerHTML = "";
  document.body.style.overflow = "";
}

// ===== Overlay de chave =====
function openKeyOverlay() {
  $keyOverlay.classList.remove("hidden");
  $keyError.classList.add("hidden");
  $keyInput.value = getKey();
  setTimeout(() => $keyInput.focus(), 50);
}
function closeKeyOverlay() {
  $keyOverlay.classList.add("hidden");
  if (getKey()) renderTab(state.tab);
}

// ===== Eventos =====
document.getElementById("tabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (!btn) return;
  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  btn.classList.add("active");
  if (btn.dataset.tab === "gratis") renderGratis();
  else renderTab(btn.dataset.tab);
  window.scrollTo({ top: 0, behavior: "smooth" });
});

$search.addEventListener("input", debounce(() => {
  const q = $search.value.trim();
  if (state.tab === "gratis") {
    if (q.length >= 2) renderGratisSearch(q);
    else renderGratis();
    return;
  }
  if (q.length >= 2) renderSearch(q);
  else if (q.length === 0) renderTab(state.tab);
}, 450));

// Delegação: cards e botões do hero
$main.addEventListener("click", (e) => {
  const openKey = e.target.closest("[data-open-key]");
  if (openKey) return openKeyOverlay();
  const card = e.target.closest(".card, .hero-btn");
  if (!card) return;
  const type = card.dataset.type || card.closest(".card")?.dataset.type;
  const id = card.dataset.id || card.closest(".card")?.dataset.id;
  if (type === "ia" && id) openIADetails(id);
  else if (type && id) openDetails(type, id);
});

// Fechar modal
$modal.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeModal(); });
$keyOverlay.addEventListener("click", (e) => { if (e.target.closest("[data-close-key]")) closeKeyOverlay(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeModal(); closeKeyOverlay(); }
});

// Configuração de chave
document.getElementById("btnConfig").addEventListener("click", openKeyOverlay);
document.getElementById("btnCloseKey").addEventListener("click", closeKeyOverlay);
document.getElementById("btnSaveKey").addEventListener("click", async () => {
  const k = $keyInput.value.trim();
  if (!k) return;
  saveKey(k);
  $keyError.classList.add("hidden");
  // Testa a chave antes de fechar
  try {
    await api("/configuration");
    closeKeyOverlay();
    renderTab(state.tab);
  } catch (err) {
    if (err.code === "AUTH") $keyError.classList.remove("hidden");
    else closeKeyOverlay(); // outro erro de rede: mantém a chave salva
  }
});
$keyInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("btnSaveKey").click();
});

// ===== Início =====
if (!getKey()) {
  $main.innerHTML = `
    <div class="state">
      <div class="big">🎬</div>
      <h3>Bem-vindo ao CineCatálogo</h3>
      <p>Catálogo de filmes, séries e animes com dados do TMDB.<br>Configure sua chave de API gratuita para começar.</p>
      <button data-open-key>🔑 Configurar chave de API</button>
      <p style="margin-top:14px">💡 Dica: a aba <strong>▶ Assistir Grátis</strong> funciona sem chave —<br>filmes clássicos do Internet Archive tocando dentro do site.</p>
    </div>`;
  openKeyOverlay();
} else {
  renderTab("filmes");
}