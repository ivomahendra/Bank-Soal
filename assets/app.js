import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "../config.js";
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=id=>document.getElementById(id);
const S={user:null,member:null,role:null,grades:[],subjects:[],classes:[],students:[],questions:[],sets:[],assignments:[],attempts:[],studentData:null,activeAttempt:null,answers:{},timer:null,saveTimers:{},saveChains:{}};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const idEmail=id=>`student.${String(id).trim().toLowerCase()}@students.banksoal.invalid`;
const toast=m=>{const e=$("toast");e.textContent=m;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),3200)};
const msg=(id,m,bad=false)=>{const e=$(id);if(e){e.textContent=m;e.style.color=bad?"#b54f4f":"#16776d"}};
const labelGrade=g=>`${g.school_level} · ${g.grade_name}`;
const api=async(name,body)=>{const {data,error}=await db.functions.invoke(name,{body});if(error)throw new Error(error.message);if(data?.error)throw new Error(data.error);return data};
const isAdmin=()=>["owner","admin"].includes(S.member?.role);
function show(screen){["authScreen","pendingScreen","appShell"].forEach(x=>$(x).classList.toggle("hidden",x!==screen))}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));
$("pendingOut").onclick=()=>db.auth.signOut();
$("signOut").onclick=()=>db.auth.signOut();
$("authForm").onsubmit=async e=>{
 e.preventDefault();const b=$("loginButton");b.disabled=true;msg("authMessage","Memeriksa akun…");
 try{
  const identity=$("loginId").value.trim(),email=identity.includes("@")?identity:idEmail(identity.toUpperCase());
  const {data,error}=await db.auth.signInWithPassword({email,password:$("loginPassword").value});
  if(error)throw error;await accept(data.user);
 }catch(err){msg("authMessage",err.message||"Tidak dapat masuk. Periksa ID dan kata sandi.",true)}
 finally{b.disabled=false}
};
db.auth.onAuthStateChange(async(_event,session)=>{
 if(!session){S.user=null;S.member=null;S.role=null;show("authScreen")}
});
async function accept(user){
 S.user=user;
 const {data,error}=await db.from("app_members").select("role,display_name").eq("user_id",user.id).maybeSingle();
 if(error)throw error;
 if(!data){$("pendingMessage").textContent="Akun ini belum terdaftar di Bank-Soal. Hubungi Admin/Guru.";show("pendingScreen");return}
 S.member=data;S.role=data.role;
 $("userName").textContent=data.display_name||user.email||"Pengguna";
 $("userRole").textContent=isAdmin()?"Admin / Guru":"Siswa";
 $("avatar").textContent=($("userName").textContent[0]||"B").toUpperCase();
 $("sideSubtitle").textContent=isAdmin()?"RUANG KERJA GURU":"RUANG BELAJAR SISWA";
 await loadLookups();
 if(isAdmin())await renderAdmin("overview");else await renderStudent("home");
}
async function loadLookups(){
 const [g,s]=await Promise.all([
  db.from("grade_levels").select("id,school_level,grade_code,grade_name,sort_order").order("sort_order"),
  db.from("subjects").select("id,name").eq("is_active",true).order("name")
 ]);
 if(g.error)throw g.error;if(s.error)throw s.error;S.grades=g.data||[];S.subjects=s.data||[];
}
const adminNav=[["overview","Ringkasan","⌂"],["students","Data siswa","♙"],["classes","Kelas","▦"],["materials","Materi belajar","▧"],["questions","Bank soal","▤"],["packages","Paket soal","▣"],["schedule","Jadwal tugas","◷"],["evaluation","Evaluasi","▤"]];
const studentNav=[["home","Beranda","⌂"],["materials","Materi belajar","▧"],["tasks","Tugas & ujian","▣"],["history","Riwayat nilai","◷"],["profile","Profil","♙"]];
function setNav(items,active,fn){
 $("navigation").innerHTML=items.map(([k,n,ic])=>`<button class="nav ${k===active?"active":""}" data-nav="${k}"><i>${ic}</i><span>${n}</span></button>`).join("");
 $("navigation").querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>fn(b.dataset.nav));
}
function setPage(title,html){$("pageTitle").textContent=title;$("pageContent").innerHTML=html;show("appShell");}
function fmt(d){return d?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short"}).format(new Date(d)):"—"}
function statusPill(s){const map={draft:"Draf",ready:"Siap digunakan",scheduled:"Terjadwal",published:"Aktif",closed:"Ditutup",submitted:"Menunggu penilaian",graded:"Dinilai",in_progress:"Sedang dikerjakan",archived:"Arsip"};return `<span class="pill ${esc(s)}">${esc(map[s]||s)}</span>`}
async function renderAdmin(page){
 setNav(adminNav,page,renderAdmin);
 if(page==="overview"){
  const [q,s,st,as]=await Promise.all([
   db.from("questions").select("id",{count:"exact",head:true}),
   db.from("question_sets").select("id",{count:"exact",head:true}),
   api("school-api",{action:"list_students"}),
   api("school-api",{action:"admin_assignments"})
  ]);
  setPage("Ringkasan",`<div class="heading"><div><div class="eyebrow">DASHBOARD GURU</div><h1>Selamat datang di ruang kerja.</h1><p class="muted">Kelola siswa, materi, tugas, dan evaluasi dari satu tempat.</p></div><span class="date-chip">${fmt(new Date())}</span></div>
  <div class="stats"><article><span>Total soal</span><b>${q.count??0}</b><small>Dalam bank soal</small></article><article><span>Paket soal</span><b>${s.count??0}</b><small>Perangkat asesmen</small></article><article><span>Siswa</span><b>${st.students?.length??0}</b><small>Akun terdaftar</small></article><article><span>Penugasan</span><b>${as.assignments?.length??0}</b><small>Jadwal tugas dan ujian</small></article></div>
  <div class="columns"><section class="panel"><div class="panel-head"><div><div class="eyebrow">AKTIVITAS</div><h2>Jadwal terbaru</h2></div><button class="link" data-go="schedule">Lihat semua →</button></div>
  ${(as.assignments||[]).slice(0,5).map(a=>`<div class="recent-item"><div class="recent-index">◷</div><div class="recent-copy"><b>${esc(a.title)}</b><small>${fmt(a.available_from)} · ${esc(a.question_sets?.title||"Paket")}</small></div>${statusPill(a.status)}</div>`).join("")||'<div class="empty">Belum ada jadwal. Buat tugas atau ujian pertama.</div>'}</section>
  <section class="panel"><div class="eyebrow">AKSES CEPAT</div><h2>Mulai mengelola</h2><button class="quick" data-go="students"><b>＋</b><span><strong>Tambah siswa</strong><small>Buat ID dan kata sandi siswa</small></span>→</button><button class="quick" data-go="questions"><b>＋</b><span><strong>Tambah soal</strong><small>PG, esai, dan jawaban singkat</small></span>→</button><button class="quick" data-go="schedule"><b>◷</b><span><strong>Jadwalkan ujian</strong><small>Tentukan kelas dan tenggat</small></span>→</button></section></div>`);
  $("pageContent").querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>renderAdmin(b.dataset.go));
  return;
 }
 if(page==="students")return loadStudents();
 if(page==="classes")return loadClasses();
 if(page==="materials")return loadMaterials();
 if(page==="questions")return loadQuestions();
 if(page==="packages")return loadPackages();
 if(page==="schedule")return loadSchedule();
 if(page==="evaluation")return loadEvaluation();
}
async function loadStudents(){
 const d=await api("school-api",{action:"list_students"});S.students=d.students||[];
 setPage("Data siswa",`<div class="heading"><div><div class="eyebrow">MANAJEMEN PESERTA DIDIK</div><h1>Data siswa</h1><p class="muted">Kelola identitas, status akun, dan perpindahan rombongan belajar.</p></div><button id="newStudent" class="btn primary">＋ Tambah siswa</button></div>
 <div class="filters"><input id="studentSearch" type="search" placeholder="Cari nama atau ID siswa…"><select id="studentLevel"><option value="">Semua jenjang</option><option>SD</option><option>SMP</option><option>SMA</option></select></div>
 <div class="list-head"><span id="studentCount">${S.students.length} siswa</span><button id="exportStudents" class="btn outline small">↓ Ekspor daftar</button></div>
 <div id="studentList" class="table-list"></div>`);
 const draw=()=>{const q=$("studentSearch").value.toLowerCase(),lv=$("studentLevel").value;const rows=S.students.filter(s=>(!q||s.full_name.toLowerCase().includes(q)||s.student_id.toLowerCase().includes(q))&&(!lv||s.grade_levels?.school_level===lv));$("studentCount").textContent=rows.length+" siswa";$("studentList").innerHTML=rows.map(s=>`<div class="data-row"><div class="avatar">${esc(s.full_name[0])}</div><div class="data-main"><b>${esc(s.full_name)}</b><small>${esc(s.student_id)} · ${esc(s.grade_levels?.school_level)} ${esc(s.grade_levels?.grade_name)}</small></div><div class="data-meta">${esc((s.class_memberships||[]).find(x=>!x.left_at)?.class_groups?.name||"Belum ada kelas")}</div><span class="pill ${s.status==="active"?"published":"archived"}">${esc(s.status)}</span><button class="mini" data-edit-student="${s.user_id}">Edit</button><button class="mini" data-reset="${s.user_id}">Reset sandi</button></div>`).join("")||'<div class="empty">Tidak ada siswa yang cocok.</div>';};
 draw();$("studentSearch").oninput=draw;$("studentLevel").onchange=draw;
 const passwordField=$("studentPassword").closest(".field"),idField=$("studentId").closest(".field");
 $("newStudent").onclick=async()=>{
  S.editingStudent=null;$("studentForm").reset();$("studentDialog").querySelector(".dialog-head h2").textContent="Tambah siswa";
  $("studentId").disabled=false;idField.classList.remove("hidden");passwordField.classList.remove("hidden");$("studentPassword").required=true;
  await fillGrades("studentGrade");await fillClasses("studentClass",$("studentGrade").value);
  $("studentGrade").onchange=()=>fillClasses("studentClass",$("studentGrade").value);
  $("studentStatus").value="active";$("studentForm").querySelector(".dialog-actions .btn.primary").textContent="Buat akun siswa";
  $("studentDialog").showModal();
 };
 $("studentList").querySelectorAll("[data-edit-student]").forEach(b=>b.onclick=async()=>{
  const student=S.students.find(x=>x.user_id===b.dataset.editStudent);if(!student)return;
  S.editingStudent=student.user_id;$("studentForm").reset();$("studentDialog").querySelector(".dialog-head h2").textContent="Edit data siswa";
  await fillGrades("studentGrade");$("studentGrade").value=student.grade_level_id;
  await fillClasses("studentClass",student.grade_level_id);
  $("studentClass").value=(student.class_memberships||[]).find(x=>!x.left_at)?.class_id||"";
  $("studentGrade").onchange=()=>fillClasses("studentClass",$("studentGrade").value);
  $("studentName").value=student.full_name;$("studentId").value=student.student_id;$("studentId").disabled=true;
  idField.classList.remove("hidden");passwordField.classList.add("hidden");$("studentPassword").required=false;
  $("studentStatus").value=student.status;$("studentForm").querySelector(".dialog-actions .btn.primary").textContent="Simpan perubahan";
  $("studentDialog").showModal();
 });
 $("studentForm").onsubmit=async e=>{
  e.preventDefault();const b=e.submitter;b.disabled=true;
  try{
   if(S.editingStudent){
    await api("school-api",{action:"update_student",user_id:S.editingStudent,full_name:$("studentName").value,grade_level_id:$("studentGrade").value,class_id:$("studentClass").value,status:$("studentStatus").value});
    toast("Data siswa berhasil diperbarui.");
   }else{
    const r=await api("school-api",{action:"create_student",student_id:$("studentId").value,full_name:$("studentName").value,grade_level_id:$("studentGrade").value,class_id:$("studentClass").value,password:$("studentPassword").value});
    toast("Akun "+r.student_id+" berhasil dibuat.");
   }
   $("studentDialog").close();await loadStudents();
  }catch(x){msg("studentMessage",x.message,true)}finally{b.disabled=false}
 };
 $("studentList").querySelectorAll("[data-reset]").forEach(b=>b.onclick=async()=>{
  const p=prompt("Masukkan kata sandi baru (minimal 8 karakter):");if(!p)return;
  try{await api("school-api",{action:"reset_student_password",user_id:b.dataset.reset,password:p});toast("Kata sandi berhasil diatur ulang.");}
  catch(e){toast(e.message)}
 });
 $("exportStudents").onclick=()=>download("daftar-siswa.json",S.students.map(({user_id,student_id,full_name,status,grade_levels})=>({user_id,student_id,full_name,status,grade:grade_levels})));
}
async function fillGrades(id){$(id).innerHTML=S.grades.map(g=>`<option value="${g.id}">${esc(labelGrade(g))}</option>`).join("")}
async function fillClasses(id,gradeId=""){const d=await api("school-api",{action:"list_classes"});S.classes=d.classes||[];$(id).innerHTML='<option value="">Tanpa rombel</option>'+S.classes.filter(c=>!gradeId||c.grade_level_id===gradeId).map(c=>`<option value="${c.id}">${esc(c.name)} · ${esc(c.academic_year)}</option>`).join("")}
async function loadClasses(){
 const d=await api("school-api",{action:"list_classes"});S.classes=d.classes||[];
 setPage("Kelas",`<div class="heading"><div><div class="eyebrow">ROMBONGAN BELAJAR</div><h1>Kelas & jenjang</h1><p class="muted">Atur rombel untuk SD, SMP, dan SMA.</p></div><button id="newClass" class="btn primary">＋ Buat kelas</button></div><div class="card-grid" id="classList">${S.classes.map(c=>`<article class="panel class-card"><div class="class-icon">${esc(c.grade_levels?.school_level)}</div><div class="eyebrow">${esc(c.grade_levels?.grade_name)} · ${esc(c.academic_year)}</div><h2>${esc(c.name)}</h2><p class="muted">${c.class_memberships?.length||0} siswa terdaftar</p></article>`).join("")||'<div class="empty">Belum ada rombongan belajar.</div>'}</div>`);
 $("newClass").onclick=async()=>{await fillGrades("classGrade");$("classForm").reset();$("classDialog").showModal()};
 $("classForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await api("school-api",{action:"create_class",grade_level_id:$("classGrade").value,name:$("className").value,academic_year:$("academicYear").value,homeroom_teacher:$("homeroomTeacher").value});$("classDialog").close();toast("Kelas berhasil dibuat.");await loadClasses()}catch(x){msg("classMessage",x.message,true)}finally{b.disabled=false}};
}
async function loadQuestions(){
 const {data,error}=await db.from("questions").select("id,prompt,question_type,difficulty,bloom_level,review_status,grade_level_id,subject_id,answer_key,explanation,stimulus,question_options(id,option_label,option_text,is_correct,sort_order),subjects(name),grade_levels(school_level,grade_name)").order("created_at",{ascending:false}).limit(500);
 if(error)throw error;S.questions=data||[];
 setPage("Bank soal",`<div class="heading"><div><div class="eyebrow">KOLEKSI PERTANYAAN</div><h1>Bank soal</h1><p class="muted">Susun soal pilihan ganda, esai, dan jawaban singkat.</p></div><button id="newQuestion" class="btn primary">＋ Buat soal</button></div>
 <div class="filters"><input id="questionSearch" type="search" placeholder="Cari pertanyaan atau kata kunci…"><select id="questionFilter"><option value="">Semua tipe</option><option value="multiple_choice">Pilihan ganda</option><option value="essay">Esai</option><option value="short_answer">Jawaban singkat</option></select></div><div id="questionList" class="table-list"></div>`);
 const draw=()=>{const q=$("questionSearch").value.toLowerCase(),t=$("questionFilter").value;const rows=S.questions.filter(x=>(!q||x.prompt.toLowerCase().includes(q))&&(!t||x.question_type===t));$("questionList").innerHTML=rows.map(x=>`<div class="question-row"><div class="question-main"><b>${esc(x.prompt)}</b><small>${esc(x.subjects?.name)} · ${esc(x.grade_levels?.school_level)} ${esc(x.grade_levels?.grade_name)} · ${esc(x.question_type)}</small></div>${statusPill(x.review_status)}<button class="mini" data-editq="${x.id}">Edit</button><button class="mini danger" data-delq="${x.id}">Hapus</button></div>`).join("")||'<div class="empty">Belum ada pertanyaan.</div>';};
 draw();$("questionSearch").oninput=draw;$("questionFilter").onchange=draw;
 $("newQuestion").onclick=()=>openQuestion();bindQuestionActions();
}
function bindQuestionActions(){
 $("questionList").querySelectorAll("[data-editq]").forEach(b=>b.onclick=()=>openQuestion(S.questions.find(q=>q.id===b.dataset.editq)));
 $("questionList").querySelectorAll("[data-delq]").forEach(b=>b.onclick=async()=>{if(!confirm("Hapus soal ini?"))return;const {error}=await db.from("questions").delete().eq("id",b.dataset.delq);if(error)toast(error.message);else{toast("Soal dihapus.");await loadQuestions()}});
}
function renderOptionInputs(options=[]){
 $("optionRows").innerHTML=["A","B","C","D"].map((l,i)=>{const o=options.find(x=>x.option_label===l)||{};return `<div class="option-row"><input type="radio" name="correctOption" value="${l}" ${o.is_correct?"checked":""}><input data-opt="${l}" value="${esc(o.option_text||"")}" placeholder="Pilihan ${l}"><b>${l}</b></div>`}).join("");
 if(!options.some(x=>x.is_correct))$("optionRows").querySelector('[value="A"]').checked=true;
}
function openQuestion(q=null){
 $("questionForm").reset();$("questionId").value=q?.id||"";$("questionTitle").textContent=q?"Edit pertanyaan":"Tambah pertanyaan";
 $("questionPrompt").value=q?.prompt||"";$("questionStimulus").value=q?.stimulus||"";$("questionType").value=q?.question_type||"multiple_choice";
 $("questionDifficulty").value=q?.difficulty||"medium";$("questionBloom").value=q?.bloom_level||"C2";$("questionAnswer").value=q?.answer_key||"";$("questionExplanation").value=q?.explanation||"";$("questionStatus").value=q?.review_status||"draft";
 $("questionSubject").innerHTML=S.subjects.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("");$("questionGrade").innerHTML='<option value="">Umum</option>'+S.grades.map(x=>`<option value="${x.id}">${esc(labelGrade(x))}</option>`).join("");
 $("questionSubject").value=q?.subject_id||S.subjects[0]?.id||"";$("questionGrade").value=q?.grade_level_id||"";
 renderOptionInputs(q?.question_options||[]);$("optionEditor").classList.toggle("hidden",$("questionType").value!=="multiple_choice");
 $("questionType").onchange=()=>$("optionEditor").classList.toggle("hidden",$("questionType").value!=="multiple_choice");
 $("questionDialog").showModal();
}
$("questionForm").onsubmit=async e=>{
 e.preventDefault();const b=e.submitter;b.disabled=true;msg("questionMessage","Menyimpan soal…");
 try{
  const id=$("questionId").value,payload={prompt:$("questionPrompt").value,stimulus:$("questionStimulus").value||null,question_type:$("questionType").value,subject_id:$("questionSubject").value,grade_level_id:$("questionGrade").value||null,difficulty:$("questionDifficulty").value,bloom_level:$("questionBloom").value,answer_key:$("questionAnswer").value||null,explanation:$("questionExplanation").value||null,review_status:$("questionStatus").value};
  let qid=id;
   const options=payload.question_type==="multiple_choice"?["A","B","C","D"].map((l,i)=>({option_label:l,option_text:$("optionRows").querySelector(`[data-opt="${l}"]`).value.trim(),is_correct:$("optionRows").querySelector(`[value="${l}"]`).checked,sort_order:i})).filter(x=>x.option_text):[];
   if(payload.question_type==="multiple_choice"&&(options.length<2||!options.some(x=>x.is_correct)))throw new Error("Isi minimal dua pilihan dan tentukan jawaban benar.");
   if(id){
    const {error}=await db.from("questions").update(payload).eq("id",id);if(error)throw error;
    const {error:deleteError}=await db.from("question_options").delete().eq("question_id",id);if(deleteError)throw deleteError;
   }else{
    const {data,error}=await db.from("questions").insert(payload).select("id").single();if(error)throw error;qid=data.id;
   }
   if(options.length){const {error}=await db.from("question_options").insert(options.map(x=>({...x,question_id:qid})));if(error)throw error}
   $("questionDialog").close();toast("Soal berhasil disimpan.");await loadQuestions();
 }catch(x){msg("questionMessage",x.message,true)}finally{b.disabled=false}
};
async function loadPackages(){
 const [sets,qs]=await Promise.all([db.from("question_sets").select("*,subjects(name),grade_levels(school_level,grade_name),question_set_items(id,question_id,points)").order("created_at",{ascending:false}),db.from("questions").select("id,prompt,question_type,grade_level_id,subject_id").eq("review_status","published").order("created_at",{ascending:false})]);
 if(sets.error)throw sets.error;if(qs.error)throw qs.error;S.sets=sets.data||[];S.questions=qs.data||[];
 setPage("Paket soal",`<div class="heading"><div><div class="eyebrow">PERANGKAT ASESMEN</div><h1>Paket soal</h1><p class="muted">Gabungkan soal menjadi paket latihan, kuis, atau ujian.</p></div><button id="newPackage" class="btn primary">＋ Buat paket</button></div><div class="card-grid">${S.sets.map(x=>`<article class="panel set-card"><div class="eyebrow">${esc(x.assessment_type.replaceAll("_"," "))}</div><h2>${esc(x.title)}</h2><p class="muted">${esc(x.subjects?.name||"Mapel umum")} · ${esc(x.grade_levels?.school_level||"") } ${esc(x.grade_levels?.grade_name||"")}</p><div class="set-foot"><span>${x.question_set_items?.length||0} soal</span>${statusPill(x.status)}</div></article>`).join("")||'<div class="empty">Belum ada paket soal.</div>'}</div>`);
 $("newPackage").onclick=async()=>{
  $("packageForm").reset();await fillGrades("packageGrade");$("packageSubject").innerHTML=S.subjects.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join("");
  const drawPackageQuestions=()=>{
   const grade=$("packageGrade").value,subject=$("packageSubject").value;
   const available=S.questions.filter(q=>(!q.grade_level_id||q.grade_level_id===grade)&&(!subject||q.subject_id===subject));
   $("packageQuestions").innerHTML=available.map(q=>`<label class="check-row"><input type="checkbox" value="${q.id}"><span>${esc(q.prompt)}</span></label>`).join("")||'<small class="muted">Belum ada soal terbit untuk jenjang dan mata pelajaran ini.</small>';
  };
  drawPackageQuestions();$("packageGrade").onchange=drawPackageQuestions;$("packageSubject").onchange=drawPackageQuestions;
  $("packageDialog").showModal();
 };
 $("packageForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{
  const chosen=[...$("packageQuestions").querySelectorAll("input:checked")].map(x=>x.value);if(!chosen.length)throw new Error("Pilih minimal satu soal.");
  const payload={title:$("packageTitle").value,grade_level_id:$("packageGrade").value,subject_id:$("packageSubject").value,assessment_type:$("packageType").value,status:$("packageStatus").value,target_total:chosen.length};
  const {data,error}=await db.from("question_sets").insert(payload).select("id").single();if(error)throw error;
  const items=chosen.map((question_id,i)=>({question_set_id:data.id,question_id,position:i+1,points:1}));
  const {error:ie}=await db.from("question_set_items").insert(items);if(ie){await db.from("question_sets").delete().eq("id",data.id);throw ie}
  $("packageDialog").close();toast("Paket soal berhasil dibuat.");await loadPackages();
 }catch(x){msg("packageMessage",x.message,true)}finally{b.disabled=false}};
}
async function loadMaterials(){
 const d=await api("school-api",{action:"list_materials"}),materials=d.materials||[];
 setPage("Materi belajar",`<div class="heading"><div><div class="eyebrow">KONTEN PEMBELAJARAN</div><h1>Materi belajar</h1><p class="muted">Susun bahan belajar sesuai jenjang dan mata pelajaran.</p></div><button id="newMaterial" class="btn primary">＋ Tambah materi</button></div>
 <div class="card-grid">${materials.map(m=>`<article class="panel material-card"><div class="eyebrow">${esc(m.grade_levels?.school_level)} · ${esc(m.grade_levels?.grade_name)}</div><h2>${esc(m.title)}</h2><p class="muted">${esc(m.summary||m.subjects?.name||"Materi pembelajaran")}</p><div class="set-foot">${statusPill(m.status)}<span>${fmt(m.available_from)}</span></div></article>`).join("")||'<div class="empty">Belum ada materi. Tambahkan bahan belajar pertama.</div>'}</div>`);
 $("newMaterial").onclick=async()=>{
  $("materialForm").reset();await fillGrades("materialGrade");
  $("materialSubject").innerHTML='<option value="">Umum</option>'+S.subjects.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("");
  $("materialFrom").value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
  $("materialDialog").showModal();
 };
 $("materialForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{
  const from=$("materialFrom").value?new Date($("materialFrom").value).toISOString():new Date().toISOString();
  await api("school-api",{action:"create_material",title:$("materialTitle").value,summary:$("materialSummary").value,content:$("materialContent").value,grade_level_id:$("materialGrade").value,subject_id:$("materialSubject").value,status:$("materialStatus").value,available_from:from});
  $("materialDialog").close();toast("Materi berhasil disimpan.");await loadMaterials();
 }catch(x){msg("materialMessage",x.message,true)}finally{b.disabled=false}};
}
async function loadSchedule(){
 const [a,c,p]=await Promise.all([api("school-api",{action:"admin_assignments"}),api("school-api",{action:"list_classes"}),db.from("question_sets").select("id,title,status").eq("status","ready").order("created_at",{ascending:false})]);
 S.assignments=a.assignments||[];S.classes=c.classes||[];S.sets=p.data||[];
 setPage("Jadwal tugas",`<div class="heading"><div><div class="eyebrow">TUGAS DAN ASESMEN</div><h1>Jadwal tugas</h1><p class="muted">Atur kapan siswa dapat mulai dan kapan pengumpulan ditutup.</p></div><button id="newAssignment" class="btn primary">＋ Jadwalkan tugas</button></div><div class="table-list">${S.assignments.map(x=>`<div class="data-row"><div class="data-main"><b>${esc(x.title)}</b><small>${esc(x.question_sets?.title)} · Mulai ${fmt(x.available_from)} · Tenggat ${fmt(x.due_at)}</small></div>${statusPill(x.status)}<span class="pill">${(x.assignment_targets||[]).length} target</span></div>`).join("")||'<div class="empty">Belum ada tugas terjadwal. Pastikan paket soal berstatus Siap digunakan.</div>'}</div>`);
 $("newAssignment").onclick=async()=>{
  $("assignmentForm").reset();$("assignmentPackage").innerHTML=S.sets.map(s=>`<option value="${s.id}">${esc(s.title)}</option>`).join("");
  $("assignmentClasses").innerHTML=S.classes.map(c=>`<label class="check-row"><input type="checkbox" value="${c.id}"><span>${esc(c.name)} · ${esc(c.grade_levels?.school_level)} ${esc(c.grade_levels?.grade_name)}</span></label>`).join("");
  const now=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);$("assignmentFrom").value=now;
  $("assignmentDue").value=new Date(Date.now()+86400000-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
  $("assignmentDialog").showModal();
 };
 $("assignmentForm").onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{
  const class_ids=[...$("assignmentClasses").querySelectorAll("input:checked")].map(x=>x.value);
  const from=new Date($("assignmentFrom").value),due=new Date($("assignmentDue").value);
  await api("school-api",{action:"create_assignment",title:$("assignmentTitle").value,question_set_id:$("assignmentPackage").value,assessment_type:$("assignmentType").value,available_from:from.toISOString(),due_at:due.toISOString(),duration_minutes:Number($("assignmentDuration").value)||null,max_attempts:Number($("assignmentAttempts").value)||1,show_score_at:$("assignmentScoreAt").value?new Date($("assignmentScoreAt").value).toISOString():null,class_ids,shuffle_questions:$("assignmentShuffle").checked,shuffle_options:$("assignmentShuffleOptions").checked,late_submission:$("assignmentLate").checked});
  $("assignmentDialog").close();toast("Tugas berhasil dijadwalkan.");await loadSchedule();
 }catch(x){msg("assignmentMessage",x.message,true)}finally{b.disabled=false}};
}
async function loadEvaluation(){
 const answerOf=q=>Array.isArray(q.attempt_answers)?q.attempt_answers[0]:q.attempt_answers;
 const {data,error}=await db.from("assessment_attempts").select("id,attempt_no,status,started_at,submitted_at,score,max_score,student_profiles(student_id,full_name),assignments(title),attempt_questions(id,points,question_snapshot,attempt_answers(id,answer_text,selected_option_label,points_awarded,teacher_feedback))").order("created_at",{ascending:false}).limit(200);
 if(error)throw error;S.attempts=data||[];
 setPage("Evaluasi",`<div class="heading"><div><div class="eyebrow">HASIL ASESMEN</div><h1>Evaluasi siswa</h1><p class="muted">Pantau pengumpulan dan nilai; esai perlu diperiksa guru.</p></div></div><div class="table-list">${S.attempts.map(a=>`<article class="panel evaluation-card"><div class="data-row"><div class="data-main"><b>${esc(a.student_profiles?.full_name)} · ${esc(a.student_profiles?.student_id)}</b><small>${esc(a.assignments?.title)} · ${fmt(a.submitted_at||a.started_at)}</small></div>${statusPill(a.status)}<strong>${a.score===null?"Menunggu":Number(a.score).toFixed(1)+" / "+Number(a.max_score).toFixed(1)}</strong></div><div class="essay-list">${(a.attempt_questions||[]).filter(q=>q.question_snapshot?.question_type==="essay").map(q=>`<div class="essay-row"><div><b>${esc(q.question_snapshot.prompt)}</b><p>${esc(answerOf(q)?.answer_text||"Tidak ada jawaban")}</p></div><div><input type="number" min="0" max="${q.points}" step="0.5" value="${answerOf(q)?.points_awarded??""}" placeholder="/ ${q.points}" data-score="${q.id}"><textarea rows="2" data-feedback="${q.id}" placeholder="Umpan balik untuk siswa…">${esc(answerOf(q)?.teacher_feedback||"")}</textarea><button class="mini" data-grade="${q.id}">Simpan nilai & umpan balik</button></div></div>`).join("")}</div></article>`).join("")||'<div class="empty">Belum ada siswa yang mengumpulkan tugas.</div>'}</div>`);
 $("pageContent").querySelectorAll("[data-grade]").forEach(b=>b.onclick=async()=>{const qid=b.dataset.grade,score=$("pageContent").querySelector(`[data-score="${qid}"]`).value;if(score==="")return toast("Masukkan nilai terlebih dahulu.");try{const teacher_feedback=$("pageContent").querySelector(`[data-feedback="${qid}"]`)?.value||"";await api("school-exam",{action:"grade_essay",attempt_question_id:qid,points_awarded:Number(score),teacher_feedback});toast("Nilai dan umpan balik tersimpan.");await loadEvaluation()}catch(e){toast(e.message)}});
}
async function renderStudent(page){
 setNav(studentNav,page,renderStudent);
 const data=await api("school-exam",{action:"dashboard"});S.studentData=data;
 const tasks=data.assignments||[],attempts=data.attempts||[],now=Date.now();
 if(page==="home"){
  const active=tasks.filter(t=>new Date(t.available_from)<=now&&new Date(t.due_at)>=now);
  setPage("Beranda",`<div class="heading"><div><div class="eyebrow">RUANG BELAJAR SISWA</div><h1>Halo, ${esc(data.profile.full_name)}!</h1><p class="muted">${esc(data.profile.grade_levels?.school_level)} · ${esc(data.profile.grade_levels?.grade_name)} · ${esc((data.classes||[]).map(c=>c.name).join(", ")||"Belum masuk kelas")}</p></div><span class="date-chip">${new Date().toLocaleDateString("id-ID",{dateStyle:"full"})}</span></div>
  <div class="stats"><article><span>Tugas tersedia</span><b>${tasks.length}</b><small>Semua penugasan</small></article><article><span>Sedang aktif</span><b>${active.length}</b><small>Dapat dikerjakan sekarang</small></article><article><span>Selesai</span><b>${attempts.filter(a=>a.status!=="in_progress").length}</b><small>Riwayat pengumpulan</small></article><article><span>Perlu diperiksa</span><b>${attempts.filter(a=>a.status==="submitted").length}</b><small>Menunggu penilaian guru</small></article></div>
  ${data.profile.must_change_password?'<div class="notice">Kata sandi awal masih digunakan. Demi keamanan, segera ganti kata sandi melalui menu Profil.</div>':""}
  <section class="panel"><div class="panel-head"><div><div class="eyebrow">TUGAS TERDEKAT</div><h2>Jadwal belajar</h2></div><button class="link" data-go="tasks">Lihat semua →</button></div>${tasks.slice(0,4).map(taskCard).join("")||'<div class="empty">Belum ada tugas dari guru.</div>'}</section>`);
  $("pageContent").querySelector("[data-go]")?.addEventListener("click",()=>renderStudent("tasks"));return;
 }
 if(page==="materials"){
  const materials=data.materials||[];
  setPage("Materi belajar",`<div class="heading"><div><div class="eyebrow">BAHAN PEMBELAJARAN</div><h1>Materi untuk dipelajari</h1><p class="muted">Materi yang disediakan guru untuk jenjang Anda.</p></div></div><div class="card-grid">${materials.map(m=>`<article class="panel material-card"><div class="eyebrow">${esc(m.subjects?.name||"Materi umum")}</div><h2>${esc(m.title)}</h2><p class="muted">${esc(m.summary||"Baca dan pelajari materi berikut.")}</p><button class="btn outline wide" data-read-material="${m.id}">Buka materi →</button></article>`).join("")||'<div class="empty">Belum ada materi untuk kelas Anda.</div>'}</div>`);
  $("pageContent").querySelectorAll("[data-read-material]").forEach(b=>b.onclick=()=>{const m=materials.find(x=>x.id===b.dataset.readMaterial);$("examContent").innerHTML=`<div class="exam-head"><div><div class="eyebrow">MATERI PEMBELAJARAN</div><h2>${esc(m.title)}</h2></div><button class="x" id="closeMaterial">×</button></div><p class="muted">${esc(m.summary||"")}</p><div class="material-body">${esc(m.content)}</div>`;$("closeMaterial").onclick=()=>$("examDialog").close();$("examDialog").showModal()});
  return;
 }
 if(page==="tasks"){
  setPage("Tugas & ujian",`<div class="heading"><div><div class="eyebrow">DAFTAR PENUGASAN</div><h1>Tugas dan ujian</h1><p class="muted">Perhatikan waktu mulai dan tenggat sebelum mengerjakan.</p></div></div><div class="task-grid">${tasks.map(taskCard).join("")||'<div class="empty">Belum ada tugas yang diberikan.</div>'}</div>`);
  $("pageContent").querySelectorAll("[data-start]").forEach(b=>b.onclick=()=>startExam(b.dataset.start));return;
 }
 if(page==="history"){
  setPage("Riwayat nilai",`<div class="heading"><div><div class="eyebrow">PERKEMBANGAN BELAJAR</div><h1>Riwayat pengerjaan</h1><p class="muted">Nilai dan umpan balik ditampilkan setelah waktu rilis yang ditentukan guru.</p></div></div><div class="table-list">${attempts.map(a=>{const t=tasks.find(x=>x.id===a.assignment_id);const visible=!!t?.show_score_at&&Date.now()>=new Date(t.show_score_at);const review=a.review||[];return `<article class="panel evaluation-card"><div class="data-row"><div class="data-main"><b>${esc(t?.title||"Tugas")}</b><small>Percobaan ${a.attempt_no} · ${fmt(a.submitted_at||a.started_at)}</small></div>${statusPill(a.status)}<strong>${visible&&a.score!==null?Number(a.score).toFixed(1)+" / "+Number(a.max_score).toFixed(1):"—"}</strong></div>${visible&&review.length?`<details class="review-details"><summary>Lihat rincian jawaban & umpan balik</summary><div class="review-list">${review.map((q,i)=>`<div class="review-item"><b>Soal ${q.position||i+1}. ${esc(q.prompt||"Pertanyaan")}</b><p>Jawaban: ${esc(q.answer_text||q.selected_option_label||"Tidak ada jawaban")}</p><p>Nilai: ${q.points_awarded===null?"Menunggu penilaian":Number(q.points_awarded).toFixed(1)+" / "+Number(q.points).toFixed(1)}</p>${q.teacher_feedback?`<p class="notice">Catatan guru: ${esc(q.teacher_feedback)}</p>`:""}</div>`).join("")}</div></details>`:""}</article>`}).join("")||'<div class="empty">Belum ada riwayat pengerjaan.</div>'}</div>`);return;
 }
 if(page==="profile"){
  setPage("Profil",`<div class="heading"><div><div class="eyebrow">AKUN SISWA</div><h1>Profil saya</h1><p class="muted">Informasi akun yang diberikan oleh guru.</p></div></div><section class="panel profile-panel"><div class="profile-large">${esc(data.profile.full_name[0])}</div><h2>${esc(data.profile.full_name)}</h2><p class="muted">ID siswa: <b>${esc(data.profile.student_id)}</b></p><p class="muted">${esc(data.profile.grade_levels?.school_level)} · ${esc(data.profile.grade_levels?.grade_name)}</p><hr><form id="passwordForm" class="stack"><h2>Ganti kata sandi</h2><label class="field">Kata sandi baru<input id="newPassword" type="password" minlength="8" required placeholder="Minimal 8 karakter"></label><button class="btn primary">Simpan kata sandi</button><p id="passwordMessage" class="message"></p></form></section>`);
  $("passwordForm").onsubmit=async e=>{e.preventDefault();try{await api("school-exam",{action:"change_password",password:$("newPassword").value});toast("Kata sandi berhasil diganti.")}catch(x){msg("passwordMessage",x.message,true)}};return;
 }
}
function taskCard(t){
 const now=Date.now(),start=new Date(t.available_from).getTime(),end=new Date(t.due_at).getTime();
 const can=start<=now&&end>=now;
 const label=start>now?"Belum dibuka":end<now?"Tenggat lewat":"Sedang berlangsung";
 return `<article class="panel task-card"><div class="task-top"><span class="pill">${esc(t.assessment_type)}</span><span class="pill ${can?"published":""}">${label}</span></div><h2>${esc(t.title)}</h2><p class="muted">${esc(t.description||t.question_sets?.title||"Kerjakan sesuai petunjuk guru.")}</p><div class="task-meta"><span>◷ Mulai: ${fmt(t.available_from)}</span><span>⌛ Tenggat: ${fmt(t.due_at)}</span><span>▤ ${t.question_sets?.question_set_items?.length??"—"} soal</span></div><button class="btn ${can?"primary":"outline"} wide" data-start="${t.id}" ${can?"":"disabled"}>${can?"Mulai mengerjakan":"Belum tersedia"}</button></article>`;
}
function saveStatus(message,bad=false){
 const node=$("examSaveStatus");if(node){node.textContent=message;node.style.color=bad?"#b54f4f":"#16776d";}
}
function persistAnswer(questionId){
 const answer={...(S.answers[questionId]||{})};
 const previous=S.saveChains[questionId]||Promise.resolve();
 const next=previous.catch(()=>{}).then(()=>api("school-exam",{
  action:"save_answer",attempt_id:S.activeAttempt.attempt_id,attempt_question_id:questionId,
  answer_text:answer.answer_text??"",selected_option_label:answer.selected_option_label??""
 }));
 S.saveChains[questionId]=next;
 return next;
}
function queueAnswerSave(questionId){
 clearTimeout(S.saveTimers[questionId]);saveStatus("Menyimpan jawaban…");
 S.saveTimers[questionId]=setTimeout(async()=>{
  delete S.saveTimers[questionId];
  try{await persistAnswer(questionId);saveStatus("Semua perubahan tersimpan.");}
  catch(error){console.error("Autosave gagal:",error);saveStatus("Belum tersimpan — periksa koneksi atau kirim ulang.",true);}
 },650);
}
async function flushAnswerSaves(){
 const ids=Object.keys(S.saveTimers);
 for(const id of ids){clearTimeout(S.saveTimers[id]);delete S.saveTimers[id];}
 const pending=ids.map(id=>persistAnswer(id));
 await Promise.allSettled([...pending,...Object.values(S.saveChains)]);
}
async function startExam(id){
 try{
  clearInterval(S.timer);
  const a=await api("school-exam",{action:"start",assignment_id:id});
  S.activeAttempt=a;S.answers=a.saved_answers||{};S.saveTimers={};S.saveChains={};
  const deadline=a.duration_minutes?new Date(a.started_at).getTime()+a.duration_minutes*60000:null;
  const restored=Object.keys(S.answers).length;
  const draw=()=>{
   $("examContent").innerHTML=`<div class="exam-head"><div><div class="eyebrow">LEMBAR PENGERJAAN</div><h2>Kerjakan dengan teliti</h2></div><div id="examTimer" class="timer">${deadline?Math.max(0,Math.ceil((deadline-Date.now())/60000))+" menit":"Tanpa batas waktu"}</div></div>
   <div class="exam-progress">${a.questions.length} pertanyaan · <span id="examSaveStatus">${restored?`Memulihkan ${restored} jawaban tersimpan.`:"Autosave aktif — jawaban disimpan otomatis."}</span></div>
   <div class="exam-questions">${a.questions.map((q,i)=>`<article class="exam-question"><div class="question-number">SOAL ${i+1} · ${Number(q.points)} poin</div>${q.question_snapshot.stimulus?`<div class="stimulus">${esc(q.question_snapshot.stimulus)}</div>`:""}<h3>${esc(q.question_snapshot.prompt)}</h3>${q.question_snapshot.question_type==="multiple_choice"?q.question_snapshot.options.map(o=>`<label class="exam-option"><input type="radio" name="ans-${q.id}" value="${o.label}" ${S.answers[q.id]?.selected_option_label===o.label?"checked":""}><span><b>${o.label}.</b> ${esc(o.text)}</span></label>`).join(""):`<textarea rows="4" data-answer="${q.id}" placeholder="Tuliskan jawaban Anda…">${esc(S.answers[q.id]?.answer_text||"")}</textarea>`}</article>`).join("")}</div>
   <div class="exam-submit"><p class="muted">Jawaban disimpan otomatis. Periksa kembali sebelum dikumpulkan.</p><button id="submitExam" class="btn primary">Kumpulkan jawaban</button></div>`;
   $("examContent").querySelectorAll('input[type="radio"]').forEach(x=>x.onchange=()=>{const q=x.name.slice(4);S.answers[q]={...(S.answers[q]||{}),selected_option_label:x.value};queueAnswerSave(q)});
   $("examContent").querySelectorAll("[data-answer]").forEach(x=>x.oninput=()=>{S.answers[x.dataset.answer]={...(S.answers[x.dataset.answer]||{}),answer_text:x.value};queueAnswerSave(x.dataset.answer)});
   $("submitExam").onclick=submitExam;
  };
  draw();$("examDialog").showModal();
  if(deadline){S.timer=setInterval(()=>{const left=deadline-Date.now();const t=$("examTimer");if(t)t.textContent=Math.max(0,Math.ceil(left/60000))+" menit tersisa";if(left<=0){clearInterval(S.timer);submitExam(true)}},10000)}
 }catch(e){toast(e.message)}
}
async function submitExam(auto=false){
 if(!S.activeAttempt)return;if(!auto&&!confirm("Kumpulkan jawaban sekarang?"))return;
 const b=$("submitExam");if(b)b.disabled=true;
 try{
  await flushAnswerSaves();
  const answers=Object.entries(S.answers).map(([attempt_question_id,a])=>({attempt_question_id,...a}));
  const result=await api("school-exam",{action:"submit",attempt_id:S.activeAttempt.attempt_id,answers});
  clearInterval(S.timer);$("examDialog").close();S.activeAttempt=null;
  S.answers={};S.saveTimers={};S.saveChains={};
  toast(result.essays_pending? "Jawaban terkirim. Esai menunggu penilaian guru.":(result.score_visible?`Jawaban terkirim. Skor otomatis: ${result.objective_score}.`:"Jawaban terkirim. Nilai akan dibuka sesuai jadwal guru."));
  await renderStudent("tasks");
 }catch(e){if(b)b.disabled=false;toast(e.message)}
}
function download(name,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
try{const {data:{session}}=await db.auth.getSession();if(session)await accept(session.user);else show("authScreen")}catch(e){msg("authMessage",e.message,true);show("authScreen")}
