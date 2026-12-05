import { db } from './firebase.js';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, Clapperboard, Film, Info, Play, Plus, Search, Star, X } from 'lucide-react';
import { AccountPage, AccountsProvider, signInPath, useAccount } from './accounts.jsx';
import { ProfileAvatar, ProfilePage } from './profile.jsx';
import { TitleComments } from './comments.jsx';
import { MovieRating } from './ratings.jsx';
import { useWatchlist } from './watchlist.js';
import './styles.css';
import './accounts.css';

const posters = 'https://image.tmdb.org/t/p/';
const limit = 500;
const poster = (path, size = 'w500') => typeof path === 'string' && /^\/[\w.-]+$/.test(path) ? posters + size + path : undefined;
const name = item => item?.title || item?.name || 'Untitled';
const year = item => (item?.release_date || item?.first_air_date || '').slice(0, 4);
const score = item => Number(item?.vote_average) > 0 ? Number(item.vote_average).toFixed(1) : '';
const kindOf = item => item.media_type === 'tv' || (!item.media_type && item.name) ? 'tv' : 'movie';
const titlePath = (item, kind = kindOf(item)) => '/title/' + kind + '/' + item.id;
const typed = (items, kind) => items.filter(i => i?.id && !i.adult).map(i => ({ ...i, media_type: i.media_type || kind }));
const collection = (items, kind) => typed(items ?? [], kind);
const homeSections = [
  { key: 'trendingMovies', kind: 'movie', title: 'Trending movies', hint: 'What everyone’s watching', url: '/api/movies/trending', more: '/movies' },
  { key: 'popularMovies', kind: 'movie', title: 'Popular movies', hint: 'Crowd favorites', url: '/api/movies/popular', more: '/movies' },
  { key: 'trendingTv', kind: 'tv', title: 'Trending TV', hint: 'Your next binge', url: '/api/tv/trending', more: '/tv' },
  { key: 'topRated', kind: 'movie', title: 'Top-rated movies', hint: 'Critically acclaimed', url: '/api/movies/toprated', more: '/movies?sort=top' },
];

async function request(path, signal) {
  const response = await fetch(path, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || 'This part of the catalog is unavailable.');
  }
  return response.json();
}

function useData(url) {
  const [state, set] = useState({ url: null, data: null, error: null });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    request(url, abort.signal).then(data => set({ url, data, error: null })).catch(error => {
      if (!abort.signal.aborted) set({ url, data: null, error: error.message });
    });
    return () => abort.abort();
  }, [url, retry]);
  return {
    ...(state.url === url ? state : { data: null, error: null }),
    loading: Boolean(url && state.url !== url),
    refresh: () => { set({ url: null, data: null, error: null }); setRetry(n => n + 1); },
  };
}

function Header({ saved }) {
  const { enabled, user, loading } = useAccount();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const input = useRef(null);
  useEffect(() => { if (location.pathname === '/search') setQuery(new URLSearchParams(location.search).get('q') || ''); }, [location.pathname, location.search]);
  useEffect(() => { if (searchOpen) input.current?.focus(); }, [searchOpen]);
  function submit(event) {
    event.preventDefault();
    if (!query.trim()) return;
    setSearchOpen(false);
    navigate('/search?' + new URLSearchParams({ q: query.trim() }));
  }
  return <header className="header">
    <div className="header-inner">
      <Link className="brand" to="/" aria-label="FilmFolks home"><span className="brand-mark"><Clapperboard size={20} strokeWidth={2.7} /></span><span>Film<span>Folks</span></span></Link>
      <nav aria-label="Main navigation">
        <NavLink to="/" end>Discover</NavLink><NavLink to="/movies">Movies</NavLink><NavLink to="/tv">TV Shows</NavLink>
        <NavLink to="/my-list">My List{saved ? <small>{saved}</small> : null}</NavLink>
      </nav>
      <div className="header-tools">
        <button className="icon-button mobile-search" type="button" aria-label={searchOpen ? 'Close search' : 'Open search'} aria-controls="header-search" aria-expanded={searchOpen} onClick={() => setSearchOpen(v => !v)}>{searchOpen ? <X size={19}/> : <Search size={19}/>}</button>
        <form id="header-search" role="search" className={'search ' + (searchOpen ? 'search-open' : '')} onSubmit={submit}
          onKeyDown={event => { if (event.key === 'Escape' && searchOpen) { setSearchOpen(false); event.currentTarget.closest('.header-tools').querySelector('.mobile-search').focus(); } }}>
          <button type="submit" aria-label="Search"><Search size={17}/></button>
          <input ref={input} value={query} onChange={e => setQuery(e.target.value)} aria-label="Search movies and TV" placeholder="Search movies and TV" maxLength={100}/>
        </form>
        <NavLink className={'header-account' + (user ? ' signed-in' : '')} to={user ? '/profile' : '/account'}
          aria-label={user ? 'Your profile' : loading || !enabled ? 'Account' : 'Sign in'}>
          <ProfileAvatar user={user}/>
          {!user && <span className="header-account-label">{loading || !enabled ? 'Account' : 'Sign in'}</span>}
        </NavLink>
      </div>
    </div>
  </header>;
}

