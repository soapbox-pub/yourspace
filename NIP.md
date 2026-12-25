# Nostr conventions used by YourSpace

YourSpace defines no event kinds of its own. This file describes how a page is published, and which existing kinds the widgets use.

## A page is an nsite

Publishing a page signs a NIP-5A named site: kind `35128` with the `d` tag `my-yourspace`. The name keeps YourSpace from replacing a root site (kind `15128`) that somebody already has at their npub. An author has one YourSpace site, which can have many pages.

```json
{
  "kind": 35128,
  "content": "",
  "tags": [
    ["d", "my-yourspace"],
    ["path", "/yourspace.json", "<sha256>"],
    ["path", "/index.html", "<sha256>"],
    ["path", "/pics/index.html", "<sha256>"],
    ["path", "/404.html", "<sha256>"],
    ["path", "/yourspace.js", "<sha256>"],
    ["path", "/assets/<sha256>.webp", "<sha256>"],
    ["x", "<aggregate sha256>", "aggregate"],
    ["server", "https://blossom.ditto.pub"],
    ["title", "MK's space"],
    ["t", "yourspace"],
    ["alt", "MK's space, a homepage made on YourSpace"]
  ]
}
```

- `/yourspace.json` is the document. A client that wants to draw or edit the page needs only this file. Its format is `SpaceDoc` in `src/space/doc.ts`.
- `/yourspace.js` is a viewer that draws the document, so any nsite gateway can serve the page.
- `/assets/` holds the author's pictures and songs, each named by its own hash. The document refers to one as `asset:<sha256>.<ext>`.

Clients must treat the document as untrusted. It contains no HTML, CSS, or script; URLs, colors, and font names in it have to be checked before use. The page's owner is the manifest's `pubkey`, whatever the document's `owner` field says.

To list YourSpace pages, query `{"kinds": [35128], "#d": ["my-yourspace"]}` and keep events with a `/yourspace.json` path.

## Kinds the widgets use

| Widget | Kind | Notes |
|--------|------|-------|
| Profile card, About me | `0` | |
| Top 8, Friends list, Counter | `3` | Friends are the people the owner follows. Top 8 picks are pubkeys in the document. |
| Add friend | `3` | Written only from the newest copy found across relays. An empty result counts only when at least three relays answer. |
| Wall | `1111` | See below. |
| Page comments | `1111` | See below. |
| Latest posts, Photo album | `1`, `20` | |
| Blog entries | `30023` | |
| Mood | `30315` | `general` for mood, `music` for what's playing. |
| Badges | `10008`, `30008`, `8`, `30009` | Shown only when the badge's maker awarded it to the owner. |
| Webring | `35128` | |
| Muted people | `10000` | Public `p` tags on the owner's mute list are left out of the wall and comments. |
| Theme import | `16767` | The owner's Ditto profile theme. |

### Wall

A wall post is a NIP-22 comment on the owner's kind `0`: `["A", "0:<pubkey>:"]`, `["K", "0"]`, `["P", "<pubkey>"]`, and the same three in lowercase. Ditto's profile Wall uses the same events, so a post made on one appears on the other. Ditto shows only posts from people the owner follows; YourSpace shows everyone's unless the owner chooses otherwise.

### Page comments

A page comment is a NIP-22 comment on the nsite: `["A", "35128:<pubkey>:my-yourspace"]`, `["K", "35128"]`, `["P", "<pubkey>"]`, and the same three in lowercase. Comments on pages other than the home page add `["page", "<slug>"]`, which clients use to sort them.
