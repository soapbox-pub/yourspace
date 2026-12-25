import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

import { useCurrentUser } from '@/hooks/useCurrentUser';

import { inkOn } from '../color';
import { useSpace } from '../context';
import { color, num, str, type El, type Props } from '../doc';
import { Inset } from '../Inset';
import { fetchInvoice, useHappenings, useHasInbox, useListings, useReact, useReactions, useVote, useVotes, useWriteTo } from '../live';
import { useOwner } from '../nostr';
import { fill, Loading, Modal, OwnText, Panel, Pic, useSignIn } from '../parts';
import { STICKERS, sticker } from '../stickers';
import type { Field, WidgetDef } from './types';

/** Widgets visitors do something with, and a few more ways to lay things out. */

const TITLE: Field = { k: 'title', label: 'Title', kind: 'text' };
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const pairs = (p: Props, key: string): [string, string][] =>
  Array.isArray(p[key]) ? p[key].flatMap((row): [string, string][] => (Array.isArray(row) ? [[str(row[0]), str(row[1])]] : [])) : [];

/* ---- poll ---- */

export const pollOptions = (p: Props) => pairs(p, 'rows').map(([label]) => label.trim()).filter(Boolean).slice(0, 12);

function Poll({ el }: { el: El }) {
  const { mode } = useSpace();
  const { user } = useCurrentUser();
  const signIn = useSignIn();
  const owner = useOwner();
  const id = str(el.p.ev);
  const live = mode === 'view' && !!id;
  const votes = useVotes(mode === 'thumb' ? '' : id);
  const vote = useVote(id);
  const options = pollOptions(el.p);
  const counts = options.map((_, i) => [...(votes.data?.values() ?? [])].filter((answer) => answer === 'o' + i).length);
  const total = counts.reduce((sum, n) => sum + n, 0);
  const mine = user ? votes.data?.get(user.pubkey) : undefined;
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <p style={{ marginBottom: 8, fontWeight: 700, fontSize: '1.1em' }}>{str(el.p.q)}</p>
      <div className="y-choices">
        {options.map((option, i) => {
          const share = total ? Math.round((counts[i] / total) * 100) : 0;
          return (
            <button key={i} type="button" aria-pressed={mine === 'o' + i} disabled={vote.isPending} onClick={() => live && (user ? vote.mutate('o' + i) : signIn())}>
              <i style={{ width: share + '%' }} aria-hidden="true" /><span>{option}</span><b>{total ? share + '%' : ''}</b>
            </button>
          );
        })}
      </div>
      <p className="y-small" style={{ marginTop: 6 }} role="status">{vote.error ? vote.error.message : total === 1 ? '1 vote' : total + ' votes'}{live && !user ? ' · sign in to vote' : ''}</p>
    </Panel>
  );
}

/* ---- quiz ---- */

function Quiz({ el }: { el: El }) {
  const { mode } = useSpace();
  const owner = useOwner();
  const questions = pairs(el.p, 'rows').filter(([question, answers]) => question && answers.includes(','));
  const [at, setAt] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [question, raw] = questions[at] ?? [];
  // The right answer is written first, then shuffled the same way for everybody.
  const answers = useMemo(() => {
    const list = (raw ?? '').split(',').map((answer) => answer.trim()).filter(Boolean);
    const score = (text: string) => [...(question + text)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);
    return { correct: list[0], shown: [...list].sort((a, b) => score(a) - score(b)) };
  }, [raw, question]);
  const live = mode === 'view';
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {!questions.length && <p className="y-quiet">Add a question to start the quiz.</p>}
      {question && (
        <>
          <p style={{ marginBottom: 8, fontWeight: 700 }}>{at + 1}. {question}</p>
          <div className="y-choices">
            {answers.shown.map((answer) => (
              <button
                key={answer} type="button" aria-pressed={picked === answer} className={picked && answer === answers.correct ? 'y-right' : picked === answer ? 'y-wrong' : undefined}
                onClick={() => { if (!live || picked) return; setPicked(answer); if (answer === answers.correct) setRight(right + 1); }}
              ><span>{answer}</span></button>
            ))}
          </div>
          {picked && <p style={{ marginTop: 8, textAlign: 'right' }}><button type="button" className="y-btn" onClick={() => { setPicked(null); setAt(at + 1); }}>{at + 1 < questions.length ? 'Next question' : 'See your score'}</button></p>}
        </>
      )}
      {questions.length > 0 && !question && (
        <div className="y-quiet" style={{ opacity: 1 }}>
          <p style={{ fontSize: '1.6em', fontWeight: 700 }}>{right} out of {questions.length}</p>
          <p style={{ margin: '6px 0 12px' }}>{str(right === questions.length ? el.p.win : el.p.lose)}</p>
          <button type="button" className="y-btn" onClick={() => { setAt(0); setRight(0); setPicked(null); }}>Play again</button>
        </div>
      )}
    </Panel>
  );
}

