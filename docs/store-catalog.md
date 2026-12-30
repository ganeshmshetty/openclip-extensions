# Store catalog schema (`store/`)

`scripts/build-store.mjs` turns the extension repository into the static artifacts the
OpenClip app reads from GitHub Pages, replacing the website API for the in-app store.
The generated `store/` directory is a build output (gitignored, deployed as a Pages
artifact in CI).

```
store/
  catalog.json                 lean index: one entry per published extension
  details/<lowercased id>.json per-extension detail document
```

Run locally from the repository root:

```bash
node scripts/build-store.mjs
```

Use `--out <dir>` to write somewhere other than `store/`.

## `store/catalog.json`

```jsonc
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-30T05:48:19Z",   // ISO 8601 UTC, seconds precision
  "featured": ["com.openclip.qrcode", "..."],
  "extensions": [
    {
      "id": "com.openclip.qrcode",
      "name": "QR Code",
      "description": "Generate a QR code from text or URL ...",
      "author": "OpenClip Team",
      "version": "1.0.1",
      "minOpenClipVersion": "1.13.0",
      "icon": "icon.svg",
      "iconURL": "https://cdn.jsdelivr.net/gh/ganeshmshetty/openclip-extensions@main/published/icons/com.openclip.qrcode.svg",
      "downloadCount": 798,
      "downloadURL": "https://github.com/ganeshmshetty/openclip-extensions/releases/download/com.openclip.qrcode@1.0.1/QRCode.openclipext.zip",
      "sha256": "c3b9997798371bae4c5cbb7e5d39b0b10b7b169c7005ffd4f1aa1b71542d49c1",
      "sizeBytes": 15362,
      "publishedAt": "2026-12-23T19:36:24+05:30",
      "addedAt": "2026-09-27T10:45:34+05:30",
      "keywords": ["qr", "qrcode", "barcode", "..."],
      "details": "details/com.openclip.qrcode.json"
    }
  ]
}
```

`extensions` preserves the order of `published/catalog.json`; `featured` preserves the
order of `published/featured.json`. `details` is a path relative to the `store/` root
(the app resolves it against the URL that served `catalog.json`).

### Field sources and merge rules

