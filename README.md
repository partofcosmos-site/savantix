<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/partofcosmos-site/savantix/main/.github/banner-dark.svg?v=2">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/partofcosmos-site/savantix/main/.github/banner-light.svg?v=2">
  <img alt="savantix: Offline-first study tracker, attendance calculator, and focus timer." src="https://raw.githubusercontent.com/partofcosmos-site/savantix/main/.github/banner-light.svg?v=2" width="100%">
</picture>

# Savantix

Offline-first study tracker, attendance calculator, and focus timer for students.

Live app: [savantix.pages.dev](https://savantix.pages.dev)

Demo mode runs completely locally with no account needed. Signed-in accounts sync to isolated Cloudflare KV partitions.

## What it does
- **Dark / light theme**: Defaults to dark graphite (`#090a0c`) with `Alt+T` toggle.
- **Attendance tracker**: Tracks raw vs. effective attendance, shows how many classes you can safely skip at 75% or 60% thresholds, calculates recovery classes needed, and supports bulk date import, `.ics` export, and JSON backup.
- **Quick study log**: Parse one-line entries like `45m physics optics 15q 85%`, track daily goals, and view a 52-week heatmap.
- **Focus timer**: Pomodoro and Flowmodoro modes with earned breaks, ambient audio, and partial session logging.
- **Stats & journal**: 7-day rolling comparison, subject breakdown, CSV/JSON export, Markdown journal export, and an optional KaTeX STEM helper via Cloudflare Workers AI.
- **Sync**: Cloudflare KV sync (`/api/sync`) with deletion tombstones so edits stay consistent across phone and desktop.

## Run locally
```bash
npm install
npm run dev
npm run build
```
