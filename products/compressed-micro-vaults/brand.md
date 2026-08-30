# PocketVault Brand System

## Feel

- Serious consumer finance, not a protocol console.
- Warm savings language paired with precise deployment and accounting status.
- Specific Solana/compression visuals: vault, receipt, Merkle tree, batch rail.
- Product surfaces should feel inspectable and launch-minded, not placeholder.

## Typography

- Interface: Geist/Inter/system sans.
- Display: Fraunces-style serif fallback via Georgia for hero and section heads.
- Roles: 12px metadata, 14px body and controls, 20px card titles, 40-72px hero.
- Weights: 600 controls, 800-900 headings and metrics.
- Line heights: tight display, 1.45 body. Letter spacing stays default.

## Colour

- Ink `#17343A`, ink soft `#31535A`, muted `#667085`.
- Paper `#F7F5EE`, paper deep `#EBE7D8`, surface `#FFFEFA`.
- Vault teal `#1B7F6B`, deep teal `#0D5F52`, mint `#EDF7F4`.
- Goal gold `#F4B740`, coral `#EF6F6C`, info blue `#2F6FED`.
- Semantic: success `#12805C`, warning `#B76E00`, danger `#C33A32`.

## Logo

- Wordmark plus compact safe-door icon.
- Small icon must read as safe/slot, not initials.
- Full-colour mark uses ink body, gold slot, teal support surfaces.

## UI Style

- Tailwind v4 tokens live in `src/app/styles.css`.
- shadcn-style local primitives live under `src/components/ui/`, but the styling is custom.
- Radius: 14px controls, 18px cards, 22px vault tiles, 34px large visual containers.
- Shadows are soft and sparse; borders carry most component structure.
- Motion: GSAP entrance and state-change transitions, disabled under reduced motion.

## Voice

- Use: "Create goal receipt", "Add", "Settle", "Withdraw", "deployment gated".
- Avoid: "moon", "free yield", "risk-free", "mainnet-ready" without proof.
- Errors should describe the blocked transition and next recovery step.
