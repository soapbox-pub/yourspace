import { useState } from 'react';
import type { NostrEvent } from '@nostrify/nostrify';
import { nip19 } from 'nostr-tools';

import { useCurrentUser } from '@/hooks/useCurrentUser';

import { HOME, useSpace } from '../context';
import { CREW, demoFriends, type Person } from '../demo';
import { num, str, type El } from '../doc';
import {
  useArticles, useBadges, useComments, useDelete, useFriends, useFriendship, useMood, useMyFriends, useNeighbors,
  useNotes, useOwner, usePeople, usePhotos, usePost, useSetMood, useWall, type Badge, type Photo,
} from '../nostr';
import { Avatar, fill, Loading, Modal, NoteText, Panel, PersonLink, Pic, profileHref, useSignIn, when } from '../parts';
import type { Field, WidgetDef } from './types';

/** Widgets that are alive: people, posts, and places to leave a mark. All of it is read from and written to Nostr. */

const TITLE: Field = { k: 'title', label: 'Title', kind: 'text' };
const isKey = (value: string) => /^[0-9a-f]{64}$/.test(value);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

/* ---- people ---- */

function PeopleGrid({ people, columns, ranked }: { people: Person[]; columns: number; ranked?: boolean }) {
  return (
    <div className="y-people" style={{ gridTemplateColumns: 'repeat(' + columns + ', minmax(0, 1fr))' }}>
      {people.map((person, i) => (
        <PersonLink key={person.pubkey + i} person={person}>
          <b>{ranked ? i + 1 + '. ' : ''}{person.name}</b>
          <Avatar person={person} />
        </PersonLink>
      ))}
    </div>
  );
}

function TopFriends({ el }: { el: El }) {
  const { owner: key, mode } = useSpace();
  const owner = useOwner();
  const friends = useFriends();
  const count = num(el.p.count, 8, 1, 40);
  const picked = strings(el.p.people).filter((item) => isKey(item));
  // Until somebody is picked, the first people they followed fill in.
  const keys = (picked.length && mode !== 'thumb' ? picked : key && mode !== 'thumb' ? friends.data ?? [] : demoFriends(count).map((person) => person.pubkey)).slice(0, count);
  const people = usePeople(keys);
  const total = friends.data?.length;
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {el.p.tally !== false && total !== undefined && <p style={{ marginBottom: 8 }}><b>{owner.name} has <span className="y-count">{total}</span> {total === 1 ? 'friend' : 'friends'}.</b></p>}
      {keys.length ? <PeopleGrid people={keys.map((item) => people.get(item)!)} columns={num(el.p.cols, 4, 1, 8)} ranked={el.p.ranked === true} /> : <p className="y-quiet">{friends.isPending ? 'Loading friends…' : 'Nobody here yet.'}</p>}
      <SeeAll />
    </Panel>
  );
}

function SeeAll() {
  const { mode } = useSpace();
  const [open, setOpen] = useState(false);
  if (mode !== 'view') return null;
  return (
    <p style={{ marginTop: 8, textAlign: 'right' }}>
      <button type="button" className="y-link-btn" onClick={() => setOpen(true)}>view all friends</button>
      {open && <AllFriends onClose={() => setOpen(false)} />}
    </p>
  );
}

function AllFriends({ onClose }: { onClose: () => void }) {
  const friends = useFriends();
  const owner = useOwner();
  const [shown, setShown] = useState(48);
  const keys = (friends.data ?? []).slice(0, shown);
  const people = usePeople(keys);
  return (
    <Modal title={owner.name + '’s friends'} onClose={onClose} wide>
      <div className="y-people" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))' }}>
        {keys.map((key) => {
          const person = people.get(key)!;
          return <PersonLink key={key} person={person}><b>{person.name}</b><Avatar person={person} /></PersonLink>;
        })}
      </div>
      {(friends.data?.length ?? 0) > shown && <p className="y-quiet"><button type="button" className="y-btn" onClick={() => setShown(shown + 96)}>Show more</button></p>}
    </Modal>
  );
}

function FriendsList({ el }: { el: El }) {
  const owner = useOwner();
  const friends = useFriends();
  const keys = (friends.data ?? []).slice(0, num(el.p.count, 24, 1, 100));
  const people = usePeople(keys);
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {friends.isPending && <Loading />}
      <PeopleGrid people={keys.map((key) => people.get(key)!)} columns={num(el.p.cols, 6, 1, 10)} />
      <SeeAll />
    </Panel>
  );
}

