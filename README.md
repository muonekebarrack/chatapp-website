# MuChat — Version 2 (calls + end-to-end encryption + desktop sync) on Version 1

**Owner / creator: Muoneke Azubuike Barrack.** MuChat by Muoneke Azubuike Barrack.

Renamed from ChatApp to **MuChat** in v28 for Google search (same live link, same accounts/sessions/data; `alternateName: ChatApp` is kept in structured data).

**Mubot smarter + internet gate (v36):** Mubot's built-in engine is substantially smarter — conversation context follow-ups (“explain more”, “give example”, “shorter”, “continue”, “quiz me on it”, “answers”), intent/subject detection, a bigger knowledge base across mathematics, English, science, history, geography, computer, business and economics, step-by-step solvers (quadratic/simultaneous equations, simple interest, profit/loss, mean/median/mode, Pythagoras, area, ratio sharing, speed), essay/letter/speech/debate writing, grammar correction, vocabulary, coding help (HTML/CSS/JavaScript/Python + debugging), marketing/captions/hashtags/content plans/customer scripts/pricing, money budgeting, general health information with safety/red-flag advice, relationship advice, Nigerian context (state capitals, WAEC/JAMB, NYSC), more translation phrases, summarize/key-points, quiz + flashcards, study timetables, CV/interview help, and a structured clarifying fallback. **Internet gate (Muoneke's rule): Mubot replies only when data/internet is on** — before any text/picture/voice reply the app checks `navigator.onLine` and pings the MuChat server (`GET /api/ping`); offline, the message is kept queued in Mubot history with a plain “Turn on data/internet for Mubot to reply” notice and is answered in order when the connection returns (retry check every 5 seconds and on reconnect/open). Viewing chats and Mubot history offline is still allowed; chatting with Mubot waits for data. Honest wording everywhere: Mubot needs an internet connection to reply, its brain is built into MuChat and it does not live-browse (no real-time news/weather/prices, cannot guarantee every question). Service worker `muchat-v36-mubot-smarter` with `MUBOT_SMARTER` shell/app.js trust markers; heal reloads `/?v=36`.

**Settings arranged (v35):** Settings is a polished WhatsApp-like page — top bar (back/search/QR/pencil) aligned, About bubble centred above the profile picture with its tail fully visible, 120px centred picture with the green camera badge attached to its bottom-right, centred hint/name (with pencil)/username-phone, full-width rows with consistent 20px padding, 24px icons, aligned title/subtitle and inset dividers, padded section labels, and Theme as an even segmented Light/Dark/System control, in dark and light from critical CSS. Root cause of the scattered layout: the critical `#settingsScreen *{margin:0;padding:0}` reset has ID specificity and beat every single-class `.set-*` rule (wiping padding/margins, the bubble background, and the photo size). Service worker `muchat-v35-settings-arranged`.

**Mubot pictures + voice notes (v34):** like Muse on WhatsApp, people can send Mubot **pictures** (attach 📎 or camera 📷 in the Mubot composer; any size — compressed on the phone, preview with optional caption/question, image bubble in per-account Mubot history) and **voice notes** (mic 🎤, tap to record with timer + live words when supported, Cancel/Send voice, playback bubble with duration and transcript). Picture replies are honest client-side analysis only: dimensions/orientation, main colours, brightness, and writing read only when the phone's `TextDetector` OCR is available — otherwise Mubot says it cannot read all the writing yet and asks for the typed question (assignment guidance included); a caption question is answered by the built-in engine. Voice is transcribed and answered only when the phone's Web Speech recognition is available; otherwise the playable voice note is saved and Mubot honestly asks for the typed question. Plain permission errors for microphone/camera; history stays per-account on the phone (oldest media drops first if storage fills). Service worker `muchat-v34-mubot-media`; manifest/meta/JSON-LD/sitemap mention Mubot pictures/voice for Google/Chrome.

