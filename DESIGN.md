---
name: unalive.io
description: A portrait-first browser arena where everyone fires on the same count.
---

# unalive.io design

## Overview

**Art direction.** A mustard-yellow entrance opens onto a dark green court. Think painted court markings, flat ink, and player dots you could recognize as pieces on a tabletop. The lowercase `unalive.io` wordmark is typeset. The game supplies the imagery: a few dots, a private dashed aim line, and a court briefly crossed by solid shots at the reveal. The contrast between a quiet countdown and a single abrupt volley is the most recognizable moment.

Take quick entry and readable silhouettes from Agar.io, personality at the scale of a button press or round result from ROUNDS, and the clear setup followed by sudden chaos from Stick Fight. Use original marks, layouts, sound, and artwork. Keep the entrance focused on entering a name and getting into a game.

**Status.** This is the proposed design before implementation. Dimensions, font choices, and motion timings are starting values to test on devices. Visible opponents are the recommended first playtest. The choice of whether to hide their positions during the countdown is still open. Opponents' aim stays private during the countdown in either mode.

## Colors

| Role | Value | Use |
| --- | --- | --- |
| Marigold | `#F2CB55` | Entrance and lobby backdrop. Highlight the current phase on the dark court. |
| Court green | `#173D37` | Arena, control tray, and the background behind the round result. |
| Ink | `#192822` | Text on marigold or paper, primary button fill, dark dot markings. |
| Paper | `#FFF5D6` | Text on the court and primary buttons, input fill, neutral shot underlay. |
| Court chalk | `#85A69B` | In-bounds outline and idle joystick guides. |
| Muted ink | `#3D5247` | Secondary text on marigold or paper. |
| Error ink | `#902E29` | Error text on marigold or paper. Pair with a message that tells the player what to do. |
| Hit coral | `#FF9F85` | Brief hit accent on court green. Pair with a crossed marker for elimination. |

Ink on marigold is 9.83:1, ink on paper is 14.10:1, and paper on court green is 10.96:1. Error ink on marigold is 5.16:1. Keep everyday text at 4.5:1 or above and essential non-text boundaries and markers at 3:1 or above against their adjacent background. These ratios apply to the solid colors. Recheck actual rendered states, especially alpha, focus indicators, and strokes over other colors.

The eight player fills are `#FAD65F`, `#91E1BA`, `#FF9D83`, `#A9D5FF`, `#F5A9D6`, `#D2E78A`, `#E5CBFF`, and `#F8EBD1`. Every fill exceeds 5.9:1 against court green. Similar player hues still need distinct markings and labels. Keep this palette within the roster, dots, and shot feedback.

## Typography

Use **Bricolage Grotesque** for the wordmark, screen titles, and result headlines. Start at 48–72 px for the wordmark and 28–36 px for titles, with a heavy weight and tight line height. Set `unalive.io` in one color and one weight. Use **Atkinson Hyperlegible Next** for labels, usernames, room codes, controls, and status. Start at 16 px for UI text and form inputs, and 14 px for secondary labels. Use system sans-serif fallbacks. Verify font loading and available weights before committing to the typography in code.

Set the countdown at 48–64 px and reserve a fixed-width area so digits never shift the HUD. Use tabular numerals where the selected face supports them. Set codes at 20–24 px, with enough tracking for manual entry. Use sentence case for actions and status. Reserve uppercase for the actual room code.

## Layout

### Screen structure