function Profile({ el }: { el: El }) {
  const owner = useOwner();
  const notes = useNotes(1);
  const mood = useMood('general');
  const last = notes.data?.[0]?.created_at;
  const column = el.p.stack === true;
  const headline = fill(str(el.p.headline), owner);
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <div className={column ? 'y-profile y-profile-col' : 'y-profile'}>
        <Avatar person={owner} />
        <div style={{ minWidth: 0 }}>
          <p className="y-profile-name">{owner.name}</p>
          {headline && <p style={{ marginTop: 4 }}>“{headline}”</p>}
          {el.p.online !== false && <p style={{ marginTop: 6 }}><span className="y-online">Online now!</span></p>}
          <dl>
            {pairsOf(el).map(([label, value], i) => <div key={i}>{label && <dt>{label}</dt>}<dd>{value}</dd></div>)}
            {el.p.mood !== false && mood.data && <><dt>Mood</dt><dd>{mood.data.text}</dd></>}
            {last && <><dt>Last login</dt><dd>{when(last).split(' ')[0]}</dd></>}
          </dl>
        </div>
      </div>
    </Panel>
  );
}

const pairsOf = (el: El): [string, string][] =>
  Array.isArray(el.p.rows) ? el.p.rows.flatMap((row): [string, string][] => (Array.isArray(row) ? [[str(row[0]), str(row[1])]] : [])) : [];

function About({ el }: { el: El }) {
  const owner = useOwner();
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        <NoteText text={owner.about || 'This person hasn’t written anything about themselves yet.'} media={false} />
      </p>
    </Panel>
  );
}

/* ---- wall ---- */

function PostForm({ target, prompt }: { target: 'wall' | 'comments'; prompt: string }) {
  const { user } = useCurrentUser();
  const { mode } = useSpace();
  const signIn = useSignIn();
  const post = usePost(target);
  const [text, setText] = useState('');
  if (mode !== 'view') {
    return <div className="y-form"><div className="y-field" style={{ minHeight: 52, opacity: 0.8 }}>{prompt}</div></div>;
  }
  if (!user) return <p style={{ marginBottom: 10, textAlign: 'center' }}><button type="button" className="y-btn" onClick={signIn}>{target === 'wall' ? 'Sign in to write on this wall' : 'Sign in to comment'}</button></p>;
  return (
    <form
      className="y-form"
      onSubmit={(event) => {
        event.preventDefault();
        const content = text.trim();
        if (content && !post.isPending) post.mutate(content, { onSuccess: () => setText('') });
      }}
    >
      <textarea rows={2} value={text} maxLength={5000} placeholder={prompt} aria-label={prompt} onChange={(event) => setText(event.target.value)} />
      <div className="y-form-row">
        <span className={post.error ? 'y-error' : 'y-small'} role="status">{post.error ? post.error.message : ''}</span>
        <button type="submit" className="y-btn" disabled={!text.trim() || post.isPending}>{post.isPending ? 'Posting…' : 'Post'}</button>
      </div>
    </form>
  );
}