function SaveButton({ item, kind, watch, small = false }) {
  const saved = watch.has(item, kind);
  return <button type="button" onClick={() => watch.toggle(item, kind)} disabled={watch.busy(item, kind)} aria-pressed={saved} aria-label={(saved ? 'Remove ' : 'Save ') + name(item) + (saved ? ' from My List' : ' to My List')} className={small ? 'card-save' : 'pill secondary'}>
    {saved ? <Check size={small ? 16 : 18}/> : <Plus size={small ? 16 : 18}/>}
    {!small && (saved ? 'In My List' : 'My List')}
  </button>;
}

function Card({ item, watch }) {
  const kind = kindOf(item);
  const image = poster(item.poster_path);
  return <article className="card">
    <div className="poster-wrap">
      <Link to={titlePath(item, kind)} tabIndex={-1} aria-hidden="true">
        {image ? <img src={image} loading="lazy" alt="" width="500" height="750" /> : <span className="poster-placeholder"><Film size={30}/></span>}
      </Link>
      {score(item) && <span className="card-rating"><Star size={12} fill="currentColor"/>{score(item)}</span>}
      <SaveButton item={item} kind={kind} watch={watch} small/>
    </div>
    <Link className="card-title" to={titlePath(item, kind)}>{name(item)}</Link>
    <p className="card-meta">{year(item) || 'Unreleased'} <span>·</span> {kind === 'tv' ? 'TV Series' : 'Movie'}</p>
  </article>;
}

