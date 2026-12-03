# The Six — Squad Hall of Fame & Fate Wheels

An interactive website dedicated to **Iq, Fong, Tung, Gaem, Kanom, and Bell** to settle once and for all **who is the greatest**, **who is really good at what**, and let spinning wheels decide **who has to do this or that**.

## Features

- **Who Is The Greatest? (Live GOAT Podium)**: Switch ranking lenses (*Overall GOAT*, *Brain*, *Clutch*, *Carry*, *Vibes*, *Chaos*, *Luck*) and cast squad votes to move members up the podium.
- **Who Is Really Good At What?**: Interactive roster cards with custom SVG portraits, top 3 specialties, kryptonite weaknesses, and a full 6-axis SVG Radar Chart modal.
- **Head-to-Head Duel**: Compare any two members side by side on a dual-polygon radar chart and run quick scenario simulations.
- **Minigames Arcade**:
  - **Dual Fate Wheels**: Spin **Who Gets Picked** + **Task/Dare Wheel**, or switch to **Who Does This vs That?** mode for 50/50 choices with custom presets and spin history.
  - **Sudden-Death GOAT Bracket**: Fast 5-round knockout tournament for chaotic squad prompts.
  - **Squad Reflex Crown Check**: Reaction-time tracker with a per-member leaderboard.
- **Secret 7-Tap Admin Vault**: Hidden control panel unlocked only after tapping **7 different secret elements** across the page.

## Secret Admin Panel (7 Different Taps)

To unlock the **Secret Squad Control Vault**, tap these **7 different spots** on the page (in any order):

1. **Top-left Hexagon Crest** (`#secret-nav-crest`) in the sticky navbar
2. **Edition Stamp** (`#secret-hero-stamp` — `EDITION 06 // HALL OF FAME`) in the hero header
3. **Golden Crown** (`#secret-podium-crown`) sitting above the #1 member on the podium
4. **Compass Starburst Icon** (`#secret-roster-glyph`) next to *"Who Is Really Good At What?"*
5. **Center Axle Cap** (`#secret-wheel-hub`) in the middle of the *Who Gets Picked?* wheel
6. **Lightning Bolt Divider** (`#secret-vs-bolt`) between the two wheels
7. **Archive Build Seal** (`#secret-footer-seal` — `SQUAD SEAL // 06`) in the footer

*(Once you tap 3 or more targets, a tiny discreet 7-dot progress pill appears in the bottom-right corner.)*

Inside the vault you can:
- Secretly force anyone onto the #1 GOAT throne (with a custom decree)
- Undetectably rig the **Who** wheel, **Task** wheel, or **This vs That** wheel (with optional 1-spin auto-clear)
- Live-edit every member's stats, bio, superpowers, and kryptonite
- Trigger confetti, set a top decree banner, export/import JSON, or **Lock & Hide** the puzzle again.

## Running Locally

No build step required—just serve the static files:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.