| Field | Source / rule |
| :--- | :--- |
| `id`, `name`, `description`, `author`, `version`, `icon`, `iconURL`, `publishedAt`, `addedAt`, `downloadURL` | Existing fields from `published/catalog.json` (the build workflow's release conventions are kept as-is). `version` and the release tag/asset in `downloadURL` must match the raw manifest and the published zip, or generation fails. |
| `minOpenClipVersion` | Raw manifest `minOpenClipVersion`, falling back to catalog's value, then `"1.0.0"` (same default as the website sync). |
| `downloadCount` | `max(published/extension-stats.json downloads[id], catalog downloadCount)`; stats lookup is exact id then lowercased id, matching `mergeCatalog` in `web/src/lib/extensions.ts`. |
| `keywords` | Raw manifest `keywords` array (`[]` when absent), matching the website sync. |
| `featured` | Valid non-empty strings from `published/featured.json`, trimmed. |
| `sha256`, `sizeBytes` | SHA-256 hex digest and byte size of `published/<Pkg>.openclipext.zip` (the actual released zip matching `downloadURL`). |
| `details` | `details/<lowercased id>.json`. |

The generator never invents or rewrites release tags. If
`published/catalog.json` is stale relative to a raw manifest (version or
identifier mismatch), generation fails with an actionable error instead of
emitting a store whose metadata disagrees with the released zip. The build
workflow regenerates `published/catalog.json` from `raw/` before running the
generator, so in CI the two stay in lockstep.

## `store/details/<id>.json`

```jsonc
{
  "schemaVersion": 1,
  "id": "com.openclip.qrcode",
  "name": "QR Code",
  "description": "Generate a QR code from text or URL ...",
  "author": "OpenClip Team",
  "version": "1.0.1",
  "minOpenClipVersion": "1.13.0",
  "actionType": "JavaScript",
  "sourceURL": "https://github.com/ganeshmshetty/openclip-extensions/tree/main/raw/QRCode.openclipext",
  "hasAuthoredReadme": true,
  "readmeMarkdown": "# QR Code\n...",
  "options": [
    {
      "identifier": "format",
      "label": "Format",
      "type": "multiple",
      "default": "png",
      "values": ["png", "svg"],
      "description": ""
    }
  ],
  "requirements": { "requiresSelection": true },
  "subActions": [],
  "files": ["README.md", "icon.svg", "locales/en.json", "main.js", "openclip.json"]
}
```

Derivation mirrors `web/scripts/sync-extensions.ts`:

- **Localized text**: `resolveText` resolves `locales/en.json` `%key%` tokens, inline
  localized dictionaries (preferring `en`, then the first non-blank string), and trims.
- **`actionType`**: the same `determineActionType` mapping (`JavaScript`, `Shell Script`,
  `AppleScript`, `URL Template`, `Keypress Simulation`, `macOS Shortcut`, `Action Group`,
  `macOS Service`, fallback capitalized type / `Native Action`).
- **`options`**: `manifest.options`, with localized labels resolved to English; shape
  `identifier`, `label`, `type`, `default`, `values`, `description`. `choices` labels
  become `values` labels like the website sync; absent optional keys are omitted by
  JSON serialization (`description` is always present as a string).
- **`requirements`**: `manifest.requirements || manifest.action?.requirements`; omitted
  when absent (same as the website's synced JSON).
- **`subActions`**: group `action.subActions` or `actions[]` entries mapped to
  `{ id, title, type, icon }` exactly as the website sync does.
- **`readmeMarkdown` / `hasAuthoredReadme`**: authored `raw/<Pkg>/README.md` (trimmed);
  when missing or blank, `""` / `false` (no synthesized fallback).
- **`files`**: sorted relative file paths inside `published/<Pkg>.openclipext.zip`
  (package root directory stripped; directory entries ignored).

## Validation and failure behavior

Before writing anything, `build-store.mjs` validates the complete input set:

- Tracked raw manifests (`git ls-files -- raw`, `raw/*.openclip.json`) are the package
  set; ids must be lowercase and unique.
- Every tracked raw package must exist in `published/catalog.json` and vice versa.
- Each catalog entry must have all required fields, a matching manifest
  identifier/version, a `downloadURL` pointing at `<id>@<version>/<Pkg>.openclipext.zip`,
  a published zip whose embedded manifest matches the id and version, and a generated
  icon at `published/icons/<id>.svg`.
- `published/extension-stats.json` and `published/featured.json` must exist and be valid.

Any missing input or mismatch fails with a clear `[build-store] ✗ ...` error and a
non-zero exit code. Output is written to a temporary directory and swapped into place
only after all validation succeeds, so a failed run never leaves a partial `store/`.

## Workflows and GitHub Pages

- **`build-extensions.yml`** runs on pushes touching `raw/**`,
  `published/featured.json`, `published/extension-stats.json`, `scripts/build-store.mjs`,
  or the workflow itself; it builds/publishes releases and zips, regenerates icons and
  `published/catalog.json`, runs `scripts/build-store.mjs`, uploads `store/` with
  `actions/upload-pages-artifact`, and deploys with `actions/deploy-pages`.
- **`update-stats.yml`** updates `published/extension-stats.json` (and catalog counts)
  nightly, then runs the same generator and deploys the store, so download counts on
  Pages stay fresh.
- Both deploy jobs share the job-level concurrency group `extensions-store-pages`
  (`cancel-in-progress: false`) so nightly stats deploys and build deploys serialize.

Repository owner setup (one-time): enable **Settings → Pages → Build and deployment →
Source: GitHub Actions**. The deploy jobs request `pages: write` and `id-token: write`
and use the `github-pages` environment. `store/` is intentionally not committed.
