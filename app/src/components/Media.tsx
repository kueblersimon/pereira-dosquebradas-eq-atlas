import React, { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { useAtlas } from '../context/AppContext';
import type { MediaItem } from '../types/atlas';

/** The offline page carries its photos inside, everywhere else they are normal files. */
export const mediaUrl = (file: string) =>
  (window as unknown as { __ATLAS_MEDIA__?: Record<string, string> }).__ATLAS_MEDIA__?.[file] ?? `./media/${file}`;

const day = (date: string, en: boolean) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(en ? 'en-GB' : 'es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const Credit: React.FC<{ m: MediaItem }> = ({ m }) => {
  const { lang } = useAtlas();
  return (
    <small className="media-credit">
      <a href={m.page} target="_blank" rel="noreferrer">{m.kind === 'photo' ? (lang === 'en' ? 'Photo' : 'Foto') : 'Video'}: {m.credit}</a>
      {m.licence && <>, {m.licence_url ? <a href={m.licence_url} target="_blank" rel="noreferrer">{m.licence === 'Public domain' && lang === 'es' ? 'dominio público' : m.licence}</a> : m.licence}</>}
    </small>
  );
};

/** One photo or video with what it shows, when, how we know, and whose it is. Videos contact YouTube only after a tap. */
export const MediaCard: React.FC<{ m: MediaItem }> = ({ m }) => {
  const { lang } = useAtlas();
  const [playing, setPlaying] = useState(false);
  const en = lang === 'en';
  return (
    <figure className={`media ${m.kind} ${m.upright ? 'upright' : ''}`}>
      {m.kind === 'photo' ? (
        <img src={mediaUrl(m.file!)} width={m.width} height={m.height} loading="lazy" alt={m.title[lang]} />
      ) : m.kind === 'clip' ? (
        <video src={mediaUrl(m.file!)} poster={m.poster && mediaUrl(m.poster)} controls muted playsInline preload="none" aria-label={m.title[lang]} />
      ) : playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${m.youtube}?autoplay=1&rel=0`}
          title={m.title[lang]}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      ) : (
        <button type="button" className="media-play" onClick={() => setPlaying(true)}>
          <span><Play size={26} /></span>
          {en ? 'Play video' : 'Ver video'}
          <small>{en ? 'Loads from YouTube' : 'Se carga desde YouTube'}</small>
        </button>
      )}
      <figcaption>
        <strong>{m.title[lang]}</strong>
        <p>{m.text[lang]}</p>
        <p className="media-when">{m.date && `${day(m.date, en)}. `}{m.basis[lang]}</p>
        <Credit m={m} />
        {m.kind === 'video' && <a className="news-link" href={m.page} target="_blank" rel="noreferrer"><ExternalLink size={13} /> {en ? 'Open on YouTube' : 'Abrir en YouTube'}</a>}
      </figcaption>
    </figure>
  );
};