/* ---- shop and events ---- */

const SAMPLE_SHOP = [['Friendship bracelet', '$5'], ['Mixtape', '$8'], ['Haunted lamp', '$40'], ['Zine no. 3', '$4']];

function Shop({ el }: { el: El }) {
  const { mode, owner: key } = useSpace();
  const owner = useOwner();
  const listings = useListings(num(el.p.count, 6, 1, 24));
  const sample = mode === 'thumb' || !key;
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {!sample && listings.isPending && <Loading />}
      {!sample && listings.data?.length === 0 && <p className="y-quiet">Nothing for sale right now.{mode === 'edit' && ' Listings you post on Nostr marketplaces like Shopstr show up here.'}</p>}
      <div className="y-shop" style={{ gridTemplateColumns: 'repeat(' + num(el.p.cols, 2, 1, 6) + ', minmax(0, 1fr))' }}>
        {sample
          ? SAMPLE_SHOP.map(([name, cost], i) => { const { Art, color: own } = STICKERS[i + 1]; return <span key={name}><span className="y-shop-pic"><Art color={own} /></span><b>{name}</b><small>{cost}</small></span>; })
          : listings.data?.map((item) => (
            <a key={item.id} href={mode === 'view' ? item.href : undefined} target="_blank" rel="noopener noreferrer">
              <span className="y-shop-pic">{item.image && <img src={item.image} alt="" loading="lazy" draggable={false} />}{item.sold && <em>sold</em>}</span>
              <b>{item.title}</b><small>{item.price}</small>
            </a>
          ))}
      </div>
    </Panel>
  );
}

const DAY = 86400;

function Events({ el }: { el: El }) {
  const { mode, owner: key } = useSpace();
  const owner = useOwner();
  const live = useHappenings(num(el.p.count, 5, 1, 20));
  const own = pairs(el.p, 'rows').filter(([when, what]) => when || what);
  const sample = (mode === 'thumb' || !key) && !own.length;
  const [now] = useState(() => Date.now() / 1000);
  const items = sample
    ? [{ id: 'a', title: 'Garage show', where: 'my garage', start: now + DAY * 2, allDay: false, href: '' }, { id: 'b', title: 'Zine night', where: 'the library', start: now + DAY * 9, allDay: false, href: '' }]
    : live.data ?? [];
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {own.map(([when, what], i) => <div key={i} className="y-event"><b>{when}</b><span><OwnText text={what} /></span></div>)}
      {!own.length && !sample && live.isPending && <Loading />}
      {!own.length && !sample && live.data?.length === 0 && <p className="y-quiet">No events coming up.</p>}
      {!own.length && items.map((item) => {
        const d = new Date(item.start * 1000);
        return (
          <a key={item.id} className="y-event" href={mode === 'view' && item.href ? item.href : undefined} target="_blank" rel="noopener noreferrer">
            <b>{d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</b>
            <span><strong>{item.title}</strong><br /><small>{[item.allDay ? '' : d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }), item.where].filter(Boolean).join(' · ')}</small></span>
          </a>
        );
      })}
    </Panel>
  );
}

/* ---- contact form ---- */

function ContactForm({ el }: { el: El }) {
  const { mode, owner: key } = useSpace();
  const owner = useOwner();
  const write = useWriteTo();
  const inbox = useHasInbox(mode === 'edit' ? key : undefined);
  const [text, setText] = useState('');
  const [from, setFrom] = useState('');
  const live = mode === 'view';
  if (write.isSuccess) return <Panel el={el} title={fill(str(el.p.title), owner)}><p className="y-quiet" style={{ opacity: 1 }}>{str(el.p.thanks) || 'Sent!'}</p></Panel>;
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {inbox.data === false && <p className="y-error" style={{ marginBottom: 8 }}>You can’t get these yet. Turn on private messages in a Nostr app like Ditto first. Visitors don’t see this note.</p>}
      <form className="y-form" onSubmit={(event) => { event.preventDefault(); if (live && text.trim() && from.trim()) write.mutate({ text: text.trim(), from: from.trim(), title: 'Message from your page' }); }}>
        <label>Your message<textarea rows={4} required maxLength={5000} value={text} readOnly={!live} onChange={(event) => setText(event.target.value)} /></label>
        <label>How to reach you<input required maxLength={200} value={from} readOnly={!live} placeholder="Name and email, or npub" onChange={(event) => setFrom(event.target.value)} /></label>
        {write.error && <p className="y-error" role="alert">{write.error.message}</p>}
        <div className="y-form-row"><small className="y-small">Private. Only {owner.name} can read this.</small><button type="submit" className="y-btn" disabled={write.isPending}>{write.isPending ? 'Sending…' : 'Send'}</button></div>
      </form>
    </Panel>
  );
}

