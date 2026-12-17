(() => {
  // Official public PDFs on cambridgeinternational.org. [paper, question paper ID, mark scheme ID]
  const base = "https://www.cambridgeinternational.org/Images/";
  const sets = [
    { title: "Mathematics 9709, June 2024", open: true, rows: [
      [11,567744,567738],[21,567745,567739],[31,567746,567740],[41,673793,673787],[51,673795,673789],[61,673797,673791]] },
    { title: "Computer Science 9618, June 2024", rows: [
      [11,673628,673620],[21,673630,673622,673618],[31,673637,673624],[41,673639,673626]] }
  ];
  const link = (id, kind, n, label) =>
    `<a class="paper-pdf" href="${base}${id}-june-2024-${kind}-${n}.pdf" target="_blank" rel="noopener noreferrer">${label}</a>`;
  document.querySelector("#directPapers").innerHTML = "<h2>Open a paper</h2>" + sets.map(s =>
    `<details${s.open ? " open" : ""}><summary>${s.title}</summary>` + s.rows.map(([n, qp, ms, insert]) =>
      `<div class="pdf-row"><b>Paper ${n}</b>` +
      link(qp, "question-paper", n, "Question paper") + link(ms, "mark-scheme-paper", n, "Mark scheme") +
      (insert ? link(insert, "insert-paper", n, "Insert") : "") + "</div>").join("") + "</details>").join("");
})();

(() => {
  // Past paper area tabs: one view at a time, using the existing blocks.
  const page = document.querySelector("#page-papers"), bar = page && page.querySelector(".hub-tabs");
  if (!bar) return;
  const views = {
    caie: ".papa-dir", boards: ".hub-sources, .hub-subjects, .pb-browse",
    search: "#paperDb > :not(.pb-browse)",
    official: "#directPapers, :scope > .filter-panel, :scope > .library-meta, #paperGrid, .seo-copy, :scope > .notice"
  };
  const show = tab => {
    for (const [k, sel] of Object.entries(views)) page.querySelectorAll(sel).forEach(el => el.classList.toggle("tab-off", k !== tab));
    page.querySelector("#paperDb").classList.toggle("tab-off", tab !== "boards" && tab !== "search");
    bar.querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
  };
  bar.addEventListener("click", e => { const b = e.target.closest("button"); if (b) show(b.dataset.tab); });
  show("caie");
})();

