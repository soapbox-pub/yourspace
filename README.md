# YourSpace

YourSpace is a homepage builder for people who miss when homepages were weird. Drag a Top 8, a wall, a song, and too many stickers onto a page, then publish the page with your Nostr key.

Live at [yourspace.live](https://yourspace.live).

## What you can do

- Start from 12 layouts or a blank page, and switch between 14 themes without moving anything.
- Drag, resize, rotate, layer, lock, and animate anything, with snapping, undo, and multiple pages.
- Add 31 widgets. The social ones read from and write to Nostr: Top 8, wall, friends list, comments, posts, photos, mood, badges, contact box, and a webring.
- Edit on a phone. Tap to pick, drag to move, pinch to resize, hold to pick up.
- Arrange the computer and phone layouts separately, or design one and let YourSpace work out the other.
- Build without an account. You need a key to publish.

People on Nostr who haven't made a page get a plain one at `/npub1…`, `/name@site.com`, or `/site.com`, filled in from their profile.

## How the code is laid out

- `src/space/doc.ts` defines the document: one JSON file per site. Every element has a box on the computer layout (`d`) and one on the phone layout (`m`).
- `src/space/layout.ts` works out one layout from the other, and does snapping and Tidy up.
- `src/space/widgets/` holds the widgets. Each is a definition with its settings and a render function; adding one there puts it in the Add panel and the settings panel.
- `src/space/nostr.ts` has every query and every event a visitor can publish.
- `src/space/templates.ts`, `themes.ts`, `patterns.ts`, and `stickers.tsx` hold the layouts and art.
- `src/space/Space.tsx` draws a page. The app, the editor, and published sites all use it.
- `src/space/editor/` is the editor. `store.ts` has the state and every change; `Stage.tsx` has the mouse and touch handling.
- `src/space/site.ts` publishes and fetches pages.
- `src/viewer.tsx` is the script that ships inside each published page.

`NIP.md` describes the published format and the events used.

## Development

```bash
npm run dev    # builds the viewer, then starts the dev server on port 8080
npm test       # types, lint, heading check, unit tests, production build
npm run build
```

Run `npm run viewer` after changing anything under `src/space` if you're about to publish from a dev server, since published pages carry the last built viewer.

## Repository and hosting

The canonical repository is on Nostr, published with ngit under the Team Soapbox key and mirrored to [GitLab](https://gitlab.com/soapbox-pub/yourspace):

```
nostr://npub10qdp2fc9ta6vraczxrcs8prqnv69fru2k6s2dj48gqjcylulmtjsg9arpj/relay.ngit.dev/yourspace
```

Pushing `main` deploys to yourspace.live: `.ngit/act/workflows/deploy-nsite.yml` publishes the app as an nsite, and npanel serves it.

The first version, built on GrapesJS, is at the `v1-grapesjs` tag.

## Stack

React 19, TailwindCSS 4 for the app's own pages, Vite, [Nostrify](https://nostrify.dev), and TanStack Query. Pages themselves are drawn with plain CSS (`src/space/space.css`).