/* ---- tip jar ---- */

function TipJar({ el }: { el: El }) {
  const { mode } = useSpace();
  const owner = useOwner();
  const address = str(el.p.address).trim() || owner.lud16 || '';
  const [open, setOpen] = useState<number | null>(null);
  const amounts = str(el.p.amounts, '100, 1000, 5000').split(',').map((text) => Math.round(Number(text))).filter((sats) => sats > 0).slice(0, 6);
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <p style={{ marginBottom: 8 }}><OwnText text={fill(str(el.p.t), owner)} /></p>
      <div className="y-tips">
        {amounts.map((sats) => <button key={sats} type="button" className="y-btn" disabled={mode === 'view' && !address} onClick={() => mode === 'view' && setOpen(sats)}>⚡ {sats.toLocaleString()}</button>)}
      </div>
      {!address && mode !== 'thumb' && <p className="y-small" style={{ marginTop: 6 }}>{mode === 'edit' ? 'Add a Lightning address in the settings to take tips.' : 'Tips aren’t set up yet.'}</p>}
      {open !== null && <Pay address={address} sats={open} onClose={() => setOpen(null)} />}
    </Panel>
  );
}

function Pay({ address, sats, onClose }: { address: string; sats: number; onClose: () => void }) {
  const [state, setState] = useState<{ invoice?: string; qr?: string; error?: string; copied?: boolean }>({});
  useEffect(() => {
    let live = true;
    fetchInvoice(address, sats)
      .then(async (invoice) => ({ invoice, qr: await QRCode.toDataURL(invoice.toUpperCase(), { margin: 1, width: 280 }) }))
      .then((next) => live && setState(next), (error: unknown) => live && setState({ error: error instanceof Error ? error.message : 'That didn’t work.' }));
    return () => { live = false; };
  }, [address, sats]);
  const { invoice } = state;
  return (
    <Modal title={'Tip ' + sats.toLocaleString() + ' sats'} onClose={onClose}>
      <div className="y-pay">
        {state.error && <p className="y-error" role="alert">{state.error}</p>}
        {!invoice && !state.error && <Loading label="Asking for an invoice…" />}
        {state.qr && <img src={state.qr} alt="Lightning invoice" width={260} height={260} />}
        {invoice && <a className="y-btn" href={'lightning:' + invoice}>Open in a Lightning wallet</a>}
        {invoice && <button type="button" className="y-link-btn" onClick={() => void navigator.clipboard.writeText(invoice).then(() => setState({ ...state, copied: true }))}>{state.copied ? 'copied' : 'copy the invoice'}</button>}
      </div>
    </Modal>
  );
}

/* ---- reactions and pet ---- */

function Reactions({ el }: { el: El }) {
  const { mode } = useSpace();
  const { user } = useCurrentUser();
  const signIn = useSignIn();
  const reactions = useReactions();
  const react = useReact();
  const choices = [...str(el.p.set, '💖 🔥 👻 😂').split(/\s+/).filter(Boolean)].slice(0, 10);
  const sample = mode === 'thumb' || !reactions.data;
  return (
    <div className="y-reacts" style={{ fontSize: num(el.p.z, 20, 10, 60) }}>
      {choices.map((emoji, i) => {
        const who = new Set(reactions.data?.filter((event) => event.content === emoji).map((event) => event.pubkey));
        const mine = !!user && who.has(user.pubkey);
        return (
          <button key={emoji + i} type="button" aria-pressed={mine} aria-label={'React with ' + emoji} disabled={mine || react.isPending} onClick={() => mode === 'view' && (user ? react.mutate(emoji) : signIn())}>
            {emoji} <b>{sample ? (mode === 'thumb' ? 12 - i * 3 : 0) : who.size}</b>
          </button>
        );
      })}
    </div>
  );
}

const TREAT = '🍪';