**Mubot AI (v33):** MuChat's own smart AI assistant, like Meta AI in WhatsApp. A labelled **Mubot** button (Muoneke's futuristic robot avatar picture, `public/assets/mubot-avatar.jpg`, circular crop in the button, chat header and message avatars; gradient pill) sits directly **above the green + new-chat button** on the Chats home and opens a full-screen Mubot chat page. Mubot is **not a contact** — opening it adds nobody and creates no chat. Built-in engine in `public/app.js` (no API key, no cost): **assignment mode** (step-by-step maths working incl. linear equations and percentages, science/English/history basics, essay/letter outlines, practice questions, summarize pasted text), captions/messages, business ideas, simple translations (Igbo/Yoruba/Hausa/French/Spanish), date/time, jokes and MuChat help, with quick-prompt chips (first chip: “Help my assignment”), typing indicator, copy button, clear chat, and per-account history saved on the phone only. Honest limit stated in the UI: built-in with **no live internet** (no news/weather/prices) and it cannot guarantee every question — check important answers. Service worker `muchat-v33-mubot`; manifest/meta/JSON-LD/sitemap mention Mubot for Google/Chrome.

**Settings page (v32):** Settings/About are complete full-screen pages styled entirely from the critical CSS block (every `.set-*`/`.about-*` class), above the chat/composer with the conversation hidden underneath and keyboard focus closed on open; the style guard verifies inner row layout, not just the container, and heals a mixed cache instead of showing Settings as text inside a chat.
**Profile layer (v31):** profile/settings/about sheets are direct body-level fixed overlays, one at a time, with a solid opaque backdrop above the app/nav — the outer layer cannot show through or mix into the inner profile card; Back/close/Escape return to the previous screen.

**Contacts privacy (v29):** a fresh account starts with no contacts and nobody is auto-discovered. Select contact, New chat, New group, broadcast, forward and call pickers show only contacts the signed-in user manually added by phone number/username (plus existing chats/group members where relevant), with a “No contacts yet — Add contact” empty state. `/api/users` is an exact phone/username lookup for adding only; empty, partial and display-name searches return nobody. Local caches are account-scoped.

Muoneke Azubuike Barrack is a Nigerian student, Social Media Manager, AI Video Content Creator and app developer, and the creator/owner of MuChat — built to help people chat, call and connect with family and friends in any country.

**Version 2 Part 1 is voice + video calls** (1-on-1 and group, WebRTC):
tap the phone/video icon in a 1-on-1 chat, call from a contact or chat
menu, tap phone/video in a **group chat** to start a group call, or use
the Calls tab (call history with direction/missed/duration, tap to call
back, green new-call button with people picker, and **New group call**
to pick up to 4 people). **Group calls hold 4–5 people in total
including the host** (mesh WebRTC: every pair of joined people makes
its own peer connection, later joiners offer to people already in).
In a group call you see a tile grid (video or avatar tiles, name
labels, ringing/connecting chips, green speaking ring, participant
count), mute / speaker / camera / switch camera, an **Add** button to
invite another person up to the 5-person limit, and Leave — the host's
button is **End for all**. Add also works during a 1-on-1 call: it
upgrades that call into a group call and the other person gets an
invite to accept. Incoming group calls ring full-screen with the
group name/host and participant avatars. Incoming calls ring
full-screen (accept green / decline red, ringtone + vibration), outgoing
shows Calling…, in-call has mute, speaker (best-effort `setSinkId`),
camera on/off and switch camera on video calls, remote video full-screen
with small self preview, call timer and poor-connection note. People in
other countries can call each other — signaling goes through this server
(authenticated polling), voice/video flows directly between the two
phones. Blocked people cannot call each other, busy and 45-second
ringing timeout (missed call) are handled, and offline users cannot call
("Turn on your data to make a call"). **Honest call limits:** both phones
need data and the app open/recently open — if MuChat is fully closed
there is no push notification yet, so the call appears as **Missed** in
history when they open it. Calls use Google public STUN; some
networks/countries also need a **TURN relay** or the call may not
connect — configure `TURN_URL` / `TURN_USERNAME` / `TURN_CREDENTIAL`
environment variables to add one (a TURN server may cost money; none is
purchased here). **Group-call limits:** mesh calls use more data and
battery than 1-on-1 (your phone sends your voice/video to each other
person), so 5 people is the maximum; everyone needs data and the app
open/recently open (no push if fully closed — the call shows as Missed
in history), and some networks may need a TURN relay, same as 1-on-1.
Blocked people cannot be invited by the person who blocked them.