| Screen | Reading order and primary action |
| --- | --- |
| Home | Wordmark, one line explaining the game, username, and **Create room**, **Join room**, **Play bots**. Keep the creation action strongest. Choose Group or 1v1 inside room creation. An invitation opens the join flow with its room code filled in and the name field visible. Keep controls help available without requiring a tutorial. |
| Lobby | Room code and **Copy invite**, then a single roster of names with player dots and plain readiness labels. Show capacity only for the current room. Host sees **Start match** and the reason it is unavailable when applicable. Guests see **Ready** or **Not ready** as the action they can take. Keep **Leave room** separate from the start action. |
| Match | A narrow HUD above the court carries the round, time, and players left. The arena gets the remaining height before the thumb controls. Keep status and exit controls away from the joystick zones. |
| Elimination and results | Keep the court visible when it fits. During play, show **You’re out** and offer **Keep watching**. At the end, use **You won**, the winner’s name, or **Draw** in the same heading position. Show **Play again** when a rematch is available. |

### Spacing and mobile rules

- Use a 4 px base with steps at 4, 8, 12, 16, 24, 32, and 48 px. Use 8 px between neighboring controls, 12 px within a form group, and 24 px between groups. Start with 16 px horizontal gutters and reduce to 12 px on a 320 px viewport if necessary.
- Keep a single reading column on mobile and a centered menu column of about 440 px on desktop. Keep the arena portrait-shaped on wide screens. Scale the whole court uniformly, including its hit geometry, using the smaller of the available width and height. Use the extra desktop width as space around the match.
- Respect all four safe-area insets and account for the changing browser bar and soft keyboard. Menus and long lobby rosters can scroll. In an active match, keep the whole court and both joystick zones visible together. On short or landscape viewports, fit the same court and keep the HUD and status legible. Preserve browser zoom and avoid forcing orientation.
- Give interactive controls at least 44 × 44 CSS px of hit area. Keep important actions within reach, with document flow that remains usable at 200% zoom. Support touch on hybrid laptops and tablets as well as a mouse. Show the instruction for the input the player is using.

## Elevation & Depth

Use flat fills and crisp strokes. The arena reads as a painted rectangle inside the page. The outer edge, HUD, and control tray establish the layers. Keep notice and result surfaces opaque so their content can be read regardless of what is behind them. Keep essential results clear of the shot intersections during the reveal.

## Shapes

Use straight arena boundaries, 4 px corners on fields and buttons, and at most 8 px on a result sheet or dialog. Save full circles for player dots and joystick parts. Use 2 px outlines for fields and controls where needed. Show focus with a 2 px ring and a visible gap. Use ink on light surfaces or paper on the court. Give the field a continuous boundary with short corner ticks. Keep the interior sparse so background marks cannot be confused with aim or shots.

## Components

### Buttons, fields, and feedback

- **Primary.** On light backgrounds use ink fill and paper text. On the dark court use paper fill and ink text, so the result action remains visible against the arena. Use 48 px height as the mobile default. Keep one clear next action on each screen. **Secondary.** Use an ink outline on marigold or paper, and a paper outline on the court. Use simple text for infrequent actions such as leaving or opening controls help.
- Register a press immediately with a small tonal change or a 1 px visual compression that does not move the hit area. Use about 120 ms for recovery. Gate hover effects to a fine pointer with hover. Keep keyboard activation immediate. Pending buttons retain their width and use specific copy such as `Joining…`. Announce the result of each asynchronous action once.
- Show persistent labels for `Name` and `Room code`. Preserve entries on errors and accept pasted codes. Keep errors beside the affected field and move keyboard focus to the first invalid input on submit. Use a visible focused state, native controls and links, and a clear disabled reason near unavailable primary actions. Announce important UI phase changes outside the Canvas without announcing every animation frame or countdown tick.

### Arena and player appearance

