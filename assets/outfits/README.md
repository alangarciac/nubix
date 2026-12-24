# Outfit icons

- `nubix-outfits/` holds the full-size (1024px) masters, one PNG per key.
- The PNGs directly in this folder are the optimized 256px versions the site loads.
  They are generated, don't edit them by hand. After adding or replacing a master run:

  ```bash
  uv run scripts/optimize-outfits.py
  ```

  The script also balances their visual size (wide items like sunglasses are
  enlarged, bulky ones like the puffy coat are reduced) and centres each icon.

Keys: `abrigo-pesado`, `campera`, `buzo`, `remera`, `short`, `gorro-guantes`, `bufanda`,
`paraguas`, `impermeable`, `botas`, `lentes-sol`, `gorra`, `cortaviento`.

While a key has no image the site shows an emoji instead (see `js/outfit-assets.js`).
