import './avatars.css';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { apiBase, categories, request, uploadAvatar } from '../../api';
import heroImg from '/assets/avatar.webp';

export function AvatarsPage({ notify }: { notify: (m: string, b?: boolean) => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [fileName, setFileName] = useState('');

  async function load() {
    try {
      setItems(await request('/avatars'));
    } catch (e) {
      notify((e as Error).message, true);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const image = (url: string) =>
    /^https?:/iu.test(url) ? url : `${apiBase()}${url.startsWith('/') ? '' : '/'}${url}`;

  // Aperçu local du fichier choisi dans la modale (libéré proprement)
  const previewUrl = useMemo(
    () => (selected?.file ? URL.createObjectURL(selected.file) : null),
    [selected?.file],
  );
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const f = new FormData(form);
    try {
      const file = f.get('image') as File;
      const price = Number(f.get('price'));
      if (!Number.isSafeInteger(price) || price < 0 || price > 1000000)
        throw new Error('Le prix doit être un entier entre 0 et 1 000 000.');
      const imageUrl = await uploadAvatar(file);
      await request('/avatars', {
        method: 'POST',
        body: JSON.stringify({ name: f.get('name'), category: f.get('category'), price, imageUrl }),
      });
      form.reset();
      setFileName('');
      notify('Avatar ajouté avec son image.');
      load();
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!selected) return;
    try {
      const price = Number(selected.price);
      if (!Number.isSafeInteger(price) || price < 0 || price > 1000000)
        throw new Error('Prix invalide.');
      const imageUrl = selected.file ? await uploadAvatar(selected.file) : undefined;
      await request(`/avatars/${encodeURIComponent(selected.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: selected.name,
          category: selected.category,
          price,
          ...(imageUrl ? { imageUrl } : {}),
        }),
      });
      setSelected(null);
      notify('Avatar mis à jour.');
      load();
    } catch (e) {
      notify((e as Error).message, true);
    }
  }

  async function remove() {
    if (!selected || !confirm('Retirer cet avatar du catalogue ?')) return;
    try {
      await request(`/avatars/${encodeURIComponent(selected.id)}`, { method: 'DELETE' });
      setSelected(null);
      notify('Avatar retiré du catalogue.');
      load();
    } catch (e) {
      notify((e as Error).message, true);
    }
  }

  const activeCount = items.filter((x) => x.isActive).length;

  return (
    <div className="av-page">
      <div className="av-top">
        <div className="av-admin">ADMIN</div>
      </div>

      <header className="av-hero">
        <div className="av-hero-text">
          <div className="av-eyebrow">ESPACE D’ADMINISTRATION</div>
          <h2>Avatars</h2>
          <p>Gère les visuels proposés aux joueurs.</p>
        </div>
        <div className="av-hero-art" aria-hidden="true">
          <div className="av-bubble">Nouveau look, chef ?</div>
          <img src={heroImg} alt="" />
        </div>
      </header>

      <section className="av-layout">
        <div className="av-catalog">
          <div className="av-section-head">
            <h3>Avatars existants</h3>
            <span className="av-count">
              {activeCount} actif(s) sur {items.length}
            </span>
          </div>

          <div className="av-grid">
            {items.map((a) => (
              <button
                type="button"
                className={`av-tile ${a.isActive ? '' : 'off'}`}
                key={a.id}
                title={a.name}
                onClick={() => setSelected({ ...a, file: null })}
              >
                <span className="av-img-wrap">
                  <img className="av-img" src={image(a.imageUrl)} alt={a.name} />
                </span>
                <span className="av-name">{a.name}</span>
                <span className={`av-price ${a.price > 0 ? '' : 'free'}`}>
                  {a.price > 0 ? `${Number(a.price).toLocaleString('fr-FR')} pts` : 'Gratuit'}
                </span>
              </button>
            ))}
          </div>
        </div>

        <article className="av-create">
          <h3>Ajouter un avatar</h3>
          <form onSubmit={create}>
            <label className="av-field">
              <span>Nom</span>
              <input className="av-input" name="name" maxLength={80} required />
            </label>
            <label className="av-field">
              <span>Catégorie</span>
              <select className="av-input" name="category">
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="av-field">
              <span>Prix en points (0 = gratuit)</span>
              <input
                className="av-input"
                name="price"
                type="number"
                min="0"
                max="1000000"
                step="1"
                defaultValue="0"
                required
              />
            </label>
            <div className="av-field">
              <span>Image (PNG, JPEG ou WebP – 5 Mo max.)</span>
              <label className="av-drop">
                <input
                  name="image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required
                  onChange={(e) => setFileName(e.target.files?.[0]?.name ?? '')}
                />
                <span className="av-drop-title">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
                  </svg>
                  {fileName || 'Choisir un fichier'}
                </span>
                <span className="av-drop-sub">
                  {fileName
                    ? 'Clique pour changer l’image'
                    : 'Glisse l’image ici ou clique pour parcourir.'}
                </span>
              </label>
              <p className="av-note">Les images envoyées sont partagées avec l’application mobile.</p>
            </div>
            <button type="submit" className="av-btn av-btn-primary av-btn-full" disabled={busy}>
              {busy ? 'Envoi…' : 'Ajouter au catalogue'}
            </button>
          </form>
        </article>
      </section>

      {selected && (
        <div
          className="av-backdrop"
          onClick={(e) => e.target === e.currentTarget && setSelected(null)}
        >
          <section className="av-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="av-close"
              onClick={() => setSelected(null)}
              aria-label="Fermer"
            >
              ×
            </button>
            <div className="av-preview">
              <img src={previewUrl ?? image(selected.imageUrl)} alt={selected.name} />
            </div>
            <div className="av-modal-content">
              <h3>{selected.name}</h3>
              <label className="av-field">
                <span>Nom</span>
                <input
                  className="av-input"
                  value={selected.name}
                  maxLength={80}
                  onChange={(e) => setSelected({ ...selected, name: e.target.value })}
                />
              </label>
              <label className="av-field">
                <span>Catégorie</span>
                <select
                  className="av-input"
                  value={selected.category}
                  onChange={(e) => setSelected({ ...selected, category: e.target.value })}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="av-field">
                <span>Prix en points (0 = gratuit)</span>
                <input
                  className="av-input"
                  type="number"
                  min="0"
                  max="1000000"
                  step="1"
                  value={selected.price}
                  onChange={(e) => setSelected({ ...selected, price: e.target.value })}
                />
              </label>
              <div className="av-field">
                <span>Image (PNG, JPEG ou WebP – 5 Mo max.)</span>
                <label className="av-drop">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) =>
                      setSelected({ ...selected, file: e.target.files?.[0] ?? null })
                    }
                  />
                  <span className="av-drop-title">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
                    </svg>
                    {selected.file?.name || 'Remplacer l’image'}
                  </span>
                  <span className="av-drop-sub">
                    {selected.file
                      ? 'Clique pour changer l’image'
                      : 'Optionnel : laisse vide pour garder l’image actuelle.'}
                  </span>
                </label>
                <p className="av-note">Les images envoyées sont partagées avec l’application mobile.</p>
              </div>
              <div className="av-actions">
                <button type="button" className="av-btn av-btn-secondary" onClick={save}>
                  Enregistrer
                </button>
                {selected.isActive && (
                  <button type="button" className="av-btn av-btn-primary" onClick={remove}>
                    Retirer
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}