function Pet({ el }: { el: El }) {
  const { mode, theme } = useSpace();
  const { user } = useCurrentUser();
  const signIn = useSignIn();
  const owner = useOwner();
  const reactions = useReactions();
  const react = useReact();
  const [happy, setHappy] = useState(0);
  const [now] = useState(() => Date.now() / 1000);
  const { Art, color: own } = sticker(el.p.id);
  const treats = reactions.data?.filter((event) => event.content === TREAT) ?? [];
  const lately = treats.filter((event) => now - event.created_at < DAY * 3).length;
  const name = str(el.p.name) || 'your pet';
  const line = happy ? name + ' loves you' : !treats.length ? name + ' wants a cookie' : lately > 4 ? name + ' is stuffed and happy' : lately ? name + ' feels pretty good' : name + ' is hungry';
  const pet = () => {
    setHappy((n) => n + 1);
    setTimeout(() => setHappy((n) => Math.max(0, n - 1)), 1600);
  };
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <div className="y-pet">
        <div className={mode === 'thumb' ? 'y-pet-yard' : 'y-pet-yard y-pet-walk'}>
          <button type="button" aria-label={'Pet ' + name} onClick={() => mode === 'view' && pet()} className={happy ? 'y-pet-hop' : undefined}>
            <Art color={color(el.p.c, theme, own)} />
            {happy > 0 && <span aria-hidden="true">💖</span>}
          </button>
        </div>
        <p role="status">{line}</p>
        <button type="button" className="y-btn" disabled={react.isPending} onClick={() => { if (mode !== 'view') return; if (!user) signIn(); else react.mutate(TREAT, { onSuccess: pet }); }}>{TREAT} Give a cookie{treats.length ? ' (' + treats.length + ')' : ''}</button>
      </div>
    </Panel>
  );
}

/* ---- countdown, questions, slideshow, tabs, drawings ---- */

function Countdown({ el }: { el: El }) {
  const { mode } = useSpace();
  const target = new Date(str(el.p.date)).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (mode === 'thumb') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [mode]);
  const left = Math.max(0, Math.floor((target - now) / 1000));
  const parts = mode === 'thumb' && !Number.isFinite(target) ? [12, 8, 30, 5] : [Math.floor(left / DAY), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
  const done = Number.isFinite(target) && !left;
  return (
    <div className="y-countdown">
      <b>{str(el.p.t)}</b>
      {done ? <strong>{str(el.p.done)}</strong> : Number.isFinite(target) || mode === 'thumb' ? (
        <div>{parts.map((value, i) => <span key={i}><i>{String(value).padStart(2, '0')}</i><small>{['days', 'hours', 'min', 'sec'][i]}</small></span>)}</div>
      ) : <small>Pick a date in the settings</small>}
    </div>
  );
}

function Faq({ el }: { el: El }) {
  const owner = useOwner();
  const { mode } = useSpace();
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {pairs(el.p, 'rows').map(([question, answer], i) => (
        <details key={i} className="y-faq" open={mode !== 'view' && i === 0 ? true : undefined}><summary>{question}</summary><p><OwnText text={fill(answer, owner)} /></p></details>
      ))}
    </Panel>
  );
}

function Slideshow({ el }: { el: El }) {
  const { mode } = useSpace();
  const pics = strings(el.p.pics);
  const shown = pics.length ? pics : mode === 'view' ? [] : ['/crew/ghost.svg', '/crew/cat.svg', '/crew/bat.svg'];
  const [at, setAt] = useState(0);
  const seconds = num(el.p.secs, 4, 0, 30);
  const count = shown.length;
  useEffect(() => {
    if (mode !== 'view' || !seconds || count < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setAt((n) => n + 1), seconds * 1000);
    return () => clearInterval(timer);
  }, [mode, seconds, count, at]);
  const index = count ? ((at % count) + count) % count : 0;
  return (
    <div className="y-slides">
      {shown.map((pic, i) => <Pic key={i + pic} src={pic} alt={i === index ? 'Slide ' + (i + 1) + ' of ' + count : ''} className={i === index ? 'y-now' : undefined} style={{ objectFit: el.p.fit === 'contain' ? 'contain' : 'cover' }} />)}
      {count > 1 && <><button type="button" aria-label="Previous picture" onClick={() => setAt(at - 1)}>‹</button><button type="button" aria-label="Next picture" onClick={() => setAt(at + 1)}>›</button></>}
    </div>
  );
}

