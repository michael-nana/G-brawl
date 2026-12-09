const app = document.querySelector('#app');
const categories = ['HUMANS', 'FANTASY', 'COMBAT', 'ANIMALS'];
const savedSession = () => {
  try { return JSON.parse(localStorage.getItem('gbrawl.backoffice.session') || 'null'); } catch { return null; }
};
let session = savedSession();
let view = 'overview';
let auditPage = 1;
let toastTimer;

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/gu, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const apiBase = () => (localStorage.getItem('gbrawl.backoffice.api') || 'http://localhost:3001').replace(/\/+$/u, '');
const imageHref = (imageUrl = '') => /^https?:\/\//iu.test(imageUrl) ? imageUrl : `${apiBase()}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
const notify = (message, bad = false) => {
  document.querySelector('.toast')?.remove();
  const node = document.createElement('div'); node.className = `toast${bad ? ' bad' : ''}`; node.textContent = message; document.body.append(node);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.remove(), 4200);
};

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = { ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}), ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}), ...options.headers };
  let response;
  try { response = await fetch(`${apiBase()}${path}`, { ...options, headers }); }
  catch { throw new Error(`API inaccessible à ${apiBase()}. Démarre le serveur API et vérifie son adresse.`); }
  const bodyText = await response.text(); let payload = null;
  try { payload = bodyText ? JSON.parse(bodyText) : null; } catch { payload = bodyText; }
  if (!response.ok) {
    if (response.status === 401) { signOut(false); }
    const message = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message || `Erreur ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

function signOut(show = true) {
  session = null; localStorage.removeItem('gbrawl.backoffice.session'); renderLogin();
  if (show) notify('Session terminée.');
}

function renderLogin(error = '') {
  app.innerHTML = `<div class="login-wrap"><section class="login-card">
    <div class="brand">G-BRAWL <span style="color:#f4f3f8">/ ADMIN</span></div>
    <div class="eyebrow" style="margin-top:36px">ESPACE D’ADMINISTRATION</div>
    <h1>Content de te revoir.</h1><p class="muted">Connecte-toi avec un compte administrateur pour gérer le jeu.</p>
    ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
    <form id="login-form">
      <div class="field"><label for="api-url">Adresse de l’API</label><input id="api-url" name="apiUrl" value="${escapeHtml(apiBase())}" required /></div>
      <div class="field"><label for="email">Adresse e-mail</label><input id="email" name="email" type="email" autocomplete="username" required /></div>
      <div class="field"><label for="password">Mot de passe</label><input id="password" name="password" type="password" autocomplete="current-password" required /></div>
      <button class="btn full" type="submit">Se connecter</button>
    </form>
    <p class="hint" style="margin:20px 0 0">L’API doit être lancée séparément avec <code>npm run dev:api</code>.</p>
  </section></div>`;
}

const navItems = [
  ['overview', '⌂', 'Vue générale'], ['powerups', '✦', 'Bonus'], ['avatars', '◉', 'Avatars'], ['dictionary', 'Aa', 'Dictionnaire'], ['audit', '▤', 'Journal d’audit'],
];
function renderShell(content, title, subtitle) {
  const nav = navItems.map(([id, icon, label]) => `<button data-view="${id}" class="${view === id ? 'active' : ''}"><span class="icon">${icon}</span>${label}</button>`).join('');
  app.innerHTML = `<div class="app"><aside class="sidebar"><div class="brand">G-BRAWL <span style="color:#f4f3f8">/ ADMIN</span></div><div class="nav-label">MENU</div><nav class="nav">${nav}</nav><div class="sidebar-bottom"><div class="user-email">${escapeHtml(session.user.email)}</div><button class="btn ghost" data-action="logout">Déconnexion</button></div></aside>
    <main class="main"><div class="mobile-brand">G-BRAWL / ADMIN</div><header class="topbar"><div><div class="eyebrow">ESPACE D’ADMINISTRATION</div><h2>${escapeHtml(title)}</h2><p class="title-sub">${escapeHtml(subtitle)}</p></div><div class="badge">ADMIN</div></header>${content}</main>
    <nav class="mobile-nav">${nav}</nav></div>`;
}

async function loadView() {
  if (!session) return renderLogin();
  try {
    if (view === 'overview') await showOverview();
    else if (view === 'powerups') await showPowerUps();
    else if (view === 'avatars') await showAvatars();
    else if (view === 'dictionary') showDictionary();
    else if (view === 'audit') await showAudit();
  } catch (error) {
    if (!session) return renderLogin('Ta session a expiré. Connecte-toi à nouveau.');
    renderShell(`<div class="error">${escapeHtml(error.message)}</div><button class="btn secondary" data-action="reload">Réessayer</button>`, 'Erreur de chargement', 'Impossible de récupérer les données.');
  }
}

async function showOverview() {
  renderShell('<div class="boot">Chargement des données…</div>', 'Vue générale', 'Un aperçu rapide des outils d’administration.');
  const [powerUps, avatars, audit] = await Promise.all([request('/power-ups/admin/catalog'), request('/avatars'), request('/admin/audit?page=1&limit=5')]);
  const activePowers = powerUps.filter((item) => item.active).length;
  const activeAvatars = avatars.filter((item) => item.isActive).length;
  renderShell(`<section class="grid">
    <article class="card"><div class="stat-caption">BONUS ACTIFS</div><div class="stat">${activePowers}<span class="small"> / ${powerUps.length}</span></div><div class="stat-caption">Disponibles dans le jeu</div></article>
    <article class="card"><div class="stat-caption">AVATARS ACTIFS</div><div class="stat">${activeAvatars}<span class="small"> / ${avatars.length}</span></div><div class="stat-caption">Dans le catalogue joueur</div></article>
    <article class="card"><div class="stat-caption">ACTIONS ADMIN</div><div class="stat">${audit.total}</div><div class="stat-caption">Événements enregistrés</div></article>
  </section><section class="section"><div class="section-head"><h3>Activité récente</h3><button class="btn ghost" data-view="audit">Tout le journal</button></div>${audit.items.length ? auditTable(audit.items, false) : '<div class="card empty">Aucune action administrative enregistrée.</div>'}</section>`, 'Vue générale', 'Un aperçu rapide des outils d’administration.');
}

async function showPowerUps() {
  renderShell('<div class="boot">Chargement du catalogue…</div>', 'Bonus', 'Ajuste les coûts et les modes où chaque bonus est proposé.');
  const items = await request('/power-ups/admin/catalog');
  const rows = items.map((item) => `<article class="card power-card" data-power="${escapeHtml(item.code)}">
    <div><h3>${escapeHtml(item.name)}</h3><div class="power-desc">${escapeHtml(item.description)}</div><div style="margin-top:9px"><span class="badge ${item.active ? '' : 'off'}">${item.active ? 'ACTIF' : 'INACTIF'}</span></div></div>
    <label class="field" style="margin:0"><span class="small">Coût en points</span><input class="inline-input" type="number" min="0" max="10000" step="1" data-cost value="${Number(item.cost)}" /></label>
    <div class="power-controls"><label class="check"><input type="checkbox" data-solo ${item.availableInSolo ? 'checked' : ''}/> Partie solo</label><label class="check"><input type="checkbox" data-multi ${item.availableInMulti ? 'checked' : ''}/> Multijoueur</label></div>
    <div class="actions"><button class="btn secondary" data-action="save-power">Enregistrer</button><button class="btn ${item.active ? 'danger' : ''}" data-action="toggle-power">${item.active ? 'Désactiver' : 'Activer'}</button></div>
  </article>`).join('');
  renderShell(`<section class="list">${rows || '<div class="card empty">Aucun bonus trouvé.</div>'}</section>`, 'Bonus', 'Ajuste les coûts et les modes où chaque bonus est proposé.');
}

async function showAvatars() {
  renderShell('<div class="boot">Chargement des avatars…</div>', 'Avatars', 'Gère les visuels proposés aux joueurs.');
  const avatars = await request('/avatars');
  const cards = avatars.map((avatar) => `<button class="avatar-tile" type="button" data-open-avatar data-avatar="${escapeHtml(avatar.id)}" data-name="${escapeHtml(avatar.name)}" data-category="${escapeHtml(avatar.category)}" data-image-url="${escapeHtml(avatar.imageUrl)}" data-price="${avatar.price}" data-active="${avatar.isActive}"><img class="avatar-img" src="${escapeHtml(imageHref(avatar.imageUrl))}" alt="${escapeHtml(avatar.name)}" loading="lazy" /><span class="avatar-price">${avatar.price > 0 ? `${Number(avatar.price).toLocaleString('fr-FR')} pts` : 'Gratuit'}</span></button>`).join('');  renderShell(`<section class="avatar-layout"><div class="avatar-catalog"><div class="section-head"><h3>Avatars existants</h3><span class="small">${avatars.filter((item) => item.isActive).length} actif(s) sur ${avatars.length}</span></div><div class="avatar-grid">${cards || '<div class="card empty">Aucun avatar.</div>'}</div></div><article class="card avatar-create"><h3>Ajouter un avatar</h3><form id="avatar-form"><div class="field"><label>Nom</label><input name="name" maxlength="80" required /></div><div class="field"><label>Categorie</label><select name="category">${categories.map((category) => `<option>${category}</option>`).join('')}</select></div><div class="field"><label>Prix en points (0 = gratuit)</label><input name="price" type="number" min="0" max="1000000" step="1" value="0" required /></div><div class="field"><label>Image (PNG, JPEG ou WebP - 5 Mo max.)</label><input name="image" type="file" accept="image/png,image/jpeg,image/webp" required /></div><img class="avatar-img" data-create-preview alt="Apercu de image choisie" hidden /><p class="small">Les images envoyees sont partagees avec l'application mobile.</p><button class="btn" type="submit">Ajouter au catalogue</button></form></article></section>`, 'Avatars', 'Gère les visuels proposés aux joueurs.');
}

