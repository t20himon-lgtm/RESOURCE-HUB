# Paper and subject coverage audit — 17 December 2026

## Scan scope

This report is based on the newly uploaded `RESOURCE-HUB-main (3).zip`, the project files, the public live website, and public Cambridge subject pages. It does not have access to the private Supabase table.

## What is already in the project

- Individual official Cambridge paper/resource seed: **109 unique URLs** across **4 A Level subjects**.
- Mathematics 9709: **43** records.
- Physics 9702: **23** records.
- Computer Science 9618: **20** records.
- Chemistry 9701: **23** records (added 17 Dec 2026: June 2024 papers, mark schemes, confidential instructions, examiner report, 2022 specimens).
- Existing PapaCambridge subject directory: **320 entries** across AS & A Level (114), IGCSE (148) and O Level (58).
- Distinct syllabus code strings in that directory (after splitting combined codes): **322**. Distinct codes without a matching individual-paper seed record: **319**. The CSV contains 323 subject-code rows because three catalogue entries combine multiple codes; 320 rows have no seed match.
- Directory entries explicitly flagged as “No Content Available”: **13** (AS & A Level 6, IGCSE 7, O Level 0).

One URL filename for Physics 9702 Paper 31 June 2024 includes “june-2023”; the PDF itself identifies the content as the May/June 2024 mark scheme, so the record is retained.

The full subject-by-subject list is in `subject-catalogue.csv`; `missing-subjects.csv` lists entries without a matching individual-paper seed record. “Listing available” means the directory has a subject listing; it does **not** guarantee that every year or PDF exists.

## Additions in this build

1. Kept the 17 previously added official 9709 2027 specimen links (missing Paper 1 mark scheme/printed answer booklet, plus question paper, mark scheme and printed answer booklet for Papers 2–6). The official Cambridge 9709 page lists these materials.
2. Added direct official Cambridge subject-resource links inside the subject flow for 14 commonly used A Level codes (9700, 9701, 9708, 9609, 9706, 8021, 9093, 9696, 9990, 9699, 9626, 9709, 9702 and 9618). Other catalogue entries fall back to their official Cambridge qualification subject directory. The 14 specific links are subject past-paper pages, not fabricated paper records.
3. Added CSV catalogue exports for all listed CAIE subjects/codes and a missing-seed report.
4. Moved coverage scripts into `tools/`, corrected their paths, and made the subject scan check robots.txt before requesting listing pages.

## Important distinction

The portal already lists subjects beyond the three seeded subjects. Those entries are not absent from the site; what is absent is a matching row in `papers-seed.csv` / the official-link seed database. The site loads year/session/file lists from a third-party catalogue at runtime and links to that provider's viewer/download pages. This build does not copy or re-host those PDFs, and it does not import third-party URLs into the official-only Supabase `papers` table.

Cambridge states that its public subject pages expose only a selection of papers and that registered schools can access a wider range through the password-protected School Support Hub. Consequently, a complete all-years archive cannot be assembled from public Cambridge pages alone.

## Useful official sources

- Cambridge Resource Centre: https://www.cambridgeinternational.org/resource-centre/
- Cambridge 9709 Mathematics past papers: https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-international-as-and-a-level-mathematics-9709/past-papers/
- Cambridge 9702 Physics past papers: https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-international-as-and-a-level-physics-9702/past-papers/
- Cambridge 9618 Computer Science past papers: https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-international-as-and-a-level-computer-science-9618/past-papers/
- Cambridge School Support Hub access explanation: https://help.cambridgeinternational.org/hc/en-gb/articles/28741756812690-Where-can-we-find-more-resources-for-this-syllabus

## Commands

- `node tools/audit-seed.mjs` — regenerate the subject catalogue and missing-seed CSVs.
- `node tools/check-cambridge.mjs 9709` — check one code's third-party sessions.
- `node tools/check-cambridge.mjs alevel` — scan the AS & A Level directory slowly.
- `node tools/coverage.mjs 9709 9702 9618` — write session-level coverage CSVs.

The network scanners use a two-second delay and respect robots.txt. Use them only if the source site permits automated access.

## Live database limitation

No Supabase export was provided. The scan therefore cannot tell which seed URLs are already in the live database or verify live row counts. The admin CSV importer should skip duplicate URLs. Import `papers-seed.csv` only after reviewing it.

## Expanded all-subject scan tooling

The project now includes `tools/scan-all-cambridge.mjs` to inspect every subject/session listed in the bundled 323-row directory and export discovered PDF links, plus `tools/verify-pdf-links.mjs` to check resulting URLs with HEAD / small Range requests. These scripts were added and syntax/build checked, but a live network scan could not be completed in this build environment (DNS resolution for the listing host failed). Therefore no claim is made that all listed PDFs have been discovered or validated. Run the scripts from a network that can reach the source and where automated access is allowed.

The 323-row catalogue represents only the provider-derived AS & A Level, IGCSE and O Level lists included in this project. It is not proof that every Cambridge programme, historical syllabus, or retired qualification is represented. Primary and Lower Secondary are not currently covered by this subject catalogue.

## Copyright and availability boundary

Cambridge says public pages expose a limited selection; broader past-paper resources are available to registered Cambridge schools through the password-protected School Support Hub. Cambridge also explains that some papers older than five years may not be available due to syllabus relevance and copyright permissions. This project links to lawful public sources and records availability; it does not scrape authenticated school resources or bundle/re-host PDFs.