function Row({ section, data, watch }) {
  const strip = useRef(null);
  const items = collection(data?.results, section.kind).slice(0, 16);
  if (!items.length) return null;
  function scroll(direction) { strip.current?.scrollBy({ left: direction * (strip.current.clientWidth * .8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  return <section className="row" aria-label={section.title}>
    <div className="section-bar"><div><p className="eyebrow">{section.hint}</p><h2>{section.title}</h2></div>
      <div className="row-controls"><Link to={section.more}>Explore all <ArrowRight size={14}/></Link>
        <button className="icon-button" onClick={() => scroll(-1)} aria-label={'Previous ' + section.title}><ChevronLeft size={19}/></button><button className="icon-button" onClick={() => scroll(1)} aria-label={'Next ' + section.title}><ChevronRight size={19}/></button>
      </div>
    </div>
    <div className="poster-strip" ref={strip}>{items.map(item => <Card key={item.id} item={item} watch={watch}/>)}</div>
  </section>;
}

function Notice({ title, text, action, label = 'Try again' }) {
  return <div className="notice" role="status"><Clapperboard size={28}/><h2>{title}</h2>{text && <p>{text}</p>}{action && <button className="pill secondary" onClick={action}>{label}</button>}</div>;
}
function Skeleton({ n = 6 }) {
  return <div className="grid" aria-label="Loading titles" role="status">{Array.from({ length: n }, (_, i) => <div className="skeleton" key={i}/>)}</div>;
}

function Hero({ items, active, setActive, watch }) {
  const item = items[active] ?? items[0];
  const image = poster(item?.backdrop_path, 'original');
  return <section className="hero" aria-label="Featured title">
    <div className="hero-art" aria-hidden="true">{image && <img src={image} alt="" fetchPriority="high"/>}</div><div className="hero-shade"/>
    <div className="hero-copy">
      <div className="feature-tag"><i/> {item ? 'Featured today' : 'The FilmFolks catalog'}</div>
      <h1>{item ? name(item) : 'Find your next watch.'}</h1>
      {item && <div className="hero-meta">{score(item) && <span className="gold"><Star size={15} fill="currentColor"/> {score(item)} TMDB</span>}<span>{year(item)}</span><span>{kindOf(item) === 'tv' ? 'TV Series' : 'Movie'}</span></div>}
      <p>{item?.overview || 'Step inside a world of movies and TV. Explore what’s trending, discover a hidden gem, or line up something for tonight.'}</p>
      <div className="actions">
        {item ? <><Link className="pill primary" to={titlePath(item)}><Info size={18}/> View details</Link><SaveButton item={item} kind={kindOf(item)} watch={watch}/></> : <Link className="pill primary" to="/movies"><Play size={17} fill="currentColor"/> Browse movies</Link>}
      </div>
    </div>
    {items.length > 1 && <div className="feature-pages" aria-label="Choose a featured title">{items.map((movie, i) => <button key={movie.id} type="button" onClick={() => setActive(i)} aria-label={name(movie)} aria-pressed={active === i} />)}</div>}
  </section>;
}

function Home({ watch }) {
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    Promise.allSettled(homeSections.map(section => request(section.url, ctrl.signal))).then(results => {
      if (!ctrl.signal.aborted) setState(Object.fromEntries(results.map((r, i) => [homeSections[i].key, r.status === 'fulfilled' ? r.value : null])));
    });
    return () => ctrl.abort();
  }, [retry]);
  const features = collection(state?.trendingMovies?.results || state?.popularMovies?.results, 'movie').filter(m => m.backdrop_path && m.overview).slice(0, 5);
  return <><Hero items={features} active={active} setActive={setActive} watch={watch}/><div className="page home-content">
    {!state ? <Skeleton/> : homeSections.every(s => !state[s.key]?.results?.length) ?
      <Notice title="The catalog couldn’t load" text="Movie data is temporarily unavailable. Please try again." action={() => { setState(null); setRetry(n => n + 1); }}/> :
      homeSections.map(section => <Row key={section.key} section={section} data={state[section.key]} watch={watch}/>)}
  </div></>;
}

const languages = [['all', 'All languages'], ['en', 'English'], ['hi', 'Hindi'], ['anime', 'Japanese anime']];
function PageHeading({ eyebrow, title, description }) {
  return <div className="page-heading"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}
function Grid({ items, watch }) {
  return <div className="grid">{items.map(item => <Card key={kindOf(item) + '-' + item.id} item={item} watch={watch}/>)}</div>;
}
function Pager({ page, max, change }) {
  return max > 1 ? <nav className="pager" aria-label="Result pages"><button className="pill secondary" disabled={page <= 1} onClick={() => change(page - 1)}><ChevronLeft size={17}/> Previous</button><span>Page {page} of {max}</span><button className="pill secondary" disabled={page >= max} onClick={() => change(page + 1)}>Next <ChevronRight size={17}/></button></nav> : null;
}
function Catalog({ kind, watch }) {
  const tv = kind === 'tv';
  const [params, set] = useSearchParams();
  const sort = ['popular', 'trending', 'top'].includes(params.get('sort')) ? params.get('sort') : 'popular';
  const page = Math.min(limit, Math.max(1, parseInt(params.get('page'), 10) || 1));
  const language = languages.some(([lang]) => lang === params.get('language')) ? params.get('language') : 'all';
  const genre = /^\d+$/.test(params.get('genre') || '') ? params.get('genre') : '';
  const filterYear = /^\d{4}$/.test(params.get('year') || '') ? params.get('year') : '';
  const hasFilters = language !== 'all' || genre || filterYear;
  const query = new URLSearchParams({ page, language: language === 'anime' ? 'ja' : language });
  if (genre || language === 'anime') query.set('genre', language === 'anime' ? (genre && genre !== '16' ? '16,' + genre : '16') : genre);
  if (filterYear) query.set('year', filterYear);
  const endpoint = '/api/' + (tv ? 'tv' : 'movies') + (sort === 'trending' && !hasFilters ? '/trending' : sort === 'top' && !hasFilters ? '/toprated' : '/popular?' + query);
  const listing = useData(endpoint);
  const genres = useData(tv ? '/api/genres/tv' : '/api/genres');
  const results = collection(listing.data?.results, kind);
  const max = sort === 'popular' || hasFilters ? Math.min(limit, listing.data?.total_pages || 0) : 1;
  function change(key, value) {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    if (['genre','language','year'].includes(key)) next.delete('sort');
    if (key === 'sort' && value !== 'popular') for (const field of ['genre','language','year']) next.delete(field);
    set(next);
  }
  return <div className="page catalog">
    <PageHeading eyebrow="Explore the catalog" title={tv ? 'TV Shows' : 'Movies'} description={tv ? 'A fresh series, a familiar favorite, or your next binge.' : 'From new releases to films worth revisiting.'}/>
    <div className="filters">
      <label>Sort <select value={sort} onChange={e => change('sort', e.target.value)}><option value="popular">Popular</option><option value="trending">Trending</option><option value="top">Top rated</option></select></label>
      <label>Genre <select value={genre} onChange={e => change('genre', e.target.value)}><option value="">All genres</option>{(genres.data?.genres ?? []).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <label>Language <select value={language} onChange={e => change('language', e.target.value === 'all' ? '' : e.target.value)}>{languages.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></label>
      <label>Year <select value={filterYear} onChange={e => change('year', e.target.value)}><option value="">Any year</option>{Array.from({ length: 50 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}</select></label>
      {hasFilters && <button className="clear" onClick={() => set({})}>Clear filters</button>}
    </div>
    {listing.loading ? <Skeleton/> : listing.error ? <Notice title="Couldn’t load titles" text={listing.error} action={listing.refresh}/> : results.length ? <Grid items={results} watch={watch}/> : <Notice title="No matching titles" text="Try a different genre, language, or year."/>}
    <Pager page={page} max={max} change={p => change('page', p)}/>
  </div>;
}
function SearchPage({ watch }) {
  const [params, set] = useSearchParams();
  const q = (params.get('q') || '').trim().slice(0, 100);
  const media = ['movie', 'tv'].includes(params.get('kind')) ? params.get('kind') : '';
  const page = Math.max(1, Math.min(limit, parseInt(params.get('page'), 10) || 1));
  const state = useData(q ? '/api/search?' + new URLSearchParams({ q, page, ...(media && { kind: media }) }) : null);
  const items = typed(state.data?.results ?? [], media || 'movie');
  return <div className="page catalog"><PageHeading eyebrow="Find a title" title={q ? 'Search results' : 'Search FilmFolks'} description={q ? 'Showing matches for “' + q + '”' : 'Enter a movie or TV title in the search bar.'}/>
    {q && <div className="chips" aria-label="Result type">{[['','All'],['movie','Movies'],['tv','TV Shows']].map(([kind, label]) => <button key={label} aria-pressed={kind === media} onClick={() => set({ q, ...(kind && { kind }) })}>{label}</button>)}</div>}
    {state.loading ? <Skeleton/> : state.error ? <Notice title="Search is unavailable" text={state.error} action={state.refresh}/> : items.length ? <Grid items={items} watch={watch}/> : q && <Notice title="No titles found" text="Try a shorter title or a different spelling."/>}
    <Pager page={page} max={Math.min(limit, state.data?.total_pages || 0)} change={p => set({ q, ...(media && { kind: media }), page: p })}/>
  </div>;
}

function Detail({ watch }) {
  const { kind, id } = useParams();
  const [showTrailer, setTrailer] = useState(false);
  const dialog = useRef(null);
  const valid = ['movie', 'tv'].includes(kind) && /^[1-9]\d{0,9}$/.test(id || '');
  const base = valid ? '/api/reviews/' + kind + '/' + id : null;
  const info = useData(base);
  const videos = useData(base && base + '/videos');
  const credits = useData(base && base + '/credits');
  const similar = useData(base && base + '/recommendations');
  const reviews = useData(base && (kind === 'movie' ? '/api/movies/' : '/api/tv/') + id + '/reviews');
  const trailers = (videos.data?.results ?? []).filter(v => v.site === 'YouTube' && /^[\w-]{11}$/.test(v.key) && ['Trailer', 'Teaser'].includes(v.type));
  const clip = trailers.find(v => v.type === 'Trailer' && v.official) || trailers.find(v => v.type === 'Trailer') || trailers[0];
  useEffect(() => { setTrailer(false); }, [base]);
  useEffect(() => {
    if (showTrailer && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [showTrailer]);
  if (!valid || info.error) return <div className="page catalog"><Link className="back" to="/"><ArrowLeft size={17}/> Back to Discover</Link><Notice title="Title unavailable" text={info.error || 'That title does not exist.'} action={valid ? info.refresh : undefined}/></div>;
  if (!info.data) return <div className="page catalog"><Skeleton n={5}/></div>;
  const item = info.data;
  const runtime = item.runtime ? item.runtime + ' min' : item.number_of_seasons ? item.number_of_seasons + (item.number_of_seasons === 1 ? ' season' : ' seasons') : '';
  const artwork = poster(item.backdrop_path, 'original');
  return <>
    <section className="detail-hero">
      <div className="hero-art" aria-hidden="true">{artwork && <img src={artwork} alt="" fetchPriority="high"/>}</div><div className="hero-shade"/>
      <div className="page detail-content"><Link className="back" to={kind === 'tv' ? '/tv' : '/movies'}><ArrowLeft size={17}/> Back to {kind === 'tv' ? 'TV Shows' : 'Movies'}</Link>
        <div className="detail-layout">
          {poster(item.poster_path) && <img className="detail-poster" src={poster(item.poster_path)} alt={name(item) + ' poster'}/>}
          <div className="detail-copy"><p className="eyebrow">{kind === 'tv' ? 'TV Series' : 'Movie'}</p><h1>{name(item)}</h1>{item.tagline && <div className="tagline">{item.tagline}</div>}
            <div className="hero-meta">{score(item) && <span className="gold"><Star size={15} fill="currentColor"/> {score(item)} TMDB</span>}<span>{year(item)}</span>{runtime && <span>{runtime}</span>}</div>
            <div className="genres">{(item.genres ?? []).map(g => <span key={g.id}>{g.name}</span>)}</div>
            <p>{item.overview || 'No synopsis available for this title.'}</p>
            <div className="actions">{clip ? <button className="pill primary" onClick={() => setTrailer(true)}><Play size={17} fill="currentColor"/> Watch trailer</button> : !videos.loading && <span className="muted">No trailer available</span>} <SaveButton item={item} kind={kind} watch={watch}/></div>
          </div>
        </div>
      </div>
    </section>
    <div className="page detail-extras">
      {!!credits.data?.cast?.length && <section><h2>Cast</h2><div className="cast">{credits.data.cast.slice(0, 7).map(person => <article key={person.cast_id || person.credit_id || person.id}>
        {poster(person.profile_path, 'w185') ? <img src={poster(person.profile_path, 'w185')} alt="" loading="lazy"/> : <div className="cast-fallback"><Film size={24}/></div>}
        <strong>{person.name}</strong><span>{person.character}</span></article>)}</div></section>}
      {!!reviews.data?.results?.length && <section><h2>Viewer reviews</h2><div className="reviews">{reviews.data.results.slice(0, 2).map(review => <article key={review.id}><h3>{review.author}</h3><p>{review.content.length > 320 ? review.content.slice(0, 319).trimEnd() + '…' : review.content}</p>{/^https:\/\/www\.themoviedb\.org\//.test(review.url || '') && <a href={review.url} target="_blank" rel="noreferrer">Read on TMDB <ArrowRight size={14}/></a>}</article>)}</div></section>}
      <div className="title-community">
        {kind === 'movie' && <MovieRating key={id} id={id}/>}
        <TitleComments key={kind + '-' + id} kind={kind} id={id}/>
      </div>
      <Row section={{ title: 'You might also like', hint: 'Keep discovering', kind, more: kind === 'tv' ? '/tv' : '/movies' }} data={similar.data} watch={watch}/>
    </div>
    {showTrailer && clip && <dialog ref={dialog} className="trailer-dialog" onClose={() => setTrailer(false)} aria-label={name(item) + ' trailer'}>
      <div className="trailer-bar"><strong>{name(item)} · Trailer</strong><button autoFocus className="icon-button" onClick={() => dialog.current?.close()} aria-label="Close trailer"><X size={21}/></button></div>
      <iframe title={name(item) + ' on YouTube'} src={'https://www.youtube-nocookie.com/embed/' + clip.key + '?autoplay=1&rel=0'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
      <a className="trailer-link" href={'https://www.youtube.com/watch?v=' + clip.key} target="_blank" rel="noreferrer">Open on YouTube <ArrowRight size={16}/></a>
    </dialog>}
  </>;
}

function Watchlist({ watch }) {
  const { enabled } = useAccount();
  return <div className="page catalog">
    <PageHeading eyebrow="Your watchlist" title="My List" description={watch.sync ? 'Private to your account. Your list follows you across devices.' : 'Saved on this device, ready whenever you are.'}/>
    {watch.sync && watch.previousCount > 0 && !watch.loading && !watch.error &&
      <div className="watch-sync"><p>Your earlier preview watchlist is still on this device. Import it to sync it with this account.</p><button className="pill secondary" disabled={watch.importing} onClick={watch.importPrevious}>Import previous watchlist</button></div>}
    {watch.sync && watch.guestCount > 0 && !watch.loading && !watch.error &&
      <div className="watch-sync"><p>Saved titles on this device? Add them to this account if you’d like.</p><button className="pill secondary" disabled={watch.importing} onClick={watch.importGuest}>{watch.importing ? 'Importing…' : 'Import this device’s list'}</button></div>}
    {!watch.sync && enabled && db && !watch.loading &&
      <div className="watch-sync"><p>Sign in to keep a private list that syncs across devices.</p><Link className="pill secondary" to={signInPath()}>Sign in to sync <ArrowRight size={16}/></Link></div>}
    {watch.loading ? <Skeleton n={5}/> : watch.error ? <Notice title="Couldn’t load My List" text={watch.error}/> : watch.items.length ? <Grid items={watch.items} watch={watch}/> :
      <div className="notice"><Bookmark size={28}/><h2>Your list is empty</h2><p>Save movies and shows with the plus button as you browse.</p><Link className="pill primary" to="/movies">Browse movies <ArrowRight size={17}/></Link></div>}
  </div>;
}
function App() {
  const watch = useWatchlist();
  const location = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname, location.search]);
  return <><Header saved={watch.items.length}/>{watch.status?.text && <div className={"page watch-feedback" + (watch.status.error ? " has-error" : "")} role={watch.status.error ? "alert" : "status"}>{watch.status.text}</div>}<main id="content"><Routes>
    <Route path="/" element={<Home watch={watch}/>}/><Route path="/movies" element={<Catalog key="movie" kind="movie" watch={watch}/>}/><Route path="/tv" element={<Catalog key="tv" kind="tv" watch={watch}/>}/>
    <Route path="/account" element={<AccountPage/>}/><Route path="/profile" element={<ProfilePage watch={watch}/>}/><Route path="/search" element={<SearchPage watch={watch}/>}/><Route path="/my-list" element={<Watchlist watch={watch}/>}/><Route path="/title/:kind/:id" element={<Detail watch={watch}/>}/>
    <Route path="*" element={<div className="page catalog"><PageHeading eyebrow="404" title="This page went off script"/><Link className="pill primary" to="/">Back to Discover</Link></div>}/>
  </Routes></main><footer><div className="page"><span>FilmFolks</span><p>This product uses the TMDB API but is not endorsed or certified by <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">TMDB</a>.</p></div></footer></>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AccountsProvider><App/></AccountsProvider></BrowserRouter>);
