# YourSpace

YourSpace is a homepage builder for people who miss when homepages were weird. Drag a Top 8, a wall, a song, and too many stickers onto a page, then publish the page with your Nostr key.

Live at [yourspace.live](https://yourspace.live).

## What you can do

- Start from 12 layouts or a blank page, and switch between 14 themes without moving anything.
- Drag, resize, rotate, layer, lock, and animate anything, with snapping, undo, and multiple pages.
- Add 43 widgets. The social ones read from and write to Nostr: Top 8, wall, friends list, comments, posts, photos, mood, badges, polls, reactions, a shop, events, and a webring.
- Add mini apps: any napplet (NIP-5D) that can run without a login works on a page.
- Embed Spotify, SoundCloud, maps, TikTok, forms, Nostr posts, and other sites, or write your own HTML, CSS, and JavaScript.
- Draw on the page, cut backgrounds out of pictures, and add filters, shadows, and gradients.
- Turn any page of your site into a pop-up or a tab.
- Change the name, picture, and bio on your Nostr profile from the account menu.
- Stretch pictures, slideshows, and color bands across the whole window.
- Share themes and sticker packs, and start from the layout of any published page whose author allows copying.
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
- `src/space/sandbox.ts` runs code the app didn't write in sealed frames on iframe.diy. `napplets.ts` is the host for mini apps, and `embeds.ts` turns links into frames.
- `src/space/live.ts` has the Nostr behind polls, reactions, shops, events, tips, and the contact form. `community.ts` has shared themes, sticker packs, and layouts.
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
