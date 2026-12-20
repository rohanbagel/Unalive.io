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

For a managed TURN relay, set `NEXT_PUBLIC_ICE_CONFIG_URL` at build time to a same-origin path or HTTPS endpoint that issues short-lived browser credentials. It should respond to `GET` with `Cache-Control: no-store` and JSON shaped like this.

```json
{
  "iceServers": [
    { "urls": "stun:stun.example.com:3478" },
    {
      "urls": ["turn:turn.example.com:3478?transport=udp", "turns:turn.example.com:443?transport=tcp"],
      "username": "temporary-user",
      "credential": "temporary-credential"
    }
  ]
}
```

The endpoint is responsible for issuing and limiting relay credentials. Keep the provider's signing key on its server. Cross-origin endpoints must allow the game origin through CORS. The configured list replaces PeerJS’s default ICE servers. The app falls back to the default list if the endpoint is unavailable, slow, or returns an invalid payload.

## Verify

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:browser
```

The browser suite uses a loopback-only PeerServer fixture by default. Set `UNALIVE_TEST_URL` to test a running app’s actual signaling configuration instead. Set `UNALIVE_TEST_BROWSER=chrome` to use installed Chrome. See [DESIGN.md](DESIGN.md) for the visual and interaction spec.

The connection tests check the ICE candidate pair selected by the browser and exercise a signaling interruption and game-message silence. The direct connection test expects a non-relay candidate at each end. Run the connection path test with `UNALIVE_TEST_BROWSER=firefox` or `UNALIVE_TEST_BROWSER=webkit` after installing that engine through Playwright. Browser builds without WebRTC data channels skip the path test and can still run bot practice.

Set `UNALIVE_TEST_TURN_URL`, `UNALIVE_TEST_TURN_USERNAME`, and `UNALIVE_TEST_TURN_CREDENTIAL` to test a relay. Run `npm run test:browser -- tests/browser/connection-path.spec.ts --grep relay-only`. With the local app fixture, the browser fetches the credentials through the same code used in production. Set `UNALIVE_TEST_EXPECT_RELAY_PROTOCOL` to `udp` or `tcp` to assert the relay transport in Chromium. With an existing deployed app, use its URL and `UNALIVE_TEST_FORCE_RELAY=1` to test the app’s configured ICE servers in relay-only mode.
