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
| Poll | `1068`, `1018` | NIP-88. The poll is signed when the page is published. Its id is kept in the document (`ev`) with the words it was made from (`evk`), so editing the words starts a new poll. |
| Reactions, Pet | `7` | Reactions with an `a` tag naming the nsite. A cookie for the pet is a reaction of 🍪. |
| Shop | `30402` | The owner's NIP-99 listings. |
| Events | `31922`, `31923` | The owner's upcoming NIP-52 events. |
| Contact form | `1059` | NIP-17 message to the owner from a key made for that one message, sent to the relays in the owner's kind `10050`. |
| Embedded post | any | A `note`, `nevent`, or `naddr`. |
| Mini app | `35129`, `15129`, `5129` | NIP-5D napplets. |
| Shared themes | `36767` | Ditto's theme definitions. |
| Sticker packs | `30030` | NIP-30 emoji sets. |

### Wall

A wall post is a NIP-22 comment on the owner's kind `0`: `["A", "0:<pubkey>:"]`, `["K", "0"]`, `["P", "<pubkey>"]`, and the same three in lowercase. Ditto's profile Wall uses the same events, so a post made on one appears on the other. Ditto shows only posts from people the owner follows; YourSpace shows everyone's unless the owner chooses otherwise.

### Page comments

A page comment is a NIP-22 comment on the nsite: `["A", "35128:<pubkey>:my-yourspace"]`, `["K", "35128"]`, `["P", "<pubkey>"]`, and the same three in lowercase. Comments on pages other than the home page add `["page", "<slug>"]`, which clients use to sort them.

## Shared themes

A theme shared from YourSpace is a kind `36767` event that Ditto can use as it is, plus one tag Ditto ignores: `["yourspace", "<JSON>"]`, holding `theme`, `bg`, `weather`, `cursor`, and `trail` as they appear in a document.

## Starting from somebody's page

Any published page can be used as a layout unless its document has `"copy": false`. The new document records whose page it started from in `credit`. Clients should leave out the lender's Top 8 picks, poll ids, and Lightning address.

## Mini apps

A napplet runs in a frame with an opaque origin and NIP-5D's content security policy, inside a frame on an iframe.diy subdomain made for that one placement. Pages offer it the `shell`, `theme`, `storage`, `resource`, `relay`, `outbox`, `link`, and `identity` domains. `identity.getPublicKey` always answers with an empty string, and every publish request is refused, because opening a page isn't agreeing to sign anything. The Add panel lists only napplets whose required domains are all on offer.

A site with a mini app on it also carries `/napplet-prelude.js`, the `@napplet/shim` prelude.