function PostList({ posts, target, empty }: { posts: NostrEvent[]; target: 'wall' | 'comments'; empty: string }) {
  const { user } = useCurrentUser();
  const { mode } = useSpace();
  const remove = useDelete(target);
  const people = usePeople(posts.map((post) => post.pubkey));
  if (!posts.length) return <p className="y-quiet">{empty}</p>;
  return (
    <div className="y-posts">
      {posts.map((post) => {
        const person = people.get(post.pubkey)!;
        return (
          <article key={post.id} className="y-post">
            <PersonLink person={person} className="y-post-who"><b>{person.name}</b><Avatar person={person} /></PersonLink>
            <div className="y-post-text">
              <time dateTime={new Date(post.created_at * 1000).toISOString()}>
                {when(post.created_at)}
                {mode === 'view' && user?.pubkey === post.pubkey && <button type="button" className="y-link-btn" onClick={() => remove.mutate(post)} disabled={remove.isPending}>delete</button>}
              </time>
              <NoteText text={post.content.slice(0, 3000)} />
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Wall({ el }: { el: El }) {
  const owner = useOwner();
  const { mode } = useSpace();
  const wall = useWall(el.p.who === 'friends' ? 'friends' : 'everyone');
  const [open, setOpen] = useState(false);
  const limit = num(el.p.count, 10, 1, 50);
  const posts = wall.data ?? [];
  const prompt = 'Write on ' + owner.name + '’s wall';
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <PostForm target="wall" prompt={prompt} />
      {wall.isPending ? <Loading /> : <PostList posts={posts.slice(0, limit)} target="wall" empty="No posts yet. Be the first." />}
      {mode === 'view' && posts.length > limit && <p className="y-quiet"><button type="button" className="y-btn" onClick={() => setOpen(true)}>See all {posts.length} posts</button></p>}
      {open && <Modal title={owner.name + '’s wall'} onClose={() => setOpen(false)}><PostList posts={posts} target="wall" empty="" /></Modal>}
    </Panel>
  );
}

function Comments({ el }: { el: El }) {
  const owner = useOwner();
  const { page } = useSpace();
  const comments = useComments(page.slug);
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <PostForm target="comments" prompt={str(el.p.prompt) || 'Leave a comment'} />
      {comments.isPending ? <Loading /> : <PostList posts={(comments.data ?? []).slice(0, 100)} target="comments" empty="No comments yet." />}
    </Panel>
  );
}

/* ---- posts ---- */

function Blog({ el }: { el: El }) {
  const { mode } = useSpace();
  const owner = useOwner();
  const notes = useNotes(num(el.p.count, 6, 1, 20));
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {notes.isPending && <Loading />}
      {notes.data?.length === 0 && <p className="y-quiet">No posts yet.</p>}
      {notes.data?.map((note) => (
        <article key={note.id} className="y-note">
          <time dateTime={new Date(note.created_at * 1000).toISOString()}>{when(note.created_at)}</time>
          <NoteText text={note.content.slice(0, 1500)} media={el.p.pics !== false} />
          {mode === 'view' && isKey(note.id) && <p className="y-small"><a href={'https://ditto.pub/' + nip19.neventEncode({ id: note.id, author: note.pubkey })} target="_blank" rel="noopener noreferrer">reply on Ditto</a></p>}
        </article>
      ))}
    </Panel>
  );
}

function Articles({ el }: { el: El }) {
  const { mode } = useSpace();
  const owner = useOwner();
  const articles = useArticles(num(el.p.count, 5, 1, 20));
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {articles.isPending && <Loading />}
      {articles.data?.length === 0 && <p className="y-quiet">No blog entries yet.</p>}
      {articles.data?.map((article) => (
        <a key={article.id} className="y-article" href={mode === 'view' ? article.href : undefined} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
          {article.image && <img src={article.image} alt="" loading="lazy" draggable={false} />}
          <span style={{ minWidth: 0 }}><b>{article.title}</b><br /><span className="y-small">{when(article.at).split(' ')[0]}</span><br />{article.summary}</span>
        </a>
      ))}
    </Panel>
  );
}

function Photos({ el }: { el: El }) {
  const owner = useOwner();
  const { mode } = useSpace();
  const own = strings(el.p.pics).map((url): Photo => ({ url, alt: 'Photo' }));
  const posted = usePhotos(num(el.p.count, 9, 1, 30));
  const [open, setOpen] = useState<Photo | null>(null);
  const photos = own.length ? own : posted.data ?? [];
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {!own.length && posted.isPending && <Loading />}
      {!posted.isPending && !photos.length && <p className="y-quiet">No photos yet.</p>}
      <div className="y-photos" style={{ gridTemplateColumns: 'repeat(' + num(el.p.cols, 3, 1, 6) + ', minmax(0, 1fr))' }}>
        {photos.map((photo) => (
          <button key={photo.url} type="button" onClick={() => mode === 'view' && setOpen(photo)} aria-label={'Open ' + photo.alt} tabIndex={mode === 'view' ? 0 : -1}>
            <Pic src={photo.url} alt={photo.alt} />
          </button>
        ))}
      </div>
      {open && <Modal title={open.alt} onClose={() => setOpen(null)} wide><Pic className="y-photo-big" src={open.url} alt={open.alt} /></Modal>}
    </Panel>
  );
}

/* ---- small ---- */

function MoodBox({ el }: { el: El }) {
  const owner = useOwner();
  const { user } = useCurrentUser();
  const { owner: key, mode } = useSpace();
  const kind = el.p.what === 'music' ? 'music' : 'general';
  const mood = useMood(kind);
  const save = useSetMood();
  const [draft, setDraft] = useState<string | null>(null);
  const mine = mode === 'view' && !!user && user.pubkey === key && kind === 'general';
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {draft === null ? (
        <p style={{ overflowWrap: 'anywhere' }}>
          {mood.data?.text ?? (kind === 'music' ? 'Nothing playing right now.' : 'No mood set.')}{' '}
          {mine && <button type="button" className="y-link-btn" onClick={() => setDraft(mood.data?.text ?? '')}>change</button>}
        </p>
      ) : (
        <form className="y-form" onSubmit={(event) => { event.preventDefault(); save.mutate(draft.trim(), { onSuccess: () => setDraft(null) }); }}>
          <input value={draft} maxLength={200} autoFocus aria-label="Mood" onChange={(event) => setDraft(event.target.value)} />
          <div className="y-form-row">
            <button type="button" className="y-link-btn" onClick={() => setDraft(null)}>cancel</button>
            <button type="submit" className="y-btn" disabled={save.isPending}>Save</button>
          </div>
        </form>
      )}
    </Panel>
  );
}