function showDictionary() {
  renderShell(`<section class="two-col"><article class="card"><h3>Importer une liste de mots</h3><p class="muted">Sépare les mots par des espaces, des virgules ou des retours à la ligne. Les mots valides de 4 à 20 lettres seront ajoutés.</p><form id="words-form"><div class="field"><label>Mots à importer</label><textarea class="textarea" name="text" placeholder="GALAXIE, BATEAU, CHOCOLAT…" required></textarea></div><button class="btn" type="submit">Importer les mots</button></form><div id="import-result"></div></article><article class="card"><h3>Règles d’import</h3><p class="muted">Les doublons sont ignorés. Les entrées invalides sont rapportées dans le résultat afin que tu puisses les corriger.</p><span class="badge">JOURNALISÉ</span><p class="small" style="margin-top:12px">Chaque import est tracé dans le journal d’audit.</p></article></section>`, 'Dictionnaire', 'Enrichis le vocabulaire utilisé dans les parties.');
}

function auditTable(items, includeUser = true) {
  return `<div class="table-wrap"><table class="table"><thead><tr><th>Action</th><th>Élément</th>${includeUser ? '<th>Administrateur</th>' : ''}<th>Date</th></tr></thead><tbody>${items.map((item) => `<tr><td><span class="badge">${escapeHtml(item.action)}</span></td><td>${escapeHtml(item.entity || '—')}${item.entityId ? ` · ${escapeHtml(item.entityId.slice(0, 8))}` : ''}</td>${includeUser ? `<td>${escapeHtml(item.user?.nickname || 'Système')}</td>` : ''}<td>${new Date(item.createdAt).toLocaleString('fr-FR')}</td></tr>`).join('')}</tbody></table></div>`;
}

