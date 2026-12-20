# unalive.io

Move and aim during the countdown. Everyone fires at zero.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. **Play bots** runs entirely in your browser. To play online, create a private 1v1 or group, then share the code or invite link. Guests mark themselves ready and the host starts the match. Groups fit eight players, including any bots the host adds. Group hosts can also allow up to two people to join a running match as spectators.

Use the left stick to move and the right stick to aim on touch screens. On desktop, move with WASD and aim with the mouse or arrow keys.

## Online rooms

Deploy the Next.js app as a standard Vercel project. The default build uses PeerJS Cloud for signaling and browser-to-browser WebRTC data channels for room and game traffic. The project needs no database or game server deployment. The host’s browser owns the lobby, positions, clock, and results. The room ends when the host leaves. A departing guest forfeits their active seat.

Positions are visible by default. Select **Hide opponent positions until the volley** in room setup or bot practice to try hidden rounds. In that mode, players receive only their own position before the volley, spectators receive no positions, and surviving players get new starting spots each round. Bots aim without tracking opponents. Each guest keeps their aim local until the host locks the round. Everyone receives the same reveal and result. Treat the host as trusted for casual play. Mobile and restrictive networks can require a TURN relay. Test your target networks before relying on the library’s default ICE configuration for a public launch.

For an existing custom PeerServer, set `NEXT_PUBLIC_PEER_HOST` at build time and optionally set `NEXT_PUBLIC_PEER_PORT`, `NEXT_PUBLIC_PEER_PATH`, and `NEXT_PUBLIC_PEER_SECURE`. Use HTTPS and secure signaling in production.

## Verify

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:browser
```

The browser suite uses a loopback-only PeerServer fixture by default. Set `UNALIVE_TEST_URL` to test a running app’s actual signaling configuration instead. Set `UNALIVE_TEST_BROWSER=chrome` to use installed Chrome. See [DESIGN.md](DESIGN.md) for the visual and interaction spec.
