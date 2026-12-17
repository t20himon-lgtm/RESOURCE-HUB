# PapaCambridge sync report — 17 December 2026

Compared the project's `papacambridge-data.js` against the live PapaCambridge CAIE index pages.

| Level | PapaCambridge (live) | In project before | Missing | Added |
|---|---|---|---|---|
| AS & A Level | 114 | 114 | 0 | 0 |
| IGCSE | 148 | 148 | 0 | 0 |
| O Level | 58 | 58 | 0 | 0 |
| Pre-U | 37 | 0 | 37 | 37 |
| **Total** | **357** | **320** | **37** | **37** |

Comparison was by page slug, in both directions (no extra or renamed entries in the project).

## Pre-U subjects added (37)
Art and Design 9837, Art History 9799, Biology 9790, Business and Management 9771, Chemistry 9791,
Classical Greek 9787, Classical Heritage 9786, Comparative Government and Politics 9770,
Drama and Theatre 9801, Economics 9772, English 9765, French 9779 (+ Short Course 1342),
Further Mathematics 9795 (+ Short Course 1348), Geography 9768, German 9780 (+ Short Course 1343),
Global Perspectives and Research 9766 and 9777, Global Perspectives Short Course (UK only) 1340,
History 9769, Italian 9783 (+ Short Course 1346), Latin 9788, Mandarin Chinese 9778 (+ Short Course 1341),
Mathematics 9794, Mathematics (Statistics with Pure Mathematics) Short Course 1347, Music 9800,
Philosophy and Theology 9774, Physics 9792, Psychology 9773, Russian 9782 (+ Short Course 1345),
Spanish 9781 (+ Short Course 1344).

## Notes
- Pre-U subject pages use the same layout as the other levels (year folders, then files), so the existing
  Worker `/api/papa` and `papa-parse.mjs` work unchanged; verified on Mathematics 9794.
- "No Content Available" flags on the live index: AS & A Level 6, IGCSE 7, Pre-U 0 (unchanged for existing levels).
- This sync covers the subject index. Individual years/PDFs are read live by the Worker, so they are always current.
- PapaCambridge slugs are kept exactly as published (including their typos, e.g. `afrikaan`, `perspesctives`).

## Second pass — papers and exam questions (17 Dec 2026)

**PapaCambridge session folders.** The site lists every folder a subject page has, so it already shows
yearly sessions (e.g. 9709: 2026 May-June, 2025 Oct-Nov, 2025 May-June ...) and extra folders such as
"Topical Past Papers" and "Topical Questions with Answers". Nothing needs to be added for these; they load live.

**Official Cambridge seed (`data/papers-seed.csv`).**
- Mathematics 9709: checked against Cambridge's public page — all 43 listed files already present. Nothing missing.
- Chemistry 9701: NOT previously seeded. Added all 23 files Cambridge publicly lists (June 2024 QP/MS for
  papers 11, 21, 31, 41, 51; Paper 31 confidential instructions; June 2024 examiner report; 2022 specimen
  papers 1-5, mark schemes and Paper 3 confidential instructions).
- Seed total: 86 -> 109 unique URLs, 3 -> 4 subjects.

**Not done.** Cambridge publishes only a selection per subject (older papers are on the School Support Hub),
so I did not seed the remaining ~300 subjects one by one. To extend: open the subject's official past-papers
page, then add rows to `data/papers-seed.csv` (same columns) and import via Admin > Import CSV.
