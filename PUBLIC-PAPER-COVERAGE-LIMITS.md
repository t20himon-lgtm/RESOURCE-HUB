# Public Cambridge past-paper coverage: scope and limits

- `subject-catalogue.csv` has 323 subject/code rows (322 distinct syllabus-code strings) in AS & A Level, IGCSE and O Level groups.
- The seed database contains 109 unique URLs, currently representing Mathematics 9709, Physics 9702, Chemistry 9701 and Computer Science 9618.
- A subject being listed does not mean every exam session, variant, component, question paper, insert, mark scheme or examiner report exists in the public catalogue.
- Cambridge's public site exposes a selection of past papers. Registered Cambridge schools have broader access through the password-protected School Support Hub.
- Cambridge says papers older than five years may not be available because of syllabus changes, relevance and copyright permissions.
- This project cannot access school-only materials without an authorized account, and it does not download or re-host copyrighted PDFs.
- Run `node tools/scan-all-cambridge.mjs` to produce an all-listed-subject session/file inventory, then `node tools/verify-pdf-links.mjs` to test discovered PDF URLs.
- These scripts only scan the provider-derived directory already bundled with this project. They do not discover retired or missing subjects absent from that directory.