- Start with a 3:4 portrait court. Its 2 px chalk border marks the playable edge. Keep HUD and touch targets outside the court. Keep the shooting geometry in court coordinates so resize, text zoom, and device-pixel ratio never change a hit.
- Players are filled circles. Aim for 18–24 CSS px diameter on the normal phone layout, scaled with the court. Keep all active players the same size. Give the local player a paper ring separated from the dot by a dark gap. Pair each color with a stable short identifier that matches the roster, and keep identifiers out of the collision radius. Check all eight dots with grayscale and crowded positions. Eliminated dots show an open ring and cross for the aftermath, then leave the live court.
- During the countdown, render the local aim as a dashed paper line with a dark edge when needed for contrast. If the mode hides positions, draw only the local dot and its aim during countdown, including in any spectator view allowed by that mode. Apply the visibility rule to all presentation surfaces, including status and assistive announcements. Restore the frozen positions when the reveal is public.
- At reveal, draw all approved firing lines in the same frame with solid strokes. Use a thin paper underlay and the shooter's color where useful. Preserve the visible origin at the player dot. Readability at intersections comes from a consistent line weight and clear hit marks. Show a neutral cross on affected dots so outcomes do not depend on color.

### Joysticks and desktop input

- Use two fixed circular tracks in the bottom tray, labeled **Move** and **Aim**. Start with visible tracks of 72–88 px, knobs of 28–36 px, and distinct touch regions about 96 px square where space permits. A chalk ring marks the resting range. Move uses a solid disc knob. Aim uses a ring knob and a small direction tick visible only to the local player. Keep idle controls visible so the first input needs no discovery gesture.
- Bind each stick to its own touch. The knob follows the thumb without delay and caps at the edge of its track. Lifting or cancelling Move stops movement immediately. For the first playtest, releasing Aim keeps the last deliberate aim for that round, with the local line remaining visible. Cancel active touches on focus loss and lock. Recenter the knobs visually without delaying the input change.
- Keep keyboard movement and mouse aim independent on desktop. Show brief controls help before the first round or on request. All menu and lobby actions must work by keyboard. Test a keyboard aiming alternative before treating the arena itself as fully keyboard accessible.

### Animation and sound

| Moment | Behavior |
| --- | --- |
| Countdown | Replace digits in place. Save color emphasis for the final beat. Keep position and aim feedback direct throughout. |
| Lock | Freeze player presentation and close further input when the round state locks. Show `Locked` in the HUD. If results are still arriving, retain that state until they arrive. |
| Reveal | Show all shots together. Hold their lines for roughly 180–250 ms as a starting point, then show marked eliminations in the aftermath. Measure readability with eight crossing lines. Visual timing follows the match state. A slower client does not get extra time to aim. |
| Result | Keep the result still once present. A brief opacity transition can soften its arrival if the heading and actions remain immediately available. |

Honor `prefers-reduced-motion` with static state changes, the same readable shot lines, and no scaling, camera movement, or particles. Keep the screen background stable during the volley. If sound is added, use a short lock tick and one shared volley sound with a mute control. Every phase cue also appears visually.

### Interface copy

Teach the rule with “Move. Aim. Everyone fires at zero.” Use specific actions such as `Create room`, `Join room`, `Play bots`, and `Copy invite`. A draw can say `Nobody made it.` Give connection errors a next step. Use `Room is full. Ask the host if there’s a spot.` or `Host left. Create a room or use a new invite.` Show a copied confirmation only after copying succeeds. Offer the selectable invite if copying fails.

## Do's and Don'ts

- Use the court, dots, and shot reveal as the visual identity. Remove graphics that do not clarify a rule, a state, or an available action.
- Avoid marketing sections, generic gaming icons, decorative badges, invented activity counts, gradients, glow, glass effects, oversized rounded cards, and gratuitous grids. Give each screen one strongest action and a direct way back.
- Keep room actions and round announcements accessible in semantic HTML. Use the Canvas for the action on the court. When implementing Next.js, load networking and gameplay code when needed. Keep frame-by-frame input and positions in the game loop or refs. Update React at lobby, HUD, and round-state changes that users need to read.
- Before any visual sign-off, capture home, lobby, match, and results at 390 × 844 and 1440 × 900. Check 320 px width, mobile landscape, zoom, reduced motion, keyboard traversal, simultaneous touch, a full roster, a draw, and a disconnected host. Capture the match once during aim and again during the reveal. Repeat the captures for screens that change after visual critique.
