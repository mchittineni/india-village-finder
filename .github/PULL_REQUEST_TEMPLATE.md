<!-- Thanks for contributing! Please fill this in so reviewers can move fast. -->

## What does this PR do?

<!-- A short summary of the change and the motivation. -->

Closes #<!-- issue number, if any -->

## Type of change

- [ ] 🐛 Bug fix
- [ ] ✨ Feature / enhancement
- [ ] 🗂️ Data / pipeline change
- [ ] 📝 Documentation
- [ ] 🧹 Refactor / chore

## Checklist

- [ ] `npm run check` passes locally (formatting, ESLint + Ruff, JS + Python tests)
- [ ] For UI changes, the browser tests pass: `npm run test:e2e`
- [ ] UI changes were made in **`scraper/web_template/`** (not the generated `*/web/` copies)
- [ ] New UI strings are in **all seven** languages in `i18n.js`, and new controls meet the
      accessibility floor (≥44 px tap target, visible focus, translated `aria-label`)
- [ ] I regenerated outputs if needed (`python scraper/pipeline.py --offline --no-verify`) or
      copied `scraper/web_template/` into every `<state>/web/`
- [ ] Docs updated where relevant (README / folder READMEs / `notes/` / CHANGELOG)
- [ ] My changes follow the project's data licence (GODL-India) and code licence (MIT)

## Screenshots / notes (for UI changes)

<!-- Drop before/after screenshots or a short description here. -->