const ICONS = {
  add: 'M12 5v14M5 12h14', check: 'M4 12l6 6L20 6', chat: 'M4 5h16v11H9l-5 4Z', zap: 'M13 2 4 14h7l-1 8 9-12h-7Z', share: 'M12 15V3M7 8l5-5 5 5M5 13v8h14v-8',
};
const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

function FriendButton({ className }: { className?: string }) {
  const { owner: key, mode } = useSpace();
  const { user } = useCurrentUser();
  const signIn = useSignIn();
  const { isFriend, change, ready } = useFriendship(mode === 'view' ? key : undefined);
  const mine = user?.pubkey === key && mode === 'view';
  if (mode !== 'view' || !key) return <span className={className}><Icon name="add" />Add to friends</span>;
  return (
    <>
      <button type="button" className={className} disabled={mine || change.isPending || !ready} onClick={() => (user ? change.mutate() : signIn())}>
        <Icon name={isFriend ? 'check' : 'add'} />
        {mine ? 'This is you' : change.isPending ? 'Saving…' : isFriend ? 'Remove friend' : 'Add to friends'}
      </button>
      {change.error && <span className="y-error" role="alert">{change.error.message}</span>}
    </>
  );
}

function Contact({ el }: { el: El }) {
  const owner = useOwner();
  const { mode, owner: key } = useSpace();
  const [copied, setCopied] = useState(false);
  const npub = key ? nip19.npubEncode(key) : '';
  const live = mode === 'view' && !!key;
  const share = async () => {
    const url = HOME + '/' + npub;
    try {
      if (navigator.share) await navigator.share({ title: owner.name + ' on YourSpace', url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // The visitor closed the share sheet.
    }
  };
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      <div className="y-actions">
        {live ? <FriendButton /> : <button type="button" tabIndex={-1}><Icon name="add" />Add to friends</button>}
        <a href={live ? 'https://ditto.pub/' + npub : undefined} target="_blank" rel="noopener noreferrer"><Icon name="chat" />Send message</a>
        {(owner.lud16 || !live) && <a href={live ? 'lightning:' + owner.lud16 : undefined}><Icon name="zap" />Send a zap</a>}
        <button type="button" onClick={() => live && void share()}><Icon name="share" />{copied ? 'Link copied' : 'Share page'}</button>
      </div>
    </Panel>
  );
}

function AddFriend({ el }: { el: El }) {
  const { theme } = useSpace();
  return <div style={{ display: 'grid', width: '100%', height: '100%', fontSize: num(el.p.z, 16, 8, 40), fontFamily: 'var(--title)', borderRadius: theme.radius }}><FriendButton className="y-btn" /></div>;
}

function Network({ el }: { el: El }) {
  const owner = useOwner();
  const { owner: key, mode } = useSpace();
  const { user } = useCurrentUser();
  const mine = useMyFriends();
  const theirs = useFriends();
  const shared = (mine.data ?? []).filter((item) => theirs.data?.includes(item));
  const people = usePeople(shared.slice(0, 3));
  let line = owner.name + ' is in your extended network';
  if (user && mode === 'view') {
    if (user.pubkey === key) line = 'This is your page';
    else if (key && mine.data?.includes(key)) line = owner.name + ' is your friend';
    else if (shared.length) line = owner.name + ' knows ' + shared.slice(0, 2).map((item) => people.get(item)?.name).join(', ') + (shared.length > 2 ? ', and ' + (shared.length - 2) + ' more of your friends' : '');
  }
  return <Panel el={el}><p style={{ display: 'grid', placeItems: 'center', minHeight: '100%', textAlign: 'center', fontWeight: 700, fontSize: '1.25em' }}>{line}</p></Panel>;
}

function Badges({ el }: { el: El }) {
  const owner = useOwner();
  const { mode } = useSpace();
  const badges = useBadges();
  const [open, setOpen] = useState<Badge | null>(null);
  return (
    <Panel el={el} title={fill(str(el.p.title), owner)}>
      {badges.isPending && <Loading />}
      {!badges.isPending && !badges.data?.length && <p className="y-quiet">No badges yet.</p>}
      <div className="y-badges">
        {badges.data?.map((badge) => (
          <button key={badge.id} type="button" title={badge.name} aria-label={badge.name} onClick={() => mode === 'view' && setOpen(badge)}>
            {badge.image ? <img src={badge.image} alt="" loading="lazy" draggable={false} /> : badge.name}
          </button>
        ))}
      </div>
      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)}>
          {open.image && <img className="y-photo-big" style={{ maxHeight: 260 }} src={open.image} alt="" />}
          <p style={{ marginTop: 10 }}>{open.about}</p>
        </Modal>
      )}
    </Panel>
  );
}

