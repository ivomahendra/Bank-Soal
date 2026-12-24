import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const url=Deno.env.get("SUPABASE_URL")!;
const secret=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}").default;
const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-retry-count, traceparent, tracestate, baggage","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const res=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:cors});
const txt=(x:unknown,n=500)=>String(x??"").trim().slice(0,n);
async function auth(req:Request,admin=false){
 const token=(req.headers.get("authorization")??"").replace(/^Bearer\s+/i,"");
 if(!token)throw new Error("Sesi tidak ditemukan.");
 const {data,error}=await db.auth.getUser(token); if(error||!data.user)throw new Error("Sesi tidak valid.");
 const {data:m}=await db.from("app_members").select("role").eq("user_id",data.user.id).maybeSingle();
 if(!m)throw new Error("Akun belum diaktifkan.");
 if(admin&&!["owner","admin"].includes(m.role))throw new Error("Akses Admin diperlukan.");
 if(!admin&&m.role!=="student")throw new Error("Akses siswa diperlukan.");
 return data.user;
}
async function assigned(uid:string,aid:string){
 const {data:p}=await db.from("student_profiles").select("status").eq("user_id",uid).maybeSingle();
 if(p?.status!=="active")return false;
 const {data:d}=await db.from("assignment_targets").select("id").eq("assignment_id",aid).eq("student_user_id",uid).limit(1);
 if(d?.length)return true;
 const {data:c}=await db.from("class_memberships").select("class_id").eq("student_user_id",uid).is("left_at",null);
 const ids=(c??[]).map((x:any)=>x.class_id); if(!ids.length)return false;
 const {data:t}=await db.from("assignment_targets").select("id").eq("assignment_id",aid).in("class_id",ids).limit(1);
 return !!t?.length;
}
const shuffle=<T,>(a:T[])=>a.map(x=>[Math.random(),x] as const).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return res({error:"Method not allowed"},405);
 try{
  const b=await req.json(),action=txt(b.action,50);
  if(action==="dashboard"){
   const u=await auth(req);
   const {data:p}=await db.from("student_profiles").select("student_id,full_name,status,must_change_password,grade_level_id,grade_levels(school_level,grade_name)").eq("user_id",u.id).single();
   if(!p||p.status!=="active")return res({error:"Akun siswa tidak aktif."},403);
   const {data:cm}=await db.from("class_memberships").select("class_id,class_groups(name,academic_year)").eq("student_user_id",u.id).is("left_at",null);
   const ids=(cm??[]).map((x:any)=>x.class_id);
   const {data:direct}=await db.from("assignment_targets").select("assignment_id").eq("student_user_id",u.id);
   const {data:group}=ids.length?await db.from("assignment_targets").select("assignment_id").in("class_id",ids):{data:[]};
   const aids=[...new Set([...(direct??[]),...(group??[])].map((x:any)=>x.assignment_id))];
   let tasks:any[]=[];
   if(aids.length){const {data}=await db.from("assignments").select("id,title,description,assessment_type,status,available_from,due_at,duration_minutes,max_attempts,show_score_at,question_sets(title,question_set_items(id))").in("id",aids).in("status",["scheduled","published","closed"]).order("available_from");tasks=data??[];}
   const {data:attempts}=await db.from("assessment_attempts").select("id,assignment_id,attempt_no,status,started_at,submitted_at,score,max_score,assignments(show_score_at),attempt_questions(id,position,points,question_snapshot,attempt_answers(answer_text,selected_option_label,points_awarded,teacher_feedback))").eq("student_user_id",u.id).order("created_at",{ascending:false});
   const safeAttempts=(attempts??[]).map((x:any)=>{const visible=!!x.assignments?.show_score_at&&Date.now()>=new Date(x.assignments.show_score_at).getTime();const review=visible?(x.attempt_questions??[]).map((q:any)=>{const a=Array.isArray(q.attempt_answers)?q.attempt_answers[0]:q.attempt_answers;return {position:q.position,points:q.points,prompt:q.question_snapshot?.prompt,answer_text:a?.answer_text??null,selected_option_label:a?.selected_option_label??null,points_awarded:a?.points_awarded??null,teacher_feedback:a?.teacher_feedback??null};}):[];return {...x,attempt_questions:undefined,score:visible?x.score:null,max_score:visible?x.max_score:null,review};});
   const {data:materials}=await db.from("learning_materials").select("id,title,summary,content,available_from,subjects(name)").eq("grade_level_id",p.grade_level_id).eq("status","published").lte("available_from",new Date().toISOString()).order("created_at",{ascending:false});
   return res({profile:p,classes:(cm??[]).map((x:any)=>x.class_groups),assignments:tasks,attempts:safeAttempts,materials:materials??[]});
  }
  if(action==="start"){
   const u=await auth(req); const aid=txt(b.assignment_id,64);
   if(!await assigned(u.id,aid))return res({error:"Tugas tidak ditemukan."},404);
   const {data:a}=await db.from("assignments").select("*").eq("id",aid).maybeSingle();
   const now=new Date();
   if(!a||!["scheduled","published"].includes(a.status)||now<new Date(a.available_from)||now>new Date(a.due_at))return res({error:"Tugas belum dibuka atau sudah ditutup."},403);
   const {data:prev}=await db.from("assessment_attempts").select("id,status").eq("assignment_id",aid).eq("student_user_id",u.id);
   const active=(prev??[]).find((x:any)=>x.status==="in_progress");
   if(active){
    const {data:activeAttempt}=await db.from("assessment_attempts").select("started_at").eq("id",active.id).single();
    const timeExpired=(a.duration_minutes&&Date.now()>new Date(activeAttempt.started_at).getTime()+a.duration_minutes*60000+15000)||(Date.now()>new Date(a.due_at).getTime()&&!a.late_submission);
    if(timeExpired)await db.from("assessment_attempts").update({status:"expired"}).eq("id",active.id);
    else{
     const {data:q}=await db.from("attempt_questions").select("id,position,points,question_snapshot,attempt_answers(answer_text,selected_option_label)").eq("attempt_id",active.id).order("position");
     const saved:any={};
     for(const item of q??[]){const row=Array.isArray(item.attempt_answers)?item.attempt_answers[0]:item.attempt_answers;if(row)saved[item.id]={answer_text:row.answer_text??"",selected_option_label:row.selected_option_label??""};}
     return res({attempt_id:active.id,started_at:activeAttempt.started_at,questions:(q??[]).map(({attempt_answers,...item}:any)=>item),duration_minutes:a.duration_minutes,saved_answers:saved});
    }
   }
   if((prev??[]).length>=a.max_attempts)return res({error:"Kesempatan mengerjakan habis."},403);
   const {data:items,error}=await db.from("question_set_items").select("position,points,questions(id,question_type,prompt,stimulus,answer_key,explanation,rubric,question_options(option_label,option_text,is_correct,sort_order))").eq("question_set_id",a.question_set_id).order("position");
   if(error||!items?.length)return res({error:"Paket soal belum berisi pertanyaan."},400);
   const chosen=a.shuffle_questions?shuffle(items):items;
   const {data:attempt,error:ae}=await db.from("assessment_attempts").insert({assignment_id:aid,student_user_id:u.id,attempt_no:(prev??[]).length+1,max_score:items.reduce((n:number,x:any)=>n+Number(x.points),0)}).select("id,started_at").single();
   if(ae||!attempt)return res({error:ae?.message??"Gagal memulai."},400);
   const questions=[];
   for(let i=0;i<chosen.length;i++){
    const item:any=chosen[i],q=item.questions,opts=(q.question_options??[]).sort((x:any,y:any)=>x.sort_order-y.sort_order);
    const shown=a.shuffle_options?shuffle(opts):opts;
    const snap={question_type:q.question_type,prompt:q.prompt,stimulus:q.stimulus,options:shown.map((o:any)=>({label:o.option_label,text:o.option_text}))};
    const {data:aq,error:qe}=await db.from("attempt_questions").insert({attempt_id:attempt.id,source_question_id:q.id,position:i+1,points:item.points,question_snapshot:snap}).select("id,position,points,question_snapshot").single();
    if(qe)throw qe;
    const {error:ke}=await db.from("attempt_question_keys").insert({attempt_question_id:aq.id,answer_key:q.answer_key,correct_option_label:opts.find((o:any)=>o.is_correct)?.option_label??null,explanation:q.explanation,rubric:q.rubric??[]});
    if(ke)throw ke; questions.push(aq);
   }
   return res({attempt_id:attempt.id,started_at:attempt.started_at,duration_minutes:a.duration_minutes,questions});
  }
  if(action==="save_answer"){
   const u=await auth(req),aid=txt(b.attempt_id,64),qid=txt(b.attempt_question_id,64);
   const {data:a}=await db.from("assessment_attempts").select("id,status,started_at,assignments(due_at,late_submission,duration_minutes)").eq("id",aid).eq("student_user_id",u.id).maybeSingle();
   if(!a||a.status!=="in_progress")return res({error:"Percobaan tidak aktif."},403);
   const assignment=(a as any).assignments,now=Date.now();
   if(now>new Date(assignment.due_at).getTime()&&!assignment.late_submission)return res({error:"Tenggat pengerjaan telah berakhir."},403);
   if(assignment.duration_minutes&&now>new Date((a as any).started_at).getTime()+assignment.duration_minutes*60000+15000)return res({error:"Durasi pengerjaan telah habis."},403);
   const {data:q}=await db.from("attempt_questions").select("id,question_snapshot").eq("id",qid).eq("attempt_id",aid).maybeSingle();
   if(!q)return res({error:"Pertanyaan tidak termasuk dalam percobaan ini."},404);
   const snapshot=q.question_snapshot as any,selected=txt(b.selected_option_label,8);
   if(snapshot.question_type==="multiple_choice"&&selected&&!snapshot.options?.some((o:any)=>o.label===selected))return res({error:"Pilihan jawaban tidak valid."},400);
   const answerText=String(b.answer_text??"").slice(0,10000);
   const {error}=await db.from("attempt_answers").upsert({
    attempt_question_id:qid,answer_text:answerText||null,
    selected_option_label:snapshot.question_type==="multiple_choice"?(selected||null):null,
    updated_at:new Date().toISOString()
   },{onConflict:"attempt_question_id"});
   if(error)throw error;
   return res({ok:true,saved_at:new Date().toISOString()});
  }
  if(action==="submit"){
   const u=await auth(req),aid=txt(b.attempt_id,64),answers=Array.isArray(b.answers)?b.answers:[];
   const {data:a}=await db.from("assessment_attempts").select("id,status,assignment_id,started_at,assignments(due_at,late_submission,duration_minutes,show_score_at)").eq("id",aid).eq("student_user_id",u.id).maybeSingle();
   if(!a||a.status!=="in_progress")return res({error:"Percobaan tidak aktif."},403);
   const due=new Date((a as any).assignments.due_at);
   if(new Date()>due&&!(a as any).assignments.late_submission)return res({error:"Waktu pengerjaan telah berakhir."},403);
   const duration=(a as any).assignments.duration_minutes;
   if(duration&&Date.now()>new Date((a as any).started_at).getTime()+duration*60000+15000){await db.from("assessment_attempts").update({status:"expired"}).eq("id",aid);return res({error:"Durasi pengerjaan telah habis."},403);}
   const {data:qs}=await db.from("attempt_questions").select("id,points,question_snapshot,attempt_answers(answer_text,selected_option_label)").eq("attempt_id",aid);
   let auto=0,pending=0;
   for(const q of qs??[]){
    const incoming=answers.find((x:any)=>x.attempt_question_id===q.id);const saved=Array.isArray(q.attempt_answers)?q.attempt_answers[0]:q.attempt_answers;const input={answer_text:incoming?.answer_text??saved?.answer_text??"",selected_option_label:incoming?.selected_option_label??saved?.selected_option_label??""};
    const {data:key,error}=await db.from("attempt_question_keys").select("answer_key,correct_option_label").eq("attempt_question_id",q.id).single();
    if(error)throw error;
    const type=(q.question_snapshot as any).question_type;
    let correct:boolean|null=null,points:number|null=0;
    if(type==="multiple_choice"){correct=txt(input.selected_option_label,8)===key.correct_option_label;points=correct?Number(q.points):0;auto+=points;}
    else if(type==="short_answer"){const norm=(v:string)=>v.trim().toLocaleLowerCase("id-ID").replace(/\s+/g," ");correct=!!key.answer_key&&norm(txt(input.answer_text,10000))===norm(key.answer_key);points=correct?Number(q.points):0;auto+=points;}
    else{points=null;pending++;}
    const {error:save}=await db.from("attempt_answers").upsert({attempt_question_id:q.id,answer_text:txt(input.answer_text,10000)||null,selected_option_label:txt(input.selected_option_label,8)||null,is_correct:correct,points_awarded:points},{onConflict:"attempt_question_id"});
    if(save)throw save;
   }
   const status=pending?"submitted":"graded";
   const {error:update}=await db.from("assessment_attempts").update({status,submitted_at:new Date().toISOString(),objective_score:auto,score:pending?null:auto}).eq("id",aid);
   if(update)throw update;
   const scoreAt=(a as any).assignments.show_score_at;
   const visible=!!scoreAt&&Date.now()>=new Date(scoreAt).getTime();
   return res({ok:true,status,objective_score:visible?auto:null,score_visible:visible,essays_pending:pending});
  }
  if(action==="grade_essay"){
   const u=await auth(req,true),qid=txt(b.attempt_question_id,64),score=Number(b.points_awarded);
   const {data:q}=await db.from("attempt_questions").select("id,points,attempt_id,question_snapshot").eq("id",qid).single();
   if(!q||(q.question_snapshot as any).question_type!=="essay"||!Number.isFinite(score)||score<0||score>Number(q.points))return res({error:"Skor esai tidak valid."},400);
   const {error}=await db.from("attempt_answers").update({points_awarded:score,teacher_feedback:txt(b.teacher_feedback,2000),graded_by:u.id,graded_at:new Date().toISOString()}).eq("attempt_question_id",qid);
   if(error)throw error;
   const {data:rows}=await db.from("attempt_questions").select("id,question_snapshot,attempt_answers(points_awarded)").eq("attempt_id",q.attempt_id);
   const waiting=(rows??[]).some((x:any)=>x.question_snapshot.question_type==="essay"&&x.attempt_answers?.[0]?.points_awarded===null);
   const total=(rows??[]).reduce((n:number,x:any)=>n+Number(x.attempt_answers?.[0]?.points_awarded??0),0);
   if(!waiting)await db.from("assessment_attempts").update({status:"graded",score:total,manual_score:total}).eq("id",q.attempt_id);
   return res({ok:true,waiting,score:total});
  }
  if(action==="change_password"){
   const u=await auth(req),password=String(b.password??"");
   if(password.length<8)return res({error:"Kata sandi minimal 8 karakter."},400);
   const {error}=await db.auth.admin.updateUserById(u.id,{password});
   if(error)throw error;
   await db.from("student_profiles").update({must_change_password:false}).eq("user_id",u.id);
   return res({ok:true});
  }
  return res({error:"Aksi tidak dikenal."},404);
 }catch(e){console.error(e);return res({error:e instanceof Error?e.message:"Kesalahan server."},500);}
});