async function showAudit() {
  renderShell('<div class="boot">Chargement du journal…</div>', 'Journal d’audit', 'Historique des opérations sensibles du back-office.');
  const page = await request(`/admin/audit?page=${auditPage}&limit=25`);
  renderShell(`${page.items.length ? auditTable(page.items) : '<div class="card empty">Aucune action enregistrée pour le moment.</div>'}<div class="pagination"><span>${page.total} action(s) · Page ${page.page} sur ${page.totalPages}</span><div class="actions"><button class="btn secondary" data-action="audit-prev" ${page.page <= 1 ? 'disabled' : ''}>Précédent</button><button class="btn secondary" data-action="audit-next" ${page.page >= page.totalPages ? 'disabled' : ''}>Suivant</button></div></div>`, 'Journal d’audit', 'Historique des opérations sensibles du back-office.');
}

async function uploadAvatarImage(file) {
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choisis une image PNG, JPEG ou WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('L’image ne doit pas dépasser 5 Mo.');
  const body = new FormData(); body.append('image', file);
  const result = await request('/uploads/avatars', { method: 'POST', body });
  return result.imageUrl;
}

app.addEventListener('change', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
  const file = input.files?.[0]; if (!file) return;
  const card = input.closest('[data-avatar]');
  const preview = card?.querySelector('[data-avatar-preview]') ?? document.querySelector('[data-create-preview]');
  if (preview) {
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    const objectUrl = URL.createObjectURL(file); preview.dataset.objectUrl = objectUrl; preview.src = objectUrl; preview.hidden = false;
  }
});