function Webring({ el }: { el: El }) {
  const { mode, owner, standalone } = useSpace();
  const ring = useNeighbors(200);
  const live = mode === 'view';
  // A fixed order, so previous and next mean the same thing on everyone's page.
  const stops = [...new Set((ring.data ?? []).map((event) => event.pubkey))].sort();
  const here = owner ? stops.indexOf(owner) : -1;
  const at = (step: number) => stops[(((here === -1 ? 0 : here) + step) % stops.length + stops.length) % stops.length];
  const jump = (pubkey: string | undefined) => {
    const href = pubkey && profileHref(pubkey, standalone);
    if (href) location.assign(href);
  };
  const others = stops.filter((pubkey) => pubkey !== owner);
  const idle = live && !others.length;
  return (
    <Panel el={el} title={str(el.p.title)}>
      <div className="y-ring">
        <p>{live ? (others.length ? 'This page is one of ' + stops.length + ' in the ring.' : 'The first page in the ring.') : 'Hop to other pages made on YourSpace.'}</p>
        <div className="y-ring-nav">
          <button type="button" className="y-btn" disabled={idle} onClick={() => live && jump(at(-1))}>‹ prev</button>
          <button type="button" className="y-btn" disabled={idle} onClick={() => live && jump(others[Math.floor(Math.random() * others.length)])}>random</button>
          <button type="button" className="y-btn" disabled={idle} onClick={() => live && jump(at(1))}>next ›</button>
        </div>
      </div>
    </Panel>
  );
}

const COUNT = (max: number): Field => ({ k: 'count', label: 'How many', kind: 'range', min: 1, max, step: 1 });
const COLS = (max: number): Field => ({ k: 'cols', label: 'Across', kind: 'range', min: 1, max, step: 1 });

