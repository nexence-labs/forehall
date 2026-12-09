# @forehall/presence

Shared presence for Forehall rooms, on Laravel Echo and Reverb (or any
server that speaks Pusher's protocol). It shows who is in a room, sends drag
previews to the others, and applies the moves the server saves. When the
realtime server can't be reached it switches to **solo mode**: the room keeps
working, moves still save over HTTP, and it reconnects quietly in the
background.

**Status:** beta, starting with `0.1.0-beta.1`. The API will change before
1.0.

```bash
npm install @forehall/presence@beta
```

It pairs with [`forehall/laravel`](https://github.com/nexence-labs/forehall/tree/main/packages/laravel), which provides the room's
presence channel, the move endpoint and the `ObjectMoved` broadcast.

## Usage

```tsx
import { useRoomPresence } from '@forehall/presence';
import { router } from '@inertiajs/react';
import { echo } from './echo'; // your app's Echo, or null

function Room({ room, objects }) {
    const { state, members, presence } = useRoomPresence({
        echo,
        channel: `forehall.rooms.${room.slug}`,
        onMove: (move) => {
            /* apply move.transform to object move.objectId */
        },
        onPreview: (preview) => {
            /* show another client's drag in progress */
        },
        onResync: () => router.reload({ only: ['objects'] }),
    });

    // After each load of `objects`, record their revisions:
    // presence?.seed(objects)

    // While dragging: presence?.sendPreview(id, transform)
    // On drop: PUT the move with an X-Socket-ID header from
    // presence?.socketId(), then presence?.acceptMove(...) with the response.

    return state === 'offline' ? (
        <p role="status">Live updates are offline.</p>
    ) : null;
}
```

Pass your own Echo instance. This package never creates one or reads
`window.Echo`, and it doesn't import React Three Fiber or `@forehall/space`.

## What it does

- **States.** `connecting` until the room's channel is joined, then
  `online`. A connect timeout (8 s by default), a refused join or a dropped
  connection makes it `offline`. While offline it retries with doubling
  delays, capped at 30 s by default. Passing `echo: null` runs solo from the
  start.
- **Try again.** `presence.retry()` joins again now instead of at the next
  retry, and reconnects a Pusher-protocol socket that isn't connected
  straight away (dropping any stale attempt). It resolves
  `true` once online and `false` when that attempt fails (or with no Echo),
  for a button that says "Trying…" and then "Still offline.".
- **Resync.** After every reconnect, when the tab returns from the
  background, and when the page comes back from the back-forward cache, it
  calls `onResync` so you can fetch the room again. The server is the truth.
- **Ordering.** Each object has a revision that the server counts up on
  every move and colour change. Moves no newer than the last move (or
  fetched state) the client holds are ignored, so late or repeated events
  can't undo a newer move. Previews of a
  drag that started before the latest saved move are ignored too, as are
  previews that arrive out of order.
- **Colour.** `onColour` gets saved colour changes (`.object.coloured`). A
  colour is a palette token only (`PALETTE`: `clay`, `moss`, `ink`, `sand`,
  `rose`, `chalk`; new objects are `clay`, `DEFAULT_COLOUR`); anything else
  is dropped. Colour changes count up the same revision as moves, but each
  event carries only its own field, so each field keeps the revision it was
  last set at: a move older than a colour change already held still lands
  (and the other way round), while a stale move or a stale colour change is
  ignored. After your own `PUT …/colour`, pass the response to
  `acceptColour(...)`.
- **Validation.** Every incoming move and preview is checked: anything
  malformed or non-finite is dropped, and positions and scales beyond the
  bounds (the same defaults as `forehall/laravel`) are clamped.
- **Previews** go out as whispers (client events), at most 20 a second by
  default, always ending with the latest one. Nothing is sent while
  offline. A preview is best effort; the saved move follows it.

`createRoomPresence` is the same logic without React.

## Requirements

React 19 (below 19.4). Laravel Echo 2 with a Pusher-protocol connector, such
as Reverb, with client events allowed for presence channel members.

## Licence

MIT. See [LICENSE](./LICENSE). The software is provided "as is", without
warranty of any kind.