function Tabs({ el }: { el: El }) {
  const { doc, depth = 0, page: here } = useSpace();
  const pages = strings(el.p.pages).flatMap((slug) => doc.pages.find((page) => page.slug === slug && page.id !== here.id) ?? []);
  const [at, setAt] = useState(0);
  const page = pages[Math.min(at, pages.length - 1)];
  if (depth > 1) return null;
  return (
    <Panel el={el} flush>
      {page ? (
        <>
          <div className="y-tabs" role="tablist">{pages.map((item, i) => <button key={item.id} type="button" role="tab" aria-selected={item === page} onClick={() => setAt(i)}>{item.title}</button>)}</div>
          <div role="tabpanel" aria-label={page.title}><Inset key={page.id} page={page} /></div>
        </>
      ) : <p className="y-quiet">Each tab shows one of your pages. Make a page or two, then pick them in the settings.</p>}
    </Panel>
  );
}

function Drawing({ el }: { el: El }) {
  const { theme } = useSpace();
  const w = num(el.p.vw, 100, 1, 4000);
  const h = num(el.p.vh, 100, 1, 9000);
  const strokes = Array.isArray(el.p.strokes) ? el.p.strokes : [];
  return (
    <svg viewBox={'0 0 ' + w + ' ' + h} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }} role="img" aria-label={str(el.p.alt) || 'Drawing'}>
      {strokes.map((stroke, i) => {
        if (!Array.isArray(stroke)) return null;
        const d = str(stroke[2]);
        if (!/^[MLQ0-9 .,-]*$/.test(d)) return null;
        return <path key={i} d={d} fill="none" stroke={color(stroke[0], theme, theme.c.accent)} strokeWidth={num(stroke[1], 4, 0.5, 120)} strokeLinecap="round" strokeLinejoin="round" />;
      })}
    </svg>
  );
}

function BigReaction({ el }: { el: El }) {
  const { theme } = useSpace();
  return <div style={{ width: '100%', height: '100%', color: inkOn(theme.c.bg) }}><Reactions el={el} /></div>;
}

const COUNT = (max: number): Field => ({ k: 'count', label: 'How many', kind: 'range', min: 1, max, step: 1 });

