# Add an icon to the kit

For an icon that only you need, [import it](kit.md#your-own-icons). For one that everybody should have:

1. Check that its terms let us include it: [the sources we can use](../../kit/licences.md). Unclear means no.
2. Put the SVG in `kit/packs/<pack>/` and add its entry to `pack.json`, with its source and its licence. [Every field](../../kit/README.md).
3. Add a line with what people type to `crates/horizon-core/src/kit/searches.txt`.
4. Run `pnpm kit:build`. It refuses an icon without a source or a licence, and writes `kit/preview.html`: look at your icon there.
5. Open a pull request with a picture of the preview.

A key that was shipped is never removed: old diagrams have it. The logo of a company is never changed, and is removed if its owner asks.