**Version 2 Part 2 is end-to-end encryption for 1-on-1 chats + desktop
sync.** Each device (phone or computer browser) makes its own ECDH
P-256 keypair with WebCrypto; the private key never leaves that device
(IndexedDB non-extractable where the browser supports it; a weaker
localStorage-JWK fallback, labelled in Settings, where it does not),
and only the public key is uploaded (`device_keys`). Sending a 1-on-1
text, photo or voice note encrypts the payload on the sender's device
with a random AES-GCM content key, wrapped for every device of the
other person and every device of the sender — so a linked computer can
read what the phone sent, if it was linked before the message was sent.
The server stores **ciphertext only** (`type: e2e` envelope) and cannot
read it. The chat shows "🔒 Messages are end-to-end encrypted", each
encrypted bubble carries a lock, and tapping the person's name →
**Verify encryption** shows safety numbers (fingerprints of both
device keys) to compare outside MuChat; a new device key for a known
person triggers a key-change warning in the chat. Replies quote the
locally decrypted text, reactions/star work as before, forwarding an
encrypted message decrypts it on your device and sends a fresh copy
(re-encrypted to a 1-on-1 chat), and chat search matches the decrypted
local view. **Honest E2E scope:** groups, channels and status are
**not** end-to-end encrypted yet and are labelled that way in the UI —
never claim a lock there. If the other person has no device key yet
(old version), messages fall back to plain with a clear "Not encrypted
yet" banner until they update. A brand-new phone/browser is a new
device: old encrypted messages that were not wrapped for it show
"cannot decrypt on this device" — there is no key backup yet, by
design (a weak backup would weaken the encryption). Message metadata
(who/when, voice-note duration/waveform, ticks, reactions) is still
visible to the server; the content is not. Old plaintext messages
still display as before.

**Desktop sync:** on a wide screen MuChat becomes two panes — chat
list/tabs on the left, the open conversation on the right, with a
welcome placeholder when no chat is open; Updates, Communities and
Calls remain usable in the left pane. Sign in on a computer browser
with the same account and chats, contacts, status and call history
sync from the server by polling; login stays persistent on desktop
too, Enter sends and Shift+Enter makes a new line. **Linked devices**
(Settings or Menu) lists every signed-in session with device
name, sign-in and last-active times, marks "this device", can remove
one device, or sign out all other devices. Each linked computer also
gets its own encryption device key (above).

