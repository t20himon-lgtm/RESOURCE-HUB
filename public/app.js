const boards=[
 {id:"caie",name:"Cambridge International",short:"CAIE",desc:"IGCSE · O Level · AS & A Level",url:"https://www.cambridgeinternational.org/"},
 {id:"edexcel",name:"Pearson Edexcel",short:"PE",desc:"International GCSE · International A Level",url:"https://qualifications.pearson.com/"},
 {id:"oxfordaqa",name:"OxfordAQA",short:"OA",desc:"International GCSE · International A Level",url:"https://www.oxfordaqa.com/"},
 {id:"ib",name:"International Baccalaureate",short:"IB",desc:"IB Diploma Programme",url:"https://www.ibo.org/"},
 {id:"ap",name:"College Board",short:"AP",desc:"Advanced Placement",url:"https://apcentral.collegeboard.org/"},
 {id:"uk",name:"UK examination boards",short:"UK",desc:"AQA · OCR · WJEC · CCEA",url:"https://www.aqa.org.uk/"}
];
const portals=[
 {board:"caie",name:"Cambridge International — Past papers and qualifications",desc:"Official subject and qualification information. Search the board portal for Mathematics 9709, Physics 9702, Computer Science 9618 and other syllabuses. Availability and access vary by syllabus and school.",subjects:"9709 9702 9618 9701 9700 9708 9231",levels:['IGCSE', 'O Level', 'AS Level', 'A Level'],types:['Question papers'],url:"https://www.cambridgeinternational.org/programmes-and-qualifications/"},
 {board:"caie",name:"Cambridge International — Syllabuses",desc:"Find current and archived syllabus information, subject codes and assessment structure for IGCSE, O Level, AS Level and A Level.",subjects:"9709 9702 9618 9701 9700 9708 9231",levels:['IGCSE', 'O Level', 'AS Level', 'A Level'],types:['Specimen papers', 'Grade thresholds'],url:"https://www.cambridgeinternational.org/programmes-and-qualifications/"},
 {board:"caie",name:"Cambridge School Support Hub",desc:"Authorised school-access portal for past papers, mark schemes and examiner reports where provided.",subjects:"9709 9702 9618 9701 9700 9708 9231",levels:['IGCSE', 'O Level', 'AS Level', 'A Level'],types:['Question papers', 'Mark schemes', 'Examiner reports'],url:"https://schoolsupporthub.cambridgeinternational.org/"},
 {board:"edexcel",name:"Pearson qualifications — Past papers",desc:"Official Pearson qualification pages and past-paper resources; some content is restricted.",levels:['IGCSE', 'AS Level', 'A Level'],types:['Question papers', 'Mark schemes', 'Examiner reports'],url:"https://qualifications.pearson.com/en/support/support-topics/exams/past-papers.html"},
 {board:"oxfordaqa",name:"OxfordAQA — Assessment resources",desc:"Official assessment and qualification resources for international qualifications.",levels:['IGCSE', 'AS Level', 'A Level'],types:['Question papers', 'Mark schemes'],url:"https://www.oxfordaqa.com/"},
 {board:"ib",name:"IB — Programme and assessment information",desc:"Official IB programme information. Publicly released past exam papers are limited; avoid unofficial redistributed copies.",levels:['IB Diploma'],types:['Specimen papers'],url:"https://www.ibo.org/programmes/diploma-programme/assessment-and-exams/"},
 {board:"ap",name:"AP Central — Past exam questions",desc:"Official AP free-response questions, scoring guidelines and sample responses.",levels:['AP'],types:['Question papers', 'Mark schemes'],url:"https://apcentral.collegeboard.org/courses/past-exam-questions"},
 {board:"uk",name:"AQA — Past papers and mark schemes",desc:"Official AQA past papers, mark schemes and examiner reports where available.",levels:['AS Level', 'A Level'],types:['Question papers', 'Mark schemes', 'Examiner reports'],url:"https://www.aqa.org.uk/find-past-papers-and-mark-schemes"},
 {board:"uk",name:"OCR — Past papers",desc:"Official OCR assessment materials and past papers.",levels:['AS Level', 'A Level'],types:['Question papers', 'Mark schemes'],url:"https://www.ocr.org.uk/qualifications/past-paper-finder/"},
 {board:"uk",name:"WJEC — Past papers",desc:"Official WJEC examination resources and past papers.",levels:['AS Level', 'A Level'],types:['Question papers', 'Mark schemes'],url:"https://www.wjec.co.uk/home/past-papers/"},
 {board:"uk",name:"CCEA — Qualifications",desc:"Official CCEA qualification and assessment resources.",levels:['AS Level', 'A Level'],types:['Specimen papers', 'Question papers'],url:"https://ccea.org.uk/"}
];
const subjects=["Accounting","Biology","Business","Chemistry","Computer Science","Economics","English Language","English Literature","Further Mathematics","Geography","History","Law","Mathematics","Physics","Psychology","Sociology"];
const $=s=>document.querySelector(s);
const store={get(k){try{const v=JSON.parse(localStorage.getItem("levelup_"+k));return Array.isArray(v)?v:[]}catch{return []}},set(k,v){try{localStorage.setItem("levelup_"+k,JSON.stringify(v));return true}catch{toast("Could not save in this browser");return false}}};
let toastTimer;
function toast(t){const el=$("#toast");el.textContent=t;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600)}
const titles={dashboard:"Overview",papers:"Past papers",resources:"Resources",planner:"Study planner",calculator:"Grade calculator",submit:"Submit resource",admin:"Admin review"};
function showPage(p){if(!Object.hasOwn(titles,p))p="dashboard";document.querySelectorAll(".page").forEach(x=>x.classList.toggle("active-page",x.id==="page-"+p));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===p));$("#crumbName").textContent=titles[p];$("#sidebar").classList.remove("open");window.scrollTo(0,0)}
document.addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(b)location.hash=b.dataset.page});
window.addEventListener("hashchange",()=>showPage(location.hash.slice(1)));
showPage(location.hash.slice(1));
$("#menuBtn").onclick=()=>$("#sidebar").classList.toggle("open");
$("#boardCards").innerHTML=boards.map((b,i)=>`<a class="board-card ${i===0?"primary-board":""}" href="${b.url}" target="_blank" rel="noopener noreferrer"><div class="board-logo">${b.short}</div><div><b>${b.name}</b><small>${b.desc}</small></div><span class="board-arrow">↗</span></a>`).join("");
$("#boardFilter").innerHTML+=[...boards].map(b=>`<option value="${b.id}">${b.name}</option>`).join("");
$("#subBoard").innerHTML=boards.map(b=>`<option value="${b.id}">${b.name}</option>`).join("");
const subjectFilter=$("#subjectFilter");
subjectFilter.innerHTML += subjects.map(x=>`<option>${x}</option>`).join("");
function renderPapers(){
 const words=$("#paperSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean),board=$("#boardFilter").value,level=$("#levelFilter").value,subject=subjectFilter.value,type=$("#typeFilter").value;
 // Every portal covers many subjects, so a subject never hides a portal; it only adds a hint.
 const data=portals.filter(p=>{
  const b=boards.find(x=>x.id===p.board);
  const hay=`${p.name} ${p.desc} ${b.name} ${b.short} ${p.subjects?subjects.join(" ")+" "+p.subjects:""} ${p.levels.join(" ")} ${p.types.join(" ")}`.toLowerCase();
  return (board==="all"||p.board===board)&&(level==="all"||p.levels.includes(level))&&(type==="all"||p.types.includes(type))&&words.every(w=>hay.includes(w));
 });
 data.sort((a,b)=>(b.board==="caie")-(a.board==="caie"));
 const hint=subject==="all"?"":` · search for ${subject} inside the portal`;
 $("#resultCount").textContent=`${data.length} official resource ${data.length===1?"portal matches":"portals match"} your filters${hint}`;
 $("#paperGrid").innerHTML=data.length?data.map(p=>`<article class="paper-card"><div class="paper-icon" aria-hidden="true">▤</div><div><div class="paper-meta">${boards.find(b=>b.id===p.board).short} · OFFICIAL SOURCE PORTAL</div><h3>${p.name}</h3><p>${p.desc}</p><a href="${p.url}" target="_blank" rel="noopener noreferrer">Open official resource portal ↗</a></div></article>`).join(""):`<div class="empty">No official portals match these filters. Try a broader search or clear your filters.</div>`;
}
["paperSearch","boardFilter","levelFilter","subjectFilter","typeFilter"].forEach(id=>$("#"+id).addEventListener(id==="paperSearch"?"input":"change",renderPapers));
$("#clearPaperFilters").addEventListener("click",()=>{$("#paperSearch").value="";["boardFilter","levelFilter","subjectFilter","typeFilter"].forEach(id=>$("#"+id).value="all");renderPapers()});
$(".nav-count").textContent=portals.length;
renderPapers();
$("#taskSubject").innerHTML=[...subjects,"Other"].map(x=>`<option>${x}</option>`).join("");
function tasks(){let a=store.get("tasks");$("#taskSummary").textContent=`${a.filter(x=>!x.done).length} remaining · ${a.length} total`;$("#taskList").innerHTML=a.length?a.map((t,i)=>`<div class="task-row ${t.done?"done":""}"><input type="checkbox" aria-label="Mark task done" data-task="${i}" ${t.done?"checked":""}><div><b>${esc(t.title)}</b><small>${esc(t.subject)} ${t.date?"· "+esc(t.date):""}</small></div><button class="delete-btn" aria-label="Delete task" data-delete="${i}">✕</button></div>`).join(""):`<div class="empty">No tasks yet. Add your first study session above.</div>`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("#taskForm").onsubmit=e=>{e.preventDefault();const title=$("#taskInput").value.trim();if(!title){toast("Enter a task name");return}let a=store.get("tasks");a.push({title,subject:$("#taskSubject").value,date:$("#taskDate").value,done:false});if(!store.set("tasks",a))return;e.target.reset();tasks();toast("Study task added")};
$("#taskList").onclick=e=>{if(e.target.dataset.delete!==undefined){let a=store.get("tasks");a.splice(+e.target.dataset.delete,1);store.set("tasks",a);tasks()}};
$("#taskList").onchange=e=>{if(e.target.dataset.task!==undefined){let a=store.get("tasks");a[+e.target.dataset.task].done=e.target.checked;store.set("tasks",a);tasks()}};tasks();
$("#addComponent").onclick=()=>{const d=document.createElement("div");d.className="component-row";d.innerHTML='<input aria-label="Component name" placeholder="Component name"><input type="number" min="0" step="any" aria-label="Your mark" placeholder="Your mark" class="got"><input type="number" min="1" step="any" aria-label="Maximum mark" placeholder="Max mark" class="max"><input type="number" min="0" max="100" step="any" aria-label="Weight percent" placeholder="Weight %" class="weight"><button type="button" class="delete-btn" aria-label="Remove component">✕</button>';$("#components").append(d)};
$("#components").onclick=e=>{if(!e.target.classList.contains("delete-btn"))return;if(document.querySelectorAll(".component-row").length>1)e.target.closest(".component-row").remove();else toast("Keep at least one component")};
$("#calculate").onclick=()=>{
 const rows=[...document.querySelectorAll(".component-row")].map(r=>({g:r.querySelector(".got").value,m:r.querySelector(".max").value,w:r.querySelector(".weight").value}));
 if(rows.some(r=>r.g===""||r.m===""||+r.m<=0||+r.g<0||+r.g>+r.m)){toast("Check all component marks and maximum marks");return}
 const weighted=rows.some(r=>r.w!=="");
 if(weighted&&(rows.some(r=>r.w===""||+r.w<0)||Math.abs(rows.reduce((t,r)=>t+ +r.w,0)-100)>0.01)){toast("Weights must be filled in for every component and add up to 100");return}
 const got=rows.reduce((t,r)=>t+ +r.g,0),max=rows.reduce((t,r)=>t+ +r.m,0);
 const pct=weighted?rows.reduce((t,r)=>t+r.g/r.m*r.w,0):got/max*100;
 $("#calcResult").innerHTML=`<small>${weighted?"WEIGHTED":"OVERALL"} PERCENTAGE</small><strong>${pct.toFixed(2)}%</strong><span>${got} marks achieved out of ${max}. This is a percentage only, not an official grade.</span>`};
function safeUrl(u){try{const x=new URL(u);return x.protocol==="http:"||x.protocol==="https:"?x.href:""}catch{return ""}}
let currentUser = null, currentRole = "member", adminBusy = false;
const dbClient = () => window.levelupDb || null;
// auth.js loads the profile once and announces it; no second Supabase query is needed here.
function applyAuth({ user, profile, profileError }) {
  currentUser = user || null;
  currentRole = user && profile?.role === "admin" ? "admin" : "member";
  const panel = $("#adminContent");
  if (panel) panel.hidden = currentRole !== "admin";
  const status = $("#adminAccessStatus");
  if (status) status.textContent = !user ? "Sign in with an administrator account to access moderation." :
    currentRole === "admin" ? "Administrator access verified." :
    profileError ? `Your role could not be verified: ${profileError}` :
    "Your account has Member access. Moderation is restricted to administrators.";
  renderAdmin();
}
window.addEventListener("levelup-auth", e => applyAuth(e.detail));

$("#submissionForm").onsubmit = async e => {
  e.preventDefault();
  const client = dbClient(), title=$("#subTitle").value.trim(), subject=$("#subSubject").value.trim(),
    url=safeUrl($("#subUrl").value.trim()), user=currentUser;
  if (!client || !user) { toast("Sign in before submitting a resource."); $("#accountBtn")?.click(); return; }
  if (title.length < 3 || !subject) { toast("Enter a title (3+ characters) and a subject"); return; }
  if (!url) { toast("Use a valid http:// or https:// link"); return; }
  const submit = e.target.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const { error } = await client.from("resources").insert({
      submitted_by:user.id, title, board:$("#subBoard").value, qualification:$("#subLevel").value,
      subject, resource_type:$("#subType").value, url,
      description:$("#subDescription").value.trim() || null, status:"pending"
    });
    if (error) throw error;
    e.target.reset(); toast("Resource submitted for admin review.");
    await renderAdmin();
  } catch (err) { toast(err.message || "Could not submit resource. Please try again."); }
  finally { if (submit) submit.disabled = false; }
};

async function renderAdmin() {
  const client = dbClient();
  if (!client) {
    if ($("#approvedList")) $("#approvedList").innerHTML='<div class="empty">Community resources are unavailable until Supabase is configured.</div>';
    if ($("#reviewList")) $("#reviewList").innerHTML='<div class="empty">Sign in as an administrator to review submissions.</div>';
    return;
  }
  try {
    const {data:approved,error:approvedError}=await client.from("resources")
      .select("id,title,board,qualification,subject,resource_type,url,description,status,created_at")
      .eq("status","approved").order("created_at",{ascending:false}).limit(100);
    if(approvedError) throw approvedError;
    const publicRows=approved||[];
    if($("#approvedList")) $("#approvedList").innerHTML=publicRows.length?publicRows.map(x=>`
      <div class="review-item"><div class="review-info"><b>${esc(x.title)}</b><p>${esc(x.subject)} · ${esc(x.qualification)} · ${esc(x.resource_type)}</p>${x.description?`<p>${esc(x.description)}</p>`:""}</div>
      <a class="inline-link" href="${esc(safeUrl(x.url)||"#")}" target="_blank" rel="noopener noreferrer">Open ↗</a></div>`).join(""):'<div class="empty">No approved contributions yet.</div>';
  } catch(err) {
    if($("#approvedList")) $("#approvedList").innerHTML=`<div class="empty">Could not load approved resources: ${esc(err.message)}</div>`;
  }
  if (!currentUser || currentRole !== "admin") {
    if ($("#reviewList")) $("#reviewList").innerHTML='<div class="empty">Sign in with an administrator account to review pending submissions.</div>';
    if ($(".pending-dot")) $(".pending-dot").hidden=true;
    return;
  }
  if (adminBusy) return;
  adminBusy = true;
  try {
    const { data, error } = await client.from("resources")
      .select("id,title,board,qualification,subject,resource_type,url,description,status,created_at,submitted_by")
      .order("created_at", {ascending:false}).limit(200);
    if (error) throw error;
    const rows = data || [];
    ["pending","approved","rejected"].forEach(status => {
      const el=$("#"+status+"Count"); if(el) el.textContent=rows.filter(x=>x.status===status).length;
    });
    const pending=rows.filter(x=>x.status==="pending");
    if ($(".pending-dot")) $(".pending-dot").hidden=!pending.length;
    $("#reviewList").innerHTML = pending.length ? pending.map(x=>`
      <div class="review-item">
        <div class="review-info"><b>${esc(x.title)}</b>
          <p>${esc(x.subject)} · ${esc(x.qualification)} · ${esc(boards.find(b=>b.id===x.board)?.name||x.board)} · ${esc(x.resource_type)}</p>
          <a href="${esc(safeUrl(x.url)||"#")}" target="_blank" rel="noopener noreferrer" style="color:#b8a9ff;font-size:12px">Inspect submitted link ↗</a>
          ${x.description?`<p>${esc(x.description)}</p>`:""}
        </div>
        <div class="review-actions">
          <button class="approve" data-review="${esc(x.id)}" data-status="approved">Approve</button>
          <button class="reject" data-review="${esc(x.id)}" data-status="rejected">Reject</button>
        </div>
      </div>`).join("") : '<div class="empty">No pending submissions.</div>';
  } catch (err) {
    $("#reviewList").innerHTML=`<div class="empty">Could not load moderation queue: ${esc(err.message)}</div>`;
  } finally { adminBusy=false; }
}
$("#reviewList").addEventListener("click", async e => {
  const button=e.target.closest("button[data-review][data-status]");
  if (!button || currentRole!=="admin" || !currentUser) return;
  const id=button.dataset.review, status=button.dataset.status;
  if (!["approved","rejected"].includes(status)) return;
  button.disabled=true;
  try {
    const { error }=await dbClient().from("resources").update({
      status, reviewed_by:currentUser.id, reviewed_at:new Date().toISOString()
    }).eq("id",id).eq("status","pending");
    if(error) throw error;
    toast(`Submission ${status}.`); await renderAdmin();
  } catch(err) { toast(err.message||"Moderation update failed."); button.disabled=false; }
});