export const SOCIAL: WidgetDef[] = [
  {
    type: 'top8', label: 'Top 8', hint: 'Your best friends, ranked in public', shelf: 'social', size: [540, 400], boxed: true, min: [160, 140],
    p: { title: '{name}’s Top 8', people: [], count: 8, cols: 4, tally: true },
    fields: [
      TITLE, { k: 'people', label: 'Who’s in it', kind: 'people' }, COUNT(40), COLS(8),
      { k: 'ranked', label: 'Show their rank', kind: 'toggle' }, { k: 'tally', label: 'Show friend count', kind: 'toggle' },
    ],
    render: (el) => <TopFriends el={el} />,
  },
  {
    type: 'wall', label: 'Wall', hint: 'Visitors leave you posts', shelf: 'social', size: [540, 520], boxed: true, min: [200, 200],
    p: { title: '{name}’s wall', who: 'everyone', count: 10 },
    fields: [TITLE, { k: 'who', label: 'Show posts from', kind: 'select', options: [['everyone', 'Everyone except people you muted'], ['friends', 'People you follow']] }, COUNT(50)],
    render: (el) => <Wall el={el} />,
  },
  {
    type: 'friends', label: 'Friends list', hint: 'Everyone you follow', shelf: 'social', size: [540, 340], boxed: true, min: [160, 120],
    p: { title: '{name}’s friend space', count: 24, cols: 6 }, fields: [TITLE, COUNT(100), COLS(10)],
    render: (el) => <FriendsList el={el} />,
  },
  {
    type: 'profile', label: 'Profile card', hint: 'Your picture, name, and mood', shelf: 'social', size: [340, 260], boxed: true, min: [160, 120],
    p: { title: '{name}', headline: '', rows: [], online: true, mood: true, stack: false },
    fields: [
      TITLE, { k: 'headline', label: 'Headline', kind: 'text', placeholder: 'Your quote goes here' },
      { k: 'rows', label: 'Details', kind: 'pairs', columns: ['Label', 'Text'] },
      { k: 'online', label: 'Online now!', kind: 'toggle' }, { k: 'mood', label: 'Show mood', kind: 'toggle' }, { k: 'stack', label: 'Picture on top', kind: 'toggle' },
    ],
    render: (el) => <Profile el={el} />,
  },
  {
    type: 'about', label: 'About me', hint: 'The bio from your Nostr profile', shelf: 'social', size: [540, 200], boxed: true, min: [120, 60],
    p: { title: 'About me' }, fields: [TITLE], render: (el) => <About el={el} />,
  },
  {
    type: 'contact', label: 'Contact box', hint: 'Add friend, message, zap, share', shelf: 'social', size: [340, 140], boxed: true, min: [160, 90],
    p: { title: 'Contacting {name}' }, fields: [TITLE], render: (el) => <Contact el={el} />,
  },
  {
    type: 'comments', label: 'Page comments', hint: 'Comments on this one page', shelf: 'social', size: [540, 420], boxed: true, min: [200, 160],
    p: { title: 'Comments', prompt: 'Leave a comment' }, fields: [TITLE, { k: 'prompt', label: 'Prompt', kind: 'text' }], render: (el) => <Comments el={el} />,
  },
  {
    type: 'blog', label: 'Latest posts', hint: 'Your newest Nostr posts', shelf: 'social', size: [540, 380], boxed: true, min: [160, 120],
    p: { title: '{name}’s latest posts', count: 6, pics: true }, fields: [TITLE, COUNT(20), { k: 'pics', label: 'Show pictures', kind: 'toggle' }], render: (el) => <Blog el={el} />,
  },
  {
    type: 'articles', label: 'Blog entries', hint: 'Your long posts', shelf: 'social', size: [540, 240], boxed: true, min: [160, 100],
    p: { title: '{name}’s blog', count: 5 }, fields: [TITLE, COUNT(20)], render: (el) => <Articles el={el} />,
  },
  {
    type: 'photos', label: 'Photo album', hint: 'Pictures you’ve posted', shelf: 'social', size: [420, 420], boxed: true, min: [120, 120],
    p: { title: '{name}’s pics', count: 9, cols: 3 }, fields: [TITLE, { k: 'pics', label: 'Your own pictures', kind: 'images', note: 'Leave this empty to show pictures you’ve posted on Nostr.' }, COUNT(30), COLS(6)], render: (el) => <Photos el={el} />,
  },
  {
    type: 'mood', label: 'Mood', hint: 'Your status, or what’s playing', shelf: 'social', size: [300, 90], boxed: true, min: [120, 50],
    p: { title: 'Current mood', what: 'general' },
    fields: [TITLE, { k: 'what', label: 'Shows', kind: 'select', options: [['general', 'Your mood'], ['music', 'The song you’re playing']] }], render: (el) => <MoodBox el={el} />,
  },
  {
    type: 'badges', label: 'Badges', hint: 'Badges you’ve been awarded', shelf: 'social', size: [340, 180], boxed: true, min: [120, 80],
    p: { title: '{name}’s badges' }, fields: [TITLE], render: (el) => <Badges el={el} />,
  },
  {
    type: 'addfriend', label: 'Add friend button', hint: 'One big button', shelf: 'social', size: [200, 52], min: [120, 38],
    p: { z: 16 }, fields: [{ k: 'z', label: 'Text size', kind: 'range', min: 10, max: 32, step: 1 }], render: (el) => <AddFriend el={el} />,
  },
  {
    type: 'network', label: 'Extended network', hint: 'Tells visitors how they know you', shelf: 'social', size: [540, 80], boxed: true, min: [160, 48],
    p: {}, fields: [], render: (el) => <Network el={el} />,
  },
  {
    type: 'webring', label: 'Webring', hint: 'Previous, random, next page', shelf: 'interact', size: [340, 130], boxed: true, min: [200, 100],
    p: { title: 'YourSpace webring' }, fields: [TITLE], render: (el) => <Webring el={el} />,
  },
];

export const DEMO_KEYS = CREW.map((person) => person.pubkey);