(() => {
  // Subject lists for UK boards. Each subject searches the board's own website.
  const D = {
    AQA: ["aqa.org.uk", {
      "GCSE": "Art and Design 8201|Biology 8461|Business 8132|Chemistry 8462|Chinese 8673|Citizenship Studies 8100|Combined Science Synergy 8465|Combined Science Trilogy 8464|Computer Science 8525|Dance 8236|Design and Technology 8552|Drama 8261|Economics 8136|Engineering 8852|English Language 8700|English Literature 8702|Food Preparation and Nutrition 8585|French 8658|Geography 8035|German 8668|History 8145|Italian 8633|Mathematics 8300|Media Studies 8572|Music 8271|Physical Education 8582|Physics 8463|Polish 8688|Psychology 8182|Religious Studies A 8062|Religious Studies B 8063|Sociology 8192|Spanish 8698|Statistics 8382",
      "AS": "Accounting 7126|Biology 7401|Business 7131|Chemistry 7404|Computer Science 7516|Economics 7135|English Language 7701|English Literature A 7711|English Literature B 7716|French 7651|Geography 7036|German 7661|History 7041|Mathematics 7356|Further Mathematics 7366|Physics 7407|Psychology 7181|Sociology 7191|Spanish 7691",
      "A Level": "Accounting 7127|Art and Design 7201|Bengali 7637|Biology 7402|Business 7132|Chemistry 7405|Computer Science 7517|Dance 7237|Design and Technology 7552|Drama and Theatre 7262|Economics 7136|English Language 7702|English Language and Literature 7707|English Literature A 7712|English Literature B 7717|Environmental Science 7447|French 7652|Geography 7037|German 7662|History 7042|Law 7162|Mathematics 7357|Further Mathematics 7367|Media Studies 7572|Music 7272|Philosophy 7172|Physical Education 7582|Physics 7408|Politics 7152|Psychology 7182|Religious Studies 7062|Sociology 7192|Spanish 7692" }],
    OCR: ["ocr.org.uk", {
      "GCSE": "Ancient History|Biology A|Biology B|Business|Chemistry A|Chemistry B|Citizenship Studies|Classical Civilisation|Computer Science|Design and Technology|Drama|Economics|English Language|English Literature|Food Preparation and Nutrition|Geography A|Geography B|History A|History B|Latin|Mathematics|Media Studies|Music|Physical Education|Physics A|Physics B|Psychology|Religious Studies",
      "AS and A Level": "Ancient History|Art and Design|Biology A|Biology B|Business|Chemistry A|Chemistry B|Classical Civilisation|Classical Greek|Computer Science|Drama and Theatre|Economics|English Language|English Literature|Geography|Geology|History A|Latin|Law|Mathematics A|Further Mathematics A|Media Studies|Music|Physical Education|Physics A|Physics B|Psychology|Religious Studies|Sociology" }],
    "Pearson Edexcel": ["qualifications.pearson.com", {
      "GCSE": "Art and Design|Astronomy|Biology|Business|Chemistry|Citizenship Studies|Combined Science|Computer Science|Design and Technology|Drama|English Language|English Literature|French|Geography A|Geography B|German|History|Mathematics|Music|Physical Education|Physics|Psychology|Religious Studies A|Religious Studies B|Spanish|Statistics",
      "AS and A Level": "Art and Design|Biology A|Biology B|Business|Chemistry|Design and Technology|Drama and Theatre|Economics A|Economics B|English Language|English Language and Literature|English Literature|French|Geography|German|History|History of Art|Mathematics|Further Mathematics|Music|Physical Education|Physics|Politics|Psychology|Religious Studies|Spanish|Statistics" }]
  };
  const before = document.querySelector("#page-papers .pb-browse"), top = document.querySelector("#paperDb");
  if (!before || !top) return;
  const box = document.createElement("section");
  box.className = "hub-subjects";
  box.innerHTML = `<h2>UK board subjects</h2><p class="muted">Pick a subject to search that board's own website for its past papers.</p>
    <div class="filters"><select aria-label="Board"></select><select aria-label="Qualification"></select><input type="search" aria-label="Search subjects" placeholder="Subject or code"></div><div class="pc-grid"></div>`;
  top.before(box);
  const [board, level] = box.querySelectorAll("select"), q = box.querySelector("input"), grid = box.querySelector(".pc-grid");
  const opts = list => list.map(v => `<option>${v}</option>`).join("");
  const draw = () => {
    const site = D[board.value][0], term = q.value.trim().toLowerCase();
    const rows = D[board.value][1][level.value].split("|").filter(s => s.toLowerCase().includes(term));
    grid.innerHTML = rows.map(s => `<a class="pc-link" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(`site:${site} ${level.value} ${s} past papers`)}"><b>${s}</b></a>`).join("") || `<p class="muted">No subject matches.</p>`;
  };
  const levels = () => { level.innerHTML = opts(Object.keys(D[board.value][1])); draw(); };
  board.innerHTML = opts(Object.keys(D));
  board.addEventListener("change", levels); level.addEventListener("change", draw); q.addEventListener("input", draw);
  levels();
  document.querySelector('#page-papers .hub-tabs [data-tab="caie"]')?.click();
})();

document.querySelector("#directPapers")?.insertAdjacentHTML("beforeend", `<details><summary>Computer Science 9618, more official files (specimen 2021, June 2024)</summary><div class="pdf-row"><a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751210-2021-specimen-paper-1.pdf" target="_blank" rel="noopener noreferrer">Specimen Paper 1</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751338-2021-specimen-mark-scheme-paper-1.pdf" target="_blank" rel="noopener noreferrer">Specimen Mark Scheme Paper 1</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751211-2021-specimen-paper-2.pdf" target="_blank" rel="noopener noreferrer">Specimen Paper 2</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751339-2021-specimen-mark-scheme-paper-2.pdf" target="_blank" rel="noopener noreferrer">Specimen Mark Scheme Paper 2</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751215-2021-specimen-paper-3.pdf" target="_blank" rel="noopener noreferrer">Specimen Paper 3</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751340-2021-specimen-mark-scheme-paper-3.pdf" target="_blank" rel="noopener noreferrer">Specimen Mark Scheme Paper 3</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751216-2021-specimen-paper-4.zip" target="_blank" rel="noopener noreferrer">Specimen Paper 4</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751341-2021-specimen-mark-scheme-paper-4.pdf" target="_blank" rel="noopener noreferrer">Specimen Mark Scheme Paper 4</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/751343-2021-specimen-paper-2-insert.pdf" target="_blank" rel="noopener noreferrer">Specimen Paper 2 Insert</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/673617-june-2024-examiner-report.pdf" target="_blank" rel="noopener noreferrer">June 2024 Examiner Report</a> <a class="paper-pdf" href="https://www.cambridgeinternational.org/Images/673632-june-2024-support-file-paper-41.zip" target="_blank" rel="noopener noreferrer">June 2024 Support File Paper 41</a> </div></details>`);
