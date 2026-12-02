# Melisa

Melisa is a private chat app. Message text and attachment bytes are encrypted in the browser before they leave the device. The server stores ciphertext, key envelopes, and routing metadata; it does not receive message plaintext during normal use. The private chat key is created during registration, stored encrypted with the password, and decrypted only in the browser.

The live site is `https://melisa-phi.vercel.app`. The API is `https://melisa-back.onrender.com`.

> **Current scope:** direct chats are supported. The database and crypto helpers contain group-chat code, but the group UI is disabled (`ChatArea.tsx` renders “GROUPS ARENT SUPPORTED YET”), so groups cannot be created from this client.

## Contents

- [What the app does](#what-the-app-does)
- [Tech stack](#tech-stack)
- [Run it](#run-it)
- [How a request moves](#how-a-request-moves)
- [Project structure](#project-structure)
- [State ownership](#state-ownership)
- [App startup and routing](#app-startup-and-routing)
- [Auth and the key hierarchy](#auth-and-the-key-hierarchy)
- [Data model](#data-model)
- [Conversation list flow](#conversation-list-flow)
- [Opening a chat](#opening-a-chat)
- [Sending a text message](#sending-a-text-message)
- [Sending attachments](#sending-attachments)
- [Envelope formats](#envelope-formats)
- [Receiving messages](#receiving-messages)
- [Rendering messages and attachments](#rendering-messages-and-attachments)
- [Read receipts and unread counts](#read-receipts-and-unread-counts)
- [Reactions](#reactions)
- [Presence, mute, and notifications](#presence-mute-and-notifications)
- [Friends and settings](#friends-and-settings)
- [Realtime channel map](#realtime-channel-map)
- [Debugging guide](#debugging-guide)
- [Conventions](#conventions)
- [Known limitations](#known-limitations)
- [Key files](#key-files)
- [Deployment](#deployment)

## What the app does

- Email/password sign-up and sign-in through Supabase Auth.
- A private chat key that is downloaded and decrypted only after the password is entered.
- Direct conversations with encrypted text messages.
- Encrypted image and file attachments, sent after the text message.
- Realtime message delivery, optimistic sending, and duplicate protection.
- Read receipts, unread counts, message reactions, conversation mute, and presence.
- Friend requests, friend removal, and notifications.
- Settings for profile, password, privacy, appearance, and notification sounds.

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS 4, lucide-react |
| Build | Vite 8 |
| Client state | Zustand |
| Auth/database/realtime/storage | Supabase |
| HTTP API | Axios to a separate Express backend (`melisa-back`) |
| Crypto | `tweetnacl-ts` for `box`/`secretbox`; Argon2id + AES-GCM for the private key |
| Validation | Yup |

## Run it

```bash
npm install
npm run dev
```

The dev server is Vite. Open the URL it prints.

`npm run build` typechecks with `tsc` and builds the production site. `npm run preview` serves that build.

### Environment

Create `.env` in this folder:

```bash
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY=your_publishable_key
VITE_API_PROXY_TARGET=http://localhost:3006
```

`VITE_API_PROXY_TARGET` is only used by `npm run dev`. It is where Vite sends `/api`. Use `http://localhost:3006` when `melisa-back` is running locally, or `https://melisa-back.onrender.com` to hit the deployed API.

Production does not use that variable. The built app always calls `/api`, and `vercel.json` forwards `/api` to Render. The same file adds the SPA fallback to `index.html`.

## How a request moves

There are two backend paths.

```text
Browser
  ├── Supabase JS ──────> Supabase Auth
  │                       Supabase Postgres + RLS
  │                       Supabase Realtime
  │                       Supabase Storage (chat-media, avatars)
  │
  └── Axios /api ───────> Express API ──> Supabase with server privileges
```

**Supabase** handles login, profile rows, conversations, messages, reactions, read receipts, notifications, presence, and storage uploads. Row Level Security decides what a user may read or write.

**Express** handles operations that need server-side coordination: registration, private-key data, settings updates, friend requests, friend removal, and creating direct conversations. The client is `src/api/instance.ts`. It uses base URL `/api` and automatically attaches the current Supabase access token to every request.

- Locally, Vite strips `/api` and proxies to `VITE_API_PROXY_TARGET`.
- On Vercel, `vercel.json` rewrites `/api/*` to Render.

The Express code is not in this repository. The endpoints used by this client are listed in [Friends and settings](#friends-and-settings).

## Project structure

```text
src/
  api/
    instance.ts              Axios client and auth-token interceptor
  atoms/                     Small inputs, icons, logo, brand mark
  components/                Loading, backend banner, shared modals, layout
  db/
    supabase.ts              Supabase browser client
  features/
    auth/
      components/            Login helpers, unlock screen, password modal
      hooks/                 useAuth, useAuthInit
      schemas/               Register and username validation
      services/              Supabase auth, Express registration, private key
      utils/                 AES-GCM helpers
    chat/
      components/            Chat shell, header, info drawer, empty state
      hooks/                 Conversation list, global sync, mute
      messages/
        components/          Message list, composer, message, reactions
        hooks/               Fetch/decrypt, send, read receipts, realtime
        utils/               Text crypto, row mappers, queries, reactions
      attachments/
        components/          File picker, previews, attachment renderer
        hooks/               File selection and download/decrypt actions
        utils/               File crypto, upload, download, envelope
      utils/                 Conversation list query/formatting
    friends/                 Friend list, requests, add-friend modal
    notifications/           Notification list, toast, sounds, realtime sync
    settings/                Settings screens, forms, preferences
    workspace/               App rail and panel sidebars
  pages/
    Login.tsx
    Register.tsx
    Main.tsx                 Authenticated shell
    ChatsPanel.tsx
    FriendsPanel.tsx
    RequestsPanel.tsx
    NotificationsPanel.tsx
  shared/
    hooks/                   Form, avatar URL, presence
    utils/                   Avatars, dates, IDs, appearance, unread
  store/                     Zustand stores
  types.ts                   Shared domain types
  App.tsx                    Router and app-wide effects
  main.tsx                   React entry point
```

Imports use the `@/` alias, which maps to `src/`. The alias is configured in both `vite.config.ts` and `tsconfig.json`.

## State ownership

Each global concept has one owner.

| State | Owner | Notes |
| --- | --- | --- |
| Session, profile, private key | `store/useAuthStore.ts` | `useAuth()` is the read/write facade used by components |
| Conversation list, active conversation, mute flags | `store/useChatStore.ts` | Messages themselves stay local to the open chat |
| Friends list | `store/useFriendStore.ts` | Loaded by `useFriendsList` |
| Pending friend requests | `store/useRequestStore.ts` | Synced globally by `usePendingRequestsSync` |
| Notifications and toast | `store/useNotificationStore.ts` | Synced globally by `useNotificationsSync` |
| Reaction catalog and current conversation reactions | `store/useReactionStore.ts` | Loaded by `useMessageReactions` |
| Online user IDs | `store/usePresenceStore.ts` | Filled by `usePresence` |
| Accent, text size, sound mute | `store/usePreferencesStore.ts` | Persisted locally and synced to `user_preferences` |

The open chat’s messages and members are deliberately **not** global. They live inside `useConversationMessages` and are discarded when the chat changes.

## App startup and routing

`src/main.tsx` applies saved appearance preferences before the first render, then mounts `App`.

```text
main.tsx
  └── App
        useInitAuth()
          initializeAuth()
            getCurrentUser()          Supabase session
            fetchUserProfile()        users row + avatar path
          auth-state listener         profile refresh / logout cleanup
        usePreferencesSync(userId)    hydrate accent, text size, sound mute
        Routes
          /login                     Login
          /register                  Register
          /                          Main (protected shell)
            /chats                   ChatsPanel
            /friends                 FriendsPanel
            /requests                RequestsPanel
            /notifications           NotificationsPanel
            /settings                SettingsPage
```

`Main.tsx` is the authenticated shell:

```text
Main
  ├── useConversations()             load conversation list once
  ├── useGlobalChatSync(userId)      all-message realtime + sounds
  ├── usePresence(userId)            online IDs
  ├── usePendingRequestsSync()       global request updates
  ├── useNotificationsSync()         global notification updates
  ├── AppSidebar                     icon rail
  ├── Outlet                         chats / friends / requests / settings
  └── ChatArea                       the selected conversation
```

If there is a session but no private key in memory, `Main` renders `UnlockWithPassword` instead of the app. This is what happens after a page refresh: the Supabase session survives, but the decrypted private key does not.

## Auth and the key hierarchy

The login password does two jobs: it authenticates with Supabase and it unlocks the private chat key.

```text
password
  └── Argon2id(password, salt) ──> 32-byte password key
        └── AES-GCM decrypt(encrypted_private_key, iv)
              └── privateKey (kept only in Zustand memory)
```

### Register

1. `Register.tsx` validates email, username, nickname, and password.
2. `authRegister` calls `POST /api/auth/register`.
3. The Express backend creates the Supabase user and the user’s public/private keypair.
4. The private key is encrypted with a password-derived key. The backend stores `public_key`, `encrypted_private_key`, `iv`, and `salt` on the user row.
5. The user confirms their email before signing in.

### Login

1. `login()` calls Supabase `signInWithPassword`.
2. `useAuthStore.authLogin` runs two requests in parallel:
   - `fetchPrivateKey(userId, password)`
   - `fetchUserProfile(userId)`
3. `fetchPrivateKey` calls `GET /userinfo/:userId`, derives the password key with Argon2id, and decrypts the private key with AES-GCM.
4. The private key is stored in memory only. It is never written to `localStorage`.

### Refresh and unlock

`initializeAuth` restores the Supabase session and the profile row, but it cannot restore the private key. The unlock screen asks for the password again and calls `authUnlock`, which repeats the Argon2id + AES-GCM decryption.

### Change password

`changeEncryptionPassword`:

1. Downloads and decrypts the current private key with the old password.
2. Creates a new salt and IV.
3. Encrypts the same private key with the new password.
4. Calls `PUT /settings` with the new password, `encrypted_private_key`, `iv`, and `salt`.

New passwords must be at least 6 characters and include a number. Login is not blocked for older passwords; the rule is enforced on sign-up and password change in `src/features/auth/passwordPolicy.ts`.

## Data model

The client queries these tables/views. There are no migrations in this repository, so the schema lives in Supabase.

| Object | Purpose |
| --- | --- |
| `users` | The signed-in user’s own row: profile fields, `public_key`, `encrypted_private_key`, `iv`, `salt` |
| `public_profiles` | Public profile data used for other people: `id`, `nickname`, `username`, `public_key` |
| `conversations` | `id`, `type` (`direct`/`group`), `name`, `avatar_url` |
| `conversation_members` | Membership, `last_read_at`, `last_read_message_id`, `unread_count`, `last_message_at` |
| `conversation_mutes` | One row per muted user/conversation pair |
| `messages` | `id`, `conversation_id`, `sender_id`, `content`, `message_type`, `is_edited`, timestamps |
| `reactions` | Reaction catalog: `uid`, `reaction`, `name` |
| `message_reactions` | Reaction rows for messages |
| `notifications` | Per-user notifications and read state |
| `friendships` | Friend requests and accepted friendships |
| `user_preferences` | Accent, text size, notification-sound mute |
| Storage bucket `chat-media` | Encrypted attachment bytes at `<conversationId>/<uuid>` |
| Storage bucket `avatars` | Profile photos at `<userId>/avatar` |
| RPC `mark_conversation_read` | Updates read state and unread count |

`messages.content` is always one of:

- Plain text for unencrypted/legacy rows.
- `enc:v2:...` for direct encrypted text.
- `enc:v1:...` for older text that only has the recipient copy.
- `enc:g1:...` for group text.
- `file:v1:{...}` for an attachment envelope.

## Conversation list flow

`fetchConversations` in `src/features/chat/utils/conversationFunctions.ts` queries `conversation_members` for the current user and embeds:

- `conversations`
- the conversation’s `conversation_members`
- each member’s `public_profiles`
- `conversation_mutes`

It then formats a `ConversationT` for the UI:

- Direct-chat name and avatar come from the other member.
- Group name and avatar come from the conversation row.
- `muted` becomes a boolean.
- `lastMessageAt` drives ordering.

`useConversations` calls `useRefreshConversations` once when `Main` mounts. The same refresh callback is exposed to pull-to-refresh in `PanelSidebar`. A refresh already in flight is skipped, and a failed refresh keeps the existing list.

Live updates come from two places:

- `useGlobalChatSync` receives every new message and moves that conversation to the top.
- `conversation_members` updates (unread count, read state, last message time) are written into `useChatStore`.

## Opening a chat

`Main` reads `activeConversationId` from `useChatStore` and renders `ChatArea` for that conversation. `ChatArea` calls `useMessages(conversationId)`, which composes five pieces:

```text
useMessages
  ├── useConversationMessages      fetch, decrypt, realtime
  ├── useConversationReadReceipt   mark the latest message read
  ├── useChatFileActions           download + decrypt attachments
  ├── useSendMessage               text-first sending
  └── useConversationMute          optimistic mute toggle
```

`useConversationMessages` does the following:

```text
conversationId changes
  ├── clear messages and members
  ├── subscribe to room-<conversationId>
  │     ├── messages INSERT
  │     ├── broadcast "message"
  │     └── conversation_members UPDATE
  └── fetch in parallel
        ├── conversation members + public keys
        └── all messages for the conversation
              └── decrypt each message
                    └── merge with anything realtime already added
                          └── sort by createdAt
```

The merge step matters: a message can arrive over realtime while the initial fetch is still running. `mergeMessages` keeps both sets, de-duplicates by ID, and sorts by `createdAt`.

There is no pagination yet. `fetchConversationMessages` selects all rows for the conversation in ascending time order.

## Sending a text message

The composer is `src/features/chat/messages/components/MessageInput.tsx`.

```text
MessageInput.handleSubmit
  └── onSubmit(message, selectedFiles)        provided by ChatArea
        └── useMessages.sendMessage()
              └── useSendMessage.sendMessage(text, files)
```

`MessageInput` clears the text field and selected files immediately, then refocuses the input. The optimistic message appears from `useSendMessage`.

`useSendMessage` validates that the user, profile, private key, and authentication state are present. It finds the other conversation member and resolves:

- the recipient’s public key
- the sender’s public key

Then `sendTextMessage` runs:

1. `buildEncryptedChatMessageContent` encrypts the text twice with `nacl.box`: once for the sender and once for the recipient.
2. A temporary message with a `temp-...` ID is added to local state. It contains the plaintext for display and a `temp` ID so it is never treated as persisted.
3. A row is inserted into `messages` with the ciphertext and `message_type: 'text'`.
4. `replaceTempMessage` swaps the temporary row for the saved row. If the realtime INSERT already added the saved row, the temporary row is simply removed.
5. The saved row is broadcast on the room channel.
6. On failure, the temporary row is removed and an alert is shown.

The database row never contains the plaintext. The plaintext exists only in React state until the message list is re-fetched and decrypted.

## Sending attachments

Attachments follow the text message. Up to **5 files** can be selected per send, they are sent sequentially, and **each file becomes its own message**. A single send with one text and three files produces four message rows.

```text
MessageInput
  └── useMessageInputFiles        selected file list
        └── ChatArea
              └── useSendMessage.sendMessage(text, files)

useSendMessage
  ├── if text exists: await sendTextMessage()
  └── for each file:  await sendAttachment(file)
```

### 1. Selecting files

`useMessageInputFiles` keeps a local `File[]`. Files are deduplicated by:

```text
name + size + lastModified + type
```

The paperclip accepts multiple files, up to **5** at a time. Once 5 files are selected, the “Add More” control is replaced by a “Remove one to add more” hint and the paperclip is disabled. If one picker action selects more files than the remaining slots, only the files that fit are added, an inline error appears, and a browser alert explains the limit. The selected list is shown above the input and can be edited before sending. `MessageInput` clears the list as soon as Send is pressed.

### 2. Preparing the file

`prepareChatFile` in `src/features/chat/attachments/utils/chatFiles.ts`:

1. Rejects empty files and files over **10 MB**.
2. Keeps SVG files as SVG and marks them as `kind: 'image'`.
3. Resizes raster images (not GIF/SVG) so the longest edge is at most **1600 px**, then re-encodes them as JPEG at quality `0.82`.
4. Marks every other image as `image` and everything else as `file`.

### 3. Encrypting the file

`sealChatFile` uses a random 32-byte file key and a random 24-byte nonce:

```text
file bytes
  └── secretbox(bytes, nonce, fileKey) ──> encrypted bytes

fileKey
  ├── box(fileKey, nonce, senderPublicKey, senderPrivateKey)   -> sender wrap
  └── box(fileKey, nonce, recipientPublicKey, senderPrivateKey) -> recipient wrap
```

Each wrap is stored as:

```ts
{ userId, nonce, keyBox }
```

The sender must have a wrap, and a direct chat must have at least two wraps. Otherwise sending fails with “Missing encryption keys for this conversation.”

### 4. Uploading the ciphertext

`uploadChatFile` stores the encrypted bytes in the private `chat-media` bucket:

```text
<conversationId>/<random UUID>
```

The upload uses `contentType: 'application/octet-stream'` and `upsert: false`.

### 5. Writing the message row

`encodeChatFile` creates a `file:v1:` envelope containing the file metadata and key wraps. The envelope is inserted into `messages.content` with `message_type` set to `prepared.kind` (`image` or `file`).

The storage object contains only ciphertext. The message row contains the path, nonce, and wrapped key material.

### 6. Optimistic UI and failure handling

Before the upload starts, a temporary message is added with the file name as its visible content. After the insert succeeds:

- the temporary row is replaced by the saved row
- the saved row is broadcast to the room

If one file fails, that file’s temporary row is removed and an alert is shown. The loop then continues with the next file. A failed text message does not prevent attachments from being attempted.

## Envelope formats

### Text: `enc:v2`

```text
enc:v2:<nonceSelf>:<cipherSelf>:<noncePeer>:<cipherPeer>
```

- `cipherSelf` is readable by the sender.
- `cipherPeer` is readable by the recipient.
- The sender’s copy is what lets the sender read their own history after a refresh.
- `enc:v1` rows only contain the recipient copy. A sender reading their own old `v1` row sees “sender copy not available.”

Decryption in `decryptChatMessageContent`:

1. Reads the sender ID from the message.
2. Finds the sender’s and current user’s public keys.
3. Chooses the self or peer nonce/cipher pair.
4. Calls `nacl.box.open` with the current user’s private key.

### Files: `file:v1`

```json
{
  "v": 1,
  "kind": "image",
  "mime": "image/jpeg",
  "name": "photo.jpg",
  "path": "42/2f0c...",
  "nonce": "base64",
  "group": false,
  "wrappedBy": "sender-user-id",
  "wraps": [
    {
      "userId": "sender-user-id",
      "nonce": "base64",
      "keyBox": "base64"
    },
    {
      "userId": "recipient-user-id",
      "nonce": "base64",
      "keyBox": "base64"
    }
  ]
}
```

To open a file:

1. Download the ciphertext from `chat-media` using `path`.
2. Find the current user’s wrap.
3. Find the sender using `wrappedBy`.
4. Unwrap the file key with `box.open(keyBox, nonce, senderPublicKey, currentPrivateKey)`.
5. Decrypt the file bytes with `secretbox.open(cipher, nonce, fileKey)`.

### Group formats

`enc:g1` and the `groupKey` branch of `sealChatFile` exist in the crypto utilities. They are not reachable from the current UI because group chat is disabled. `Message.tsx` also hides group file envelopes by only rendering `file && !file.group`.

## Receiving messages

Two realtime channels handle incoming data.

### Room channel: the open conversation

`useConversationRealtime` creates `room-<conversationId>`. It listens to:

- `postgres_changes` INSERT on `messages`, filtered to the conversation
- broadcast event `message`
- `postgres_changes` UPDATE on `conversation_members`, filtered to the conversation

When a message arrives:

```text
raw message
  ├── ignore if conversation ID does not match
  ├── find sender in the current member list
  ├── build a partial MessageT
  ├── decrypt content with the current private key
  ├── ignore if the ID already exists
  └── append to local messages
```

The channel is created with `broadcast: { self: false }`, so the sender does not receive their own broadcast. The database INSERT and the broadcast can both arrive; de-duplication by message ID makes that harmless.

### Global channel: everything else

`useGlobalChatSync` creates `global-app-sync-<userId>`. It listens to every `messages` INSERT and every `conversation_members` UPDATE.

On a new message it:

1. Updates `lastMessageAt` in the conversation list and re-sorts.
2. Ignores the sound if the message is from the current user.
3. Ignores the sound if the tab is visible and that conversation is already open.
4. Ignores the sound if the conversation is muted.
5. Otherwise plays the notification sound.

The global channel does not decrypt messages. Decryption happens only in the open room.

### Duplicate protection

There are three layers:

- `useConversationMessages` ignores an incoming message whose ID is already in state.
- `replaceTempMessage` removes the temporary row if the saved row already arrived over realtime.
- `mergeMessages` de-duplicates the initial fetch against messages received during the fetch.

## Rendering messages and attachments

`MessageList` renders messages in order, scrolls to the bottom when the list changes, and groups consecutive messages from the same sender.

`Message` checks `readChatFile(msg.content)`:

- If the content is a `file:v1` envelope and it is not a group envelope, it renders `ChatAttachment`.
- Otherwise it renders the text content.

`ChatAttachment` behaves differently by kind:

**Images**

- Downloads and decrypts automatically on mount.
- Creates an object URL for the decrypted blob.
- Shows a thumbnail.
- Opens a full-screen lightbox on click.
- Revokes the object URL on unmount.

**Other files**

- Shows the file name as a button.
- Asks for confirmation before downloading.
- Downloads, decrypts, creates a temporary link, and triggers the browser download.
- Shows “Could not open file” on failure.

The storage object is never exposed as a public URL. Every view requires a private key and a successful decrypt.

## Read receipts and unread counts

`useConversationReadReceipt` runs for the open chat.

1. It only acts when the tab is visible.
2. It finds the latest **persisted** message, ignoring `temp-...` rows.
3. It updates the local member row with `unreadCount: 0`, `lastReadMessageId`, and `lastReadAt`.
4. It updates the same values in `useChatStore`.
5. It calls the Supabase RPC `mark_conversation_read`.

The RPC updates the persisted membership row. That update then arrives over `conversation_members` realtime and keeps other parts of the UI in sync. A visibility change retriggers the check, so returning to the tab marks newly arrived messages as read.

## Reactions

`useMessageReactions` loads:

- the reaction catalog from `reactions` through `fetchReactionCatalog`
- all reactions for the open conversation

Clicking a reaction toggles it:

- If the current user already has that reaction, it deletes the row and removes it optimistically.
- Otherwise it inserts the row and adds it optimistically.

The hook subscribes to `message_reactions` INSERT, UPDATE, and DELETE events and updates `useReactionStore`. `MessageList` filters reactions by message ID, and `Message` groups them for display.

`ReactionPicker` renders its emoji menu in a portal with fixed positioning and clamps it to the viewport. This keeps the picker and its first emoji visible on narrow screens, even when the message bubble contains a wide image.

## Presence, mute, and notifications

### Presence

`usePresence(userId)` joins the Supabase presence channel `global-presence` with the user ID as the presence key. It tracks an empty presence payload and writes the set of online user IDs into `usePresenceStore`. `App` passes that set down to the sidebars, chat header, and member list.

Presence starts only after the private key is unlocked.

### Mute

Mute is a row in `conversation_mutes`:

- Turning mute on upserts `{ conversation_id, user_id }`.
- Turning mute off deletes that row.
- The UI updates optimistically and rolls back if the request fails.

`useGlobalChatSync` checks the conversation’s `muted` flag before playing a sound.

### Notifications

`useNotificationsSync` loads the latest 20 notifications and subscribes to `notifications` for the current user.

- INSERT adds the notification, shows a toast, and plays a sound.
- UPDATE replaces the notification.
- DELETE removes it.
- `markAsRead` and `markAllAsRead` write to Supabase and update the store.

Sound playback is centralized in `useAudioNotification`:

- Notification sounds are skipped when the user muted sounds in preferences.
- Repeated sounds within 400 ms are suppressed.
- The browser must allow audio playback; the unlock screen calls `ensureEnabled` to satisfy autoplay rules.

## Friends and settings

### Friends

- List: `GET /friends/list`
- Add: `POST /friends/add`
- Pending: `GET /friends/pending`
- Accept: `POST /friends/request/:friendshipId/accept`
- Reject: `DELETE /friends/request/:friendshipId/reject`
- Cancel: `DELETE /friends/request/:friendshipId`
- Remove: `DELETE /friends/with/:userId`
- Open/create direct conversation: `GET /friends/conversation/:userId`
- Profile lookup: `GET /friends/profile/:username`

The friend list refreshes on Supabase `friendships` realtime events. Pending requests are also refreshed globally from the same table.

### Settings

`SettingsPage` reads the profile from `useAuthStore` through `useAuth`. There is no second profile fetch.

- Profile updates: `PUT /settings` through `updateSettings`.
- Avatar upload: Supabase Storage bucket `avatars`, path `<userId>/avatar`, max 5 MB. Avatars are served through cached signed URLs.
- Password change: re-encrypts the private key first, then updates the login password.
- Privacy: `appear_offline` is stored on the user row, but the control is currently disabled (`APPEAR_OFFLINE_ENABLED = false`).
- Appearance and sound: `usePreferencesStore`, persisted locally and synced to `user_preferences` with a 500 ms debounce.

Email changes are currently disabled in the UI and are not sent from the profile form.

## Realtime channel map

| Channel | Listens to | Used by |
| --- | --- | --- |
| `room-<conversationId>` | `messages` INSERT, broadcast `message`, `conversation_members` UPDATE | Open chat |
| `global-app-sync-<userId>` | all `messages` INSERTs, `conversation_members` UPDATEs | Conversation ordering, sounds, unread state |
| `reactions-<conversationId>` | `message_reactions` INSERT/UPDATE/DELETE | Reaction badges |
| `global-presence` | presence sync/join/leave | Online status |
| `friends-list` | `friendships` changes | Friend list refresh |
| `friend-requests:<userId>` | `friendships` changes | Pending request refresh |
| `notifications:<userId>` | `notifications` changes | Toast and notification list |

Realtime channels subscribe with the current Supabase access token. The room channel calls `supabase.realtime.setAuth(token)` before subscribing.

## Debugging guide

Start with the browser console. Most hooks log a labelled error before failing.

| Symptom | First place to look |
| --- | --- |
| Text does not send | `useSendMessage.sendTextMessage`; check user/private key/public keys and the `messages` insert response |
| Attachment does not send | `prepareChatFile`, `uploadChatFile`, storage policy for `chat-media`, and the `messages` insert |
| “Missing encryption keys” | Conversation members are missing `publicKey`, or the member list has fewer than two people |
| “Encrypted message: locked” | Private key is missing; unlock the app |
| “Failed to decrypt” | Wrong key, wrong sender, or a malformed envelope |
| Message appears twice | Check the temp ID replacement and realtime de-duplication paths |
| Message does not appear live | Check the room/global channel status, Realtime publication, and RLS |
| Read receipt does not update | Check the `mark_conversation_read` RPC permissions and `conversation_members` update |
| Avatar missing | Check the `avatars` bucket, signed URL policy, and `avatarPathForUser` |
| Import cannot resolve `@/...` | Check `vite.config.ts` and `tsconfig.json` |

Useful checks in the Supabase dashboard:

- `messages.content` should start with `enc:v2:` or `file:v1:` for new encrypted rows.
- `chat-media` should contain an object at the path stored in the envelope.
- `conversation_members.unread_count` and `last_read_message_id` should change after opening a chat.
- `user_preferences` should contain one row per user.
- Realtime must be enabled for the tables the app subscribes to.

For TypeScript changes, run:

```bash
npx tsc --noEmit
npm run build
```

## Conventions

- Keep feature code inside `src/features/<feature>`.
- Use `@/` for cross-folder imports.
- Components render and call hooks. They should not contain crypto or direct database queries when a hook/util already owns that behavior.
- Hooks coordinate state and side effects.
- Pure utils handle encryption, mapping, formatting, and queries.
- Database rows are mapped to UI types at the edge (`messageMappers.ts`, `conversationFunctions.ts`).
- Keep one owner per global concept. Do not fetch the same data in three panels.
- Prefer a vertical slice: UI entry point → handler → hook → util/API → state → render. Run the app after each connected step.
- When a file grows too large, split by responsibility, not by line count. `useSendMessage` is the current boundary between text sending and attachment sending.

## Known limitations

- Group chat is not available in the UI. Group crypto helpers and schema fields remain.
- There is no message-delete or chat-delete UI in this client.
- There is no pagination; the open chat loads all messages.
- Attachments are limited to 5 files per send and 10 MB per file, sent sequentially with no upload progress or cancel button.
- The composer clears immediately, so a failed send requires re-selecting the file.
- Send failures are reported with `window.alert`; attachment-limit errors also show inline in the composer.
- There is no offline queue or automatic retry.
- Attachment file names, MIME types, paths, and key wraps are stored in the plaintext `file:v1` envelope. The file bytes are encrypted; the metadata is not.
- The crypto uses long-term keypairs with per-message nonces, not a ratchet. A leaked private key can decrypt messages whose encrypted copies or wraps were captured.
- RLS policies, storage bucket policies, Realtime publication, and the `mark_conversation_read` RPC are configured in Supabase, not in this repository.
- There are no tests. The `lint` script references ESLint, but ESLint is not currently installed.

## Key files

| Task | File |
| --- | --- |
| Send text and attachments | `src/features/chat/messages/hooks/useSendMessage.ts` |
| Composer and file selection | `src/features/chat/messages/components/MessageInput.tsx` |
| Selected-file state | `src/features/chat/attachments/hooks/useMessageInputFiles.ts` |
| File prepare/encrypt/upload/download | `src/features/chat/attachments/utils/chatFiles.ts` |
| Text encryption/decryption | `src/features/chat/messages/utils/chatCrypto.ts` |
| Fetch and decrypt a conversation | `src/features/chat/messages/hooks/useConversationMessages.ts` |
| Message row mapping | `src/features/chat/messages/utils/messageMappers.ts` |
| Message queries | `src/features/chat/messages/utils/messageFunctions.ts` |
| Room realtime | `src/features/chat/messages/hooks/useConversationRealtime.ts` |
| Global realtime and sounds | `src/features/chat/hooks/useGlobalChatSync.ts` |
| Read receipts | `src/features/chat/messages/hooks/useConversationReadReceipt.ts` |
| Conversation list | `src/features/chat/hooks/useConversations.ts`, `src/features/chat/utils/conversationFunctions.ts` |
| Attachment rendering | `src/features/chat/attachments/components/ChatAttachment.tsx` |
| Message rendering | `src/features/chat/messages/components/MessageList.tsx`, `Message.tsx` |
| Auth, profile, private key | `src/store/useAuthStore.ts`, `src/features/auth/services/privateKeyService.ts` |
| Presence | `src/shared/hooks/usePresence.ts` |
| Notifications | `src/features/notifications/hooks/useNotifications.tsx` |
| Settings | `src/features/settings/pages/SettingsPage.tsx` |
| Friends | `src/features/friends/hooks/useFriendsList.tsx`, `usePendingRequests.tsx` |

## Deployment

1. Set the same environment variables in Vercel.
2. Build with `npm run build`.
3. Keep the `/api` rewrite in `vercel.json` pointed at the Express API.
4. In Supabase:
   - keep `chat-media` and `avatars` private
   - allow authenticated uploads and downloads through RLS/storage policies
   - enable Realtime for `messages`, `conversation_members`, `message_reactions`, `friendships`, and `notifications`
   - deploy the `mark_conversation_read` RPC

A quick pre-deploy smoke test:

- register or log in, then unlock with the password
- open a direct chat
- send text only
- send text plus an image
- send text plus a non-image file
- send multiple files
- confirm the other account receives all messages and can open the files
- refresh and confirm the chat history decrypts again
- check unread counts, reactions, mute, and presence