Real chat app (not a demo) for people in any country — sign-up screen
says "Chat with people in any country": sign up (**phone number required**
with a country-code selector, default +234 Nigeria, common countries +
custom +code — phone is the main identity, so anyone who has your
number can add you with any name they choose and chat/call you by it,
no username needed; older accounts without a phone see an "Add your
phone number" banner and can still use the app), dark WhatsApp-style Chats screen (search pill, All / Unread /
Favorites / Groups filter chips, pin + favorite chats by press-and-hold,
green + button), Select contact screen (New group / New contact / New
community / New event, "Contacts on MuChat", Message yourself), New
contact form (first/last name — any name you choose — Add phone number
with country-code selector, Add username **(optional)** — name + phone
is enough to save and, if that number is on MuChat, chat/voice-call/
video-call straight away; saved contacts link automatically by phone
first, then username,
including when the person joins later; unlinked contacts get an Invite
share/copy of the MuChat link), 1-on-1 and group chats, image and voice-note messages, sent/delivered/read ticks, online and
typing indicators, WhatsApp-style 24-hour Status (dark Add status screen
with Text/Music/Layout/Voice, Camera + gallery, dark editor with optional
caption, photo/video/voice/music/text/layout statuses; dark Updates screen
with status preview cards, seen/unseen rings, Channels with unread badges;
full-screen status viewer — tap My status card to play your statuses one
after another, tap left/right to go back/forward, hold to pause, views
pill + viewer list for the owner, download/share, delete own status),
and Channels/Broadcasts with followers. Bottom navigation is
Chats / Updates / Communities / Calls; groups live under Communities.
The Chats header three-dots menu is exactly: **New group, New broadcast,
Linked devices, Starred, Read all, Events, Settings**. **Broadcast lists**
are saved/reusable/editable (up to 50 people); one plain-text broadcast
message is delivered individually into each recipient's own 1-on-1 chat
(blocked/missing recipients are skipped and reported in the count).
**Read all** marks every chat read. **Events** lists events, creates one,
and deletes your own. **Settings** is a full screen like WhatsApp's
(MuChat branding): doodle-pattern header, search settings, QR/my code,
pencil edit profile, an **About bubble** above the big profile picture
(current About or “Right now I'm...”, tap to edit), display name below the
picture (tap to edit name/phone/username), then Linked devices, Account
(security notifications, change number with duplicate-number protection,
password and favorite color/food question), Privacy (blocked accounts,
disappearing messages, last seen/online, profile photo, About audience,
read receipts), Theme, Notifications, Starred messages, Install app, Help
and Sign out. Tapping the big picture uses the existing take-photo/gallery/
square-crop/remove flow and returns to Settings. The **About editor** has a
“Share what you're up to...” input with emoji, duration choices
(1 hour / 1 day / 1 week / Always — expiry enforced server-side), audience
Everyone / My contacts / Nobody (enforced server-side; “My contacts” means
a saved linked contact or an existing 1-on-1 chat), generic Suggestions,
and a Preview bar with a green check to save. About shows in the Settings
bubble, contact info and the Select Contact list, subject to expiry and
audience. **Disappearing messages** can be set per chat (chat info or chat
menu: Off / 24 hours / 7 days); new normal, forwarded and broadcast
messages in that chat then expire and are removed server-side when read. reply-to-message quotes, delete-for-everyone on your own
messages, and chat-list search by name or last message. **Message
reactions** (❤️ 👍 😂 😮 😢 🙏 — tap again to remove, tap another to
change, counts under the bubble, text/photo/voice, groups too),
**star messages** (Starred in the three-dots menu and Settings, tap to open
the chat), **forward messages** (text/photo/voice to another chat or
person, marked Forwarded), **archive chats** (Archived row with count at
the top of Chats; a new message unarchives the chat), **mute chats**
(8 hours / 1 week / always; mute icon, grey unread badge, muted chats do
not count on the Chats nav badge), **block/unblock** (from chat
long-press, chat menu or tapping the chat header; blocked people cannot
message you and you cannot message them until unblocked, their status is
hidden, Blocked contacts list under Settings → Privacy), and **Privacy
settings** (last seen/online, profile photo, About: Everyone/My contacts/Nobody;
read receipts on/off — off is reciprocal, no blue ticks sent or seen;
enforced server-side in every profile/message response). **WhatsApp-
standard voice notes:** hold the mic to record with timer and live
waveform bars, slide left to cancel, slide up to lock hands-free, then
pause/resume, delete or send; playback bubble has sender avatar + mic
icon, waveform progress (tap waveform to seek), play/pause, 1×/1.5×/2×
speed, duration, and the mic turns blue once the receiver has listened;
works 1-on-1 and in groups, online-only guard preserved. Communities lists the groups, channels and basic events (title/date/description) you belong to. **Theme setting** (Settings): Light / Dark / System (follow phone), default Dark, applied immediately across Chats, conversation, Updates, Communities, Calls, Select/New contact, Add status and login (status editor/viewer stay dark for media); the choice persists on the device and on the profile. **Online-only operation:** the installed app shell opens without data and a signed-in user sees last-known chats/messages/statuses/contacts read-only with a "No internet connection — Waiting for network…" banner, but sending text/photo/voice, posting status, creating group/channel/contact/event, profile changes and other server actions are blocked with "Turn on your data to …" until data returns (typed drafts stay on the phone, clearly unsent, never queued as sent). When data returns the banner shows "Connecting…", then chats/messages/status auto-refresh and sending works again without re-login. Login/signup also need data. The service worker caches only the shell/icons; API and media are always live network, never cached or faked.

Zero-dependency Node 18+ server, same pattern as the Zubic Suite Delivery
website. No build step.

## Run locally

```bash
node server.js
# open http://localhost:3000
```

Environment variables (optional): `PORT`, `DATA_DIR` (where the JSON database
lives; default `./data`), and for calls `TURN_URL` (comma-separated TURN
URLs), `TURN_USERNAME`, `TURN_CREDENTIAL` — served to signed-in clients
only when set. There are no secrets to configure — user passwords
are hashed with scrypt and never stored in plain text.

## Install on a phone (Chrome)

MuChat is a PWA. **Install works from the deployed https link** (Chrome
requires https for install; localhost also works for testing):

1. Open the MuChat link in **Chrome**
2. Tap the **three dots ⋮** at the top right
3. Tap **Install and create shortcut** (or **Install app**)
4. Tap **Add** / **Install**
5. The MuChat icon appears on the home screen and opens full-screen

No Play Store or Apple Store is needed. The app also has an in-app Install
help screen (⬇ button / menu) with these exact steps.

## Deploy (GitHub + Railway, like Zubic)

1. Create a GitHub repository (e.g. `chatapp-website`) and upload these files.
   `.gitignore` already excludes `data/` and `.env` — never upload the
   database or any secret.
2. On Railway: **New Project → Deploy from GitHub repo**, choose the repo.
3. Build command: `echo "No build needed"` — Start command: `node server.js`
4. Railway gives a public https link. Share that link; people sign up with a
   username and password, then install from Chrome as above.
5. After deployment, replace `YOUR-MUCHAT-DOMAIN` in `public/sitemap.xml`
   with the real domain if you want Google indexing.

`render.yaml` is included if Render is preferred instead.

## Database schema (JSON file, `data/chatapp.json` or `$DATA_DIR`)

Tables exactly as specified, plus only the extra tables/fields needed:

- `profiles` — `id, username, display_name, avatar_url, last_seen_at`
  (plus `about`, the short bio line, `theme` light/dark/system returned only to its owner, privacy fields
  `privacy_last_seen` / `privacy_photo` / `privacy_about`
  (everyone|nobody) and `read_receipts` (bool, reciprocal), and `phone` (required at signup;
  older accounts may have none and are prompted to add it) in normalized
  international form, e.g. +234…; phone is only returned to its owner,
  never in user lists; older records without them still work)
- `conversations` — `id, is_group, title, created_at`
- `conversation_members` — `conversation_id, user_id, role, last_read_at`
  (plus `last_delivered_at` for delivered ticks, and per-user `pinned` /
  `favorite` / `archived` / `muted_until` chat preferences; a new message
  clears `archived` for everyone; a 1-member conversation is the
  "Message yourself" self-chat)
- `messages` — `id, conversation_id, sender_id, type (text|image|voice|e2e),
  content, media_url, created_at` (for `e2e` 1-on-1 messages `content` /
  `media_url` are empty and `e2e` holds the envelope
  `{v, iv, ciphertext, sender_device_id, sender_public_key_jwk, wraps[]}`
  — ciphertext only, the server cannot read it; plus `reply_to_id` for quoted replies,
  `deleted`/`deleted_at` for delete-for-everyone, `forwarded` /
  `forwarded_from_name`, and for voice notes `voice_duration`,
  `voice_peaks` (waveform bars) and `listened_by` (user ids who played
  it — drives the blue listened mic); older records still work)
- `reactions` — `id, message_id, conversation_id, user_id, emoji,
  created_at, updated_at` (one reaction per person per message; same
  emoji again removes it, a different emoji changes it)
- `starred` — `id, user_id, message_id, conversation_id, created_at`
  (per-user starred messages)
- `blocks` — `id, blocker_id, blocked_id, created_at` (1-on-1 messaging,
  forwarding and reacting are refused both ways while a block exists;
  statuses are hidden both ways)
- `statuses` — `id, user_id, media_url, caption, expires_at`
  (plus `created_at`, `media_type` text|image|video|voice, `media_file`,
  `text`, `background`, `text_overlay`, `music_name`; caption is always optional;
  expires exactly 24 hours after posting, then the record and its media
  file are deleted)
- `status_views` — `id, status_id, viewer_id, viewed_at` (one record per
  viewer per status, time updated on re-view; owner self-views are not
  counted; records are deleted with the status after 24 hours or on
  delete; only the owner can read the viewer list)
- `contacts` — `id, owner_id, first_name, last_name, phone, username,
  linked_user_id, created_at, updated_at` (saved per user, owner-only;
  linked to a MuChat account by normalized phone or username at save
  time and re-matched on list, so a contact connects automatically when
  that person joins; duplicates by linked user/phone/username are refused
  with a friendly message)
- `calls` — `id, caller_id, callee_id, type (voice|video),
  status (ringing|accepted|rejected|missed|ended|busy), end_reason,
  started_at, answered_at, ended_at, duration` (call history both sides;
  ringing over 45 seconds becomes missed). WebRTC signaling
  (offer/answer/ICE candidates) is relayed in server memory only and
  never stored.
- `group_calls` — `id, host_id, title, conversation_id, type
  (voice|video), status (active|ended), end_reason, started_at,
  ended_at, duration, participants[]` where each participant is
  `user_id, status (ringing|joined|declined|left|missed|busy),
  invited_at, joined_at, left_at, invited_by` (max 5 people including
  host; ringing over 45 seconds becomes missed; host ends for all,
  anyone else leaves; shown in call history with all participants).
  Per-pair mesh signaling (offer/answer/ICE between each two joined
  people) is relayed in server memory only, room members only, and
  never stored.
- `events` — `id, owner_id, title, description, starts_at, created_at`
  (basic events from Select contact → New event, listed in Communities;
  only the owner can delete)
- `device_keys` — `id, user_id, device_id, label, public_key_jwk
  (EC P-256), created_at, updated_at` (one record per linked
  phone/computer browser, newest 8 kept per account; private keys never
  leave the device and are never stored here)
- Extra: `credentials` (user_id, username, salt, password_hash, plus
  `security_question` + `security_answer_salt` /
  `security_answer_hash` for the favorite color/food question — only
  hashes are stored, never the plain password or answer; older
  `recovery_*` fields may remain on old records but are no longer used
  by the UI; kept separate from profiles), `sessions` (id, hashed token, user_id, device_label, created_at,
  last_used_at, expires_at — drives Linked devices list/revoke),
  `channels`, `channel_followers`, `channel_posts`, `channel_reads`
  (channel_id, user_id, last_read_at — drives channel unread badges).
- Presence (online) and typing indicators are kept in server memory.
- Ticks: ✓ sent, ✓✓ delivered (recipient fetched the chat list or is
  online), blue ✓✓ read (from `last_read_at`; in groups, when all other
  members have read). Read receipts off (either side) means no blue ticks
  for that message, and `last_read_at` is hidden from other members.

## How it works

- Auth: sign up once (account stored server-side) with username + password
  (scrypt-hashed), required phone, optional profile photo, session token valid
  1 year with sliding refresh on use — sign in once and stay signed in
  when leaving/reopening the app or installed PWA; only explicit
  Sign out (or a year of no use) asks for login again. The token +
  profile persist in `localStorage`; network/offline errors never log
  the user out, only a real 401 does.
- **One number = one account, login knows everything:** a phone number
  can be used for only one MuChat account (duplicate signup/profile
  change in any format — 0803…, +234…, 0044…, spaces/dashes — is
  refused with "This phone number is already used for a MuChat
  account. Sign in instead."), and usernames are unique
  case-insensitively. The sign-in field is **Username or phone
  number**: username in any case with optional @ and stray spaces, or
  phone in local/international format (country selector for local
  numbers from other countries). Errors say exactly what is wrong —
  no account with that username/phone, or password incorrect for
  @username — instead of one generic message; attempts are
  rate-limited, the identifier stays filled and is remembered on the
  device, and the password field has a show/hide eye plus Caps Lock /
  stray-space warnings. Forgot password accepts the same identifier
  forms, then shows the account's favorite color/food question.
- **Forgot password / favorite question (no code):** at signup the user
  chooses a security question — **What is your favorite color?** or
  **What is your favorite food?** (favorite animal/city also offered) —
  and an answer; only a scrypt hash of the normalized answer (trim,
  lowercase, collapse spaces) is stored. **Forgot password?** on the
  sign-in screen takes username or phone, shows that account's
  question, then answer + new password signs out other phones and signs
  in fresh, staying signed in as usual. Wrong answers get a plain
  error and attempts are rate-limited. Existing accounts with no
  question are prompted in-app (banner + Settings) to set it
  with their current password; Settings can also change the question/
  answer. The UI says plainly: choose an answer only you know, and do
  not share it. There is no recovery code in the UI anymore and no
  email/SMS OTP.
- **Worldwide use:** phone fields (signup, Settings, New contact)
  have a country-code selector (Nigeria +234 default, Ghana +233, Kenya
  +254, South Africa +27, UK +44, US/Canada +1, India +91 and many more,
  plus "Other country…" custom +code). Numbers are stored and matched in
  full international form, so a contact saved as +44… links to the
  account that signed up with that +44 number; username search works
  regardless of country; the invite link works globally; message/status
  times display in each viewer's own local timezone. No Nigeria-only
  restriction anywhere (a Nigerian local 0803… number is still understood
  as +234 for convenience).
- Live updates use simple polling every ~2 seconds (messages, ticks, typing,
  online). Robust and simple; no WebSocket server needed. The same
  polling is what syncs a signed-in computer with the phone.
- Chat image/voice and profile/channel photos are data URLs with size
  limits (profile ~0.5 MB, chat/channel ~1.4 MB).
- **Status media is different:** photos are compressed/resized in the
  browser (max ~1600px JPEG) and photo/video/voice/music statuses upload
  as raw files streamed to `$DATA_DIR/media/` (default `./data/media/`),
  up to **80 MB per status**, served at `/media/<uuid>.<ext>` with range
  support for video. Normal phone photos/videos post without a
  "file is large" rejection; only a file over 80 MB is refused, with a
  plain message saying the 80 MB maximum. Posting is optimistic: the
  status shows in Updates immediately with "Posting… %", then posted,
  with tap-to-retry if the connection fails.
- Security: authorization checked on every conversation, message, status,
  channel, contact and event action (contacts are owner-only; another
  user's contact id returns 404); user content is escaped in the UI;
  login, password-reset and password-change attempts are rate-limited;
  session tokens, passwords and security answers are stored hashed only. A phone
  number can belong to only one account (signup/profile refuse duplicates).

## Honest limits

- **JSON database on trial hosting may not persist across redeploys.** On a
  free/trial Railway service without a volume, redeploying can wipe accounts
  and chats. Attach a Railway volume and set `DATA_DIR` to it, or move to a
  real database, before relying on it for many users.
- One server instance only (presence/typing are in memory; JSON file writes
  are not safe across multiple instances).
- Chat media lives inside the JSON database as data URLs; status media
  lives as files under `$DATA_DIR/media/`. On trial hosting without a
  volume both can be wiped by a redeploy — attach a Railway volume and
  set `DATA_DIR` to it before relying on statuses/chats for many users.
  Status media filenames are unguessable UUIDs; anyone with the exact
  link can open that one status file (statuses are visible to all
  signed-in MuChat users in Version 1 — there is no contacts-only
  privacy list yet, the "Status (Contacts)" pill is the audience label).
- **Version 2 Part 1 (built):** 1-on-1 **and group (up to 5 people,
  mesh)** voice/video calls via WebRTC + server signaling polling, STUN
  included, optional TURN via env vars (may cost money; without TURN
  some networks/countries may fail to connect; mesh group calls use
  more data/battery). No push notification when the app is fully
  closed — that call shows as Missed in history.
- **Version 2 Part 2 (built):** end-to-end encryption for **1-on-1
  chats only** (ECDH P-256 per device + AES-GCM envelope; safety
  numbers + key-change warning; groups/channels/status remain
  server-readable and are labelled not encrypted; a person with no
  device key yet falls back to plain with a "Not encrypted yet" banner;
  a brand-new device cannot decrypt old messages that were not wrapped
  for it, and there is no encrypted key backup yet) and desktop sync
  (two-pane wide layout, same-account sign-in on a computer, polling
  sync, Linked devices list with remove / sign-out-others). This is a
  per-device static-key design, not the Signal double-ratchet protocol:
  if a device's private key were stolen, past messages wrapped for that
  device could be read. Phone OTP sign-in is still not built.


## Install from Chrome / find on Google

Live link: https://chatapp-website-production.up.railway.app/

MuChat is a PWA: open the live link in Chrome, tap the three dots ⋮, then
**Install app** (or **Add to Home screen**), then **Install/Add**. The green
MuChat icon appears on the home screen. No Play Store or Apple Store needed.
On computer Chrome, use the install icon in the address bar. On iPhone
Safari: Share → Add to Home Screen.

For Google Search, the page carries title/description/canonical/Open Graph
tags, `robots.txt`, `sitemap.xml`, and schema.org WebApplication structured
data naming the author/creator as Muoneke Azubuike Barrack, with his
picture (`/assets/owner-muoneke.jpg`) as the primary OG/Twitter/JSON-LD
and sitemap image for Google; the app icon is favicon/manifest/install
only, and no owner picture/bio section is shown inside the app (v26).
After deployment the owner
submits the sitemap in Google Search Console; whether and when MuChat
appears in Google Search, and how it is displayed, is Google's decision —
indexing can take days or weeks and is not guaranteed.

Manual-login link (v25): opening MuChat with `?login=1` (or `?fresh=1`)
signs out the saved session on that browser and shows **Sign in to your
old MuChat account** for manual username/phone + password entry — no
automatic login. The normal link keeps sign-in-once and opens chats.
Settings/profile also show **Sign out / Use another account**.

Reinstall sign-in (v24): deleting the home-screen app and downloading
again from the Google/Chrome link shows **Sign in to your old MuChat
account** first (old username or phone number + password; Create account
is secondary). Signing in restores profile, contacts, chats, status and
call history from the server, then that phone stays signed in unless
Sign out. Google icon assets: `/favicon.ico`,
`/assets/favicon-48.png`, `/assets/favicon-96.png`,
`/assets/favicon-192.png`, `/assets/icon-512.png` (favicon/manifest/
install only), `/assets/icon-maskable-512.png`, and
`/assets/apple-touch-icon.png`.


Icon (v30): the green two-bubble app icon now reads **MuChat** (the old
ChatApp word was removed from the artwork; same design). All icon sizes
(favicon.ico 16/32/48, favicon 48/96/192, icon 192/512, maskable 512,
apple-touch 180, logo 512) were regenerated and referenced with `?v=30`
cache-bust in the page, manifest, sitemap and service worker
(`muchat-v30-muchat-icon`), so Chrome/Google/home-screen installs pick up
the MuChat icon. Owner picture remains the primary Google image.

Profile, signup, chat, channel and status pictures: any picture from gallery/camera is accepted; the phone resizes and compresses it automatically (profile to at most 512×512 JPEG) instead of refusing large files. Only a picture the phone itself cannot decode (for example some HEIC files on some browsers) asks for a screenshot instead.