export const DOING: WidgetDef[] = [
  {
    type: 'poll', label: 'Poll', hint: 'Visitors vote with their account', shelf: 'interact', size: [340, 260], boxed: true, min: [180, 120],
    p: { title: 'Poll', q: 'Best haunted object?', rows: [['Lamp', ''], ['Doll', ''], ['Printer', '']], ev: '' },
    fields: [TITLE, { k: 'q', label: 'Question', kind: 'text' }, { k: 'rows', label: 'Answers', kind: 'lines', note: 'Votes open when you publish. Changing the question or answers after that starts a new poll with no votes.' }],
    render: (el) => <Poll el={el} />,
  },
  {
    type: 'quiz', label: 'Quiz', hint: 'How well do they know you?', shelf: 'interact', size: [360, 300], boxed: true, min: [200, 160],
    p: { title: 'How well do you know {name}?', rows: [['Favorite color?', 'Purple, Beige, Also beige'], ['Biggest fear?', 'Dial-up tones, Moths, Mondays']], win: 'Best friend material.', lose: 'We should hang out more.' },
    fields: [TITLE, { k: 'rows', label: 'Questions', kind: 'pairs', columns: ['Question', 'Right answer, wrong, wrong'], note: 'Write the right answer first. YourSpace mixes up the order.' }, { k: 'win', label: 'Perfect score message', kind: 'text' }, { k: 'lose', label: 'Any other score message', kind: 'text' }],
    render: (el) => <Quiz el={el} />,
  },
  {
    type: 'reactions', label: 'Reactions', hint: 'Emoji buttons with a count', shelf: 'interact', size: [340, 56], min: [80, 36],
    p: { set: '💖 🔥 👻 😂', z: 20 },
    fields: [{ k: 'set', label: 'Emoji, with spaces between', kind: 'text' }, { k: 'z', label: 'Size', kind: 'range', min: 12, max: 48, step: 1 }],
    render: (el) => <BigReaction el={el} />,
  },
  {
    type: 'pet', label: 'Pet', hint: 'Lives on your page and eats cookies', shelf: 'interact', size: [300, 270], boxed: true, min: [160, 180],
    p: { title: '{name}’s pet', id: 'cat', name: 'Biscuit' },
    fields: [TITLE, { k: 'name', label: 'Pet’s name', kind: 'text' }, { k: 'id', label: 'Animal', kind: 'sticker' }, { k: 'c', label: 'Color', kind: 'color' }],
    render: (el) => <Pet el={el} />,
  },
  {
    type: 'form', label: 'Contact form', hint: 'Private messages, no account needed', shelf: 'interact', size: [360, 330], boxed: true, min: [200, 260],
    p: { title: 'Write to {name}', thanks: 'Got it. Thanks for writing!' }, fields: [TITLE, { k: 'thanks', label: 'After it’s sent', kind: 'text' }], render: (el) => <ContactForm el={el} />,
  },
  {
    type: 'tips', label: 'Tip jar', hint: 'Lightning tips to your wallet', shelf: 'interact', size: [320, 150], boxed: true, min: [160, 100],
    p: { title: 'Tip jar', t: 'Like the page? Throw a coin in.', amounts: '100, 1000, 5000', address: '' },
    fields: [TITLE, { k: 't', label: 'Message', kind: 'text' }, { k: 'amounts', label: 'Amounts in sats', kind: 'text' }, { k: 'address', label: 'Lightning address', kind: 'text', placeholder: 'From your profile if left empty' }],
    render: (el) => <TipJar el={el} />,
  },
  {
    type: 'shop', label: 'Shop', hint: 'Things you’ve listed for sale', shelf: 'interact', size: [420, 380], boxed: true, min: [160, 140],
    p: { title: '{name}’s shop', count: 6, cols: 2 }, fields: [TITLE, COUNT(24), { k: 'cols', label: 'Across', kind: 'range', min: 1, max: 6, step: 1 }], render: (el) => <Shop el={el} />,
  },
  {
    type: 'events', label: 'Events', hint: 'Shows, parties, and dates', shelf: 'interact', size: [360, 240], boxed: true, min: [160, 90],
    p: { title: 'Coming up', count: 5, rows: [] },
    fields: [TITLE, { k: 'rows', label: 'Your own list', kind: 'pairs', columns: ['When', 'What'], note: 'Leave this empty to show the events you’ve posted on Nostr.' }, COUNT(20)], render: (el) => <Events el={el} />,
  },
  {
    type: 'countdown', label: 'Countdown', hint: 'To a birthday, a show, the weekend', shelf: 'interact', size: [360, 130], min: [180, 80],
    p: { t: 'until my birthday', date: '', done: 'It’s today!!' },
    fields: [{ k: 't', label: 'Caption', kind: 'text' }, { k: 'date', label: 'Date and time', kind: 'date' }, { k: 'done', label: 'When the time comes', kind: 'text' }],
    render: (el) => <Countdown el={el} />,
  },
  {
    type: 'faq', label: 'Questions and answers', hint: 'Answers unfold when tapped', shelf: 'basics', size: [420, 240], boxed: true, min: [160, 80],
    p: { title: 'FAQ', rows: [['Who are you?', 'Good question.'], ['Why does this page exist?', 'Because I wanted one.']] },
    fields: [TITLE, { k: 'rows', label: 'Questions', kind: 'pairs', columns: ['Question', 'Answer'] }], render: (el) => <Faq el={el} />,
  },
  {
    type: 'slides', label: 'Slideshow', hint: 'Pictures that take turns', shelf: 'media', size: [420, 300], min: [80, 60],
    p: { pics: [], secs: 4, fit: 'cover' },
    fields: [
      { k: 'pics', label: 'Pictures', kind: 'images' }, { k: 'secs', label: 'Seconds each', kind: 'range', min: 0, max: 20, step: 1 },
      { k: 'fit', label: 'Fit', kind: 'select', options: [['cover', 'Fill the box'], ['contain', 'Show all of the picture']] },
      { k: 'bleed', label: 'Stretch across the window', kind: 'toggle' },
    ],
    render: (el) => <Slideshow el={el} />,
  },
  {
    type: 'tabs', label: 'Tabs', hint: 'Several pages in one box', shelf: 'basics', size: [420, 420], boxed: true, min: [180, 160],
    p: { pages: [] }, fields: [{ k: 'pages', label: 'Pages to show', kind: 'pages' }], render: (el) => <Tabs el={el} />,
  },
  {
    type: 'drawing', label: 'Drawing', hint: '', shelf: 'hidden', size: [200, 200], ratio: true, min: [8, 8],
    p: { strokes: [], vw: 200, vh: 200, alt: '' }, fields: [{ k: 'alt', label: 'Describe the drawing', kind: 'text' }, { k: 'link', label: 'Link', kind: 'link' }], render: (el) => <Drawing el={el} />,
  },
];
