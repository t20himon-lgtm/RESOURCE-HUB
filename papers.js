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