app.addEventListener('submit', async (event) => {
  event.preventDefault(); const form = event.target;
  if (form.id === 'login-form') {
    const data = new FormData(form); localStorage.setItem('gbrawl.backoffice.api', String(data.get('apiUrl')).trim().replace(/\/+$/u, ''));
    const button = form.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = 'Connexion…';
    try {
      const result = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: data.get('email'), password: data.get('password') }) });
      if (result.user.role !== 'ADMIN') throw new Error('Ce compte n’a pas le rôle ADMIN.');
      session = result; localStorage.setItem('gbrawl.backoffice.session', JSON.stringify(session)); view = 'overview'; await loadView();
    } catch (error) { renderLogin(error.message); }
  } else if (form.id === 'avatar-form') {
    const data = new FormData(form);
    const price = Number(data.get('price'));
    if (!Number.isSafeInteger(price) || price < 0 || price > 1000000) { notify('Le prix doit etre un entier entre 0 et 1 000 000.', true); return; }
    const button = form.querySelector('button[type="submit"]'); button.disabled = true; button.textContent = 'Envoi de l’image…';
    try {
      const imageUrl = await uploadAvatarImage(data.get('image'));
      button.textContent = 'Création de l’avatar…';
      await request('/avatars', { method: 'POST', body: JSON.stringify({ name: data.get('name'), category: data.get('category'), imageUrl, price }) });
      notify('Avatar ajouté avec son image.'); await showAvatars();
    }
    catch (error) { notify(error.message, true); }
    finally { if (button.isConnected) { button.disabled = false; button.textContent = 'Ajouter au catalogue'; } }
  } else if (form.id === 'words-form') {
    const data = new FormData(form); const button = form.querySelector('button'); button.disabled = true; button.textContent = 'Import en cours…';
    try {
      const result = await request('/dictionary/words', { method: 'POST', body: JSON.stringify({ text: data.get('text') }) });
      const rejected = result.rejectedWords?.length ? `<p class="small">Rejets : ${result.rejectedWords.slice(0, 15).map((item) => `${escapeHtml(item.word)} (${escapeHtml(item.reason)})`).join(', ')}</p>` : '';
      document.querySelector('#import-result').innerHTML = `<div class="notice">${result.addedCount} ajouté(s), ${result.duplicateCount} doublon(s), ${result.rejectedWords.length} rejet(s).</div>${rejected}`;
      form.reset(); notify('Import terminé.');
    } catch (error) { notify(error.message, true); }
    finally { button.disabled = false; button.textContent = 'Importer les mots'; }
  }
});

