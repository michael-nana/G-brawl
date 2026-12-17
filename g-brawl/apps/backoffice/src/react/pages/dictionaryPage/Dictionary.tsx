import './dictionary.css';
import { FormEvent, useState } from 'react';
import { request } from '../../api';
import heroImg from '/assets/dict.webp';

export function DictionaryPage({ notify }: { notify: (m: string, b?: boolean) => void }) {
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const form = e.currentTarget;
    const text = String(new FormData(form).get('text') || '');
    try {
      setResult(
        await request('/dictionary/words', { method: 'POST', body: JSON.stringify({ text }) }),
      );
      form.reset();
      notify('Import terminé.');
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div>
          <div className="eyebrow">ESPACE D’ADMINISTRATION</div>
          <h2>Dictionnaire</h2>
          <p className="title-sub">Enrichis le vocabulaire utilisé dans les parties.</p>
        </div>
        <div className="badge">ADMIN</div>
      </header>

      <section className="two-col dict-cols">
        <article className="card dict-import">
          <h3>Importer une liste de mots</h3>
          <p className="muted">
            Sépare les mots par des espaces, des virgules ou des retours à la ligne. Les mots
            valides de 4 à 20 lettres seront ajoutés.
          </p>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="words">Mots à importer</label>
              <textarea
                id="words"
                className="textarea"
                name="text"
                placeholder="GALAXIE, BATEAU, CHOCOLAT…"
                required
              />
            </div>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Import en cours…' : 'Importer les mots'}
            </button>
          </form>
          {result && (
            <div className="notice">
              {result.addedCount} ajouté(s), {result.duplicateCount} doublon(s),{' '}
              {result.rejectedWords?.length || 0} rejet(s).
              {result.rejectedWords?.length > 0 && (
                <p className="small">
                  Rejets :{' '}
                  {result.rejectedWords
                    .slice(0, 15)
                    .map((x: any) => `${x.word} (${x.reason})`)
                    .join(', ')}
                </p>
              )}
            </div>
          )}
        </article>

        <article className="card dict-promo">
          <div className="dict-promo-art" aria-hidden="true">
            <img src={heroImg} alt="" />
          </div>
          <div className="dict-promo-body">
            <h3>Règles d’import</h3>
            <p className="dict-promo-text">
              Les doublons sont ignorés. Les entrées invalides sont rapportées dans le résultat
              afin que tu puisses les corriger.
            </p>
            <span className="dict-tag">JOURNALISÉ</span>
            <p className="dict-promo-note">Chaque import est tracé dans le journal d’audit.</p>
          </div>
        </article>
      </section>
    </>
  );
}