app.addEventListener('click', async (event) => {
  const tile = event.target.closest('[data-open-avatar]');
  if (tile) {
    const categoryOptions = categories.map((category) => `<option value="${category}" ${tile.dataset.category === category ? 'selected' : ''}>${category}</option>`).join('');
    const modal = document.createElement('div');
    modal.className = 'avatar-modal-backdrop'; modal.dataset.avatarModal = '';
    modal.innerHTML = `<section class="card avatar-modal" data-avatar="${escapeHtml(tile.dataset.avatar)}" role="dialog" aria-modal="true" aria-labelledby="avatar-modal-title"><button class="avatar-modal-close" type="button" data-action="close-avatar-modal" aria-label="Fermer">&times;</button><img class="avatar-modal-preview" data-avatar-preview src="${escapeHtml(imageHref(tile.dataset.imageUrl))}" alt="${escapeHtml(tile.dataset.name)}"/><div class="avatar-modal-content"><h3 id="avatar-modal-title">${escapeHtml(tile.dataset.name)}</h3><div class="avatar-fields"><label class="field"><span>Nom</span><input class="inline-input" data-name value="${escapeHtml(tile.dataset.name)}" aria-label="Nom" /></label><label class="field"><span>Categorie</span><select class="inline-input" data-category aria-label="Categorie">${categoryOptions}</select></label><label class="field"><span>Prix en points (0 = gratuit)</span><input class="inline-input" data-price type="number" min="0" max="1000000" step="1" value="${Number(tile.dataset.price)}" required /></label><label class="field avatar-file-field"><span>Image de remplacement</span><input class="inline-input" data-image-file type="file" accept="image/png,image/jpeg,image/webp" aria-label="Image de remplacement" /></label></div><div class="avatar-actions"><button class="btn secondary" data-action="save-avatar">Enregistrer</button>${tile.dataset.active === 'true' ? '<button class="btn danger" data-action="delete-avatar">Retirer</button>' : '<span class="badge off">INACTIF</span>'}</div></div></section>`;
    app.append(modal);
    modal.addEventListener('click', (modalEvent) => { if (modalEvent.target === modal) modal.remove(); });
    modal.querySelector('[data-name]').focus();
    return;
  }  const button = event.target.closest('button'); if (!button) return;
  if (button.dataset.view) { view = button.dataset.view; return loadView(); }
  const action = button.dataset.action; if (!action) return;
  if (action === 'close-avatar-modal') return button.closest('[data-avatar-modal]')?.remove();
  if (action === 'logout') return signOut();
  if (action === 'reload') return loadView();
  if (action === 'audit-prev') { auditPage = Math.max(1, auditPage - 1); return showAudit(); }
  if (action === 'audit-next') { auditPage += 1; return showAudit(); }
  const card = button.closest('[data-power], [data-avatar]');
  try {
    if (action === 'save-power' || action === 'toggle-power') {
      const code = card.dataset.power;
      const update = action === 'toggle-power'
        ? { active: !card.querySelector('.badge').classList.contains('off') ? false : true }
        : { cost: Number(card.querySelector('[data-cost]').value), availableInSolo: card.querySelector('[data-solo]').checked, availableInMulti: card.querySelector('[data-multi]').checked };
      if (action === 'save-power' && (!Number.isInteger(update.cost) || update.cost < 0 || update.cost > 10000)) throw new Error('Le coût doit être un entier entre 0 et 10 000.');
      await request(`/power-ups/admin/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(update) }); notify('Bonus mis à jour.'); await showPowerUps();
    } else if (action === 'save-avatar') {
      const priceInput = card.querySelector('[data-price]');
      const price = Number(priceInput.value);
      if (!priceInput.value.trim() || !Number.isSafeInteger(price) || price < 0 || price > 1000000) throw new Error('Le prix doit etre un entier entre 0 et 1 000 000.');
      const file = card.querySelector('[data-image-file]').files?.[0];
      const imageUrl = file ? await uploadAvatarImage(file) : undefined;
      await request(`/avatars/${encodeURIComponent(card.dataset.avatar)}`, { method: 'PATCH', body: JSON.stringify({ name: card.querySelector('[data-name]').value.trim(), category: card.querySelector('[data-category]').value, price, ...(imageUrl ? { imageUrl } : {}) }) }); notify('Avatar mis à jour.'); await showAvatars();
    } else if (action === 'delete-avatar') {
      if (!confirm('Retirer cet avatar du catalogue ?')) return;
      await request(`/avatars/${encodeURIComponent(card.dataset.avatar)}`, { method: 'DELETE' }); notify('Avatar retiré du catalogue.'); await showAvatars();
    }
  } catch (error) { notify(error.message, true); }
});

if (session?.accessToken && session?.user?.role === 'ADMIN') loadView();
else { session = null; localStorage.removeItem('gbrawl.backoffice.session'); renderLogin(); }




