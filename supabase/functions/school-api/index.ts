import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const URL = Deno.env.get("SUPABASE_URL")!;
const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const adminKey = secrets.default;
if (!URL || !adminKey) throw new Error("Supabase server credentials are unavailable.");
const db = createClient(URL, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-retry-count, traceparent, tracestate, baggage",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });
const fail = (message: string, status = 400) => reply({ error: message }, status);
const normalizeId = (s: string) => s.trim().toUpperCase();
const loginEmail = (id: string) => `student.${normalizeId(id).toLowerCase()}@students.banksoal.invalid`;
const clean = (v: unknown, max = 300) => String(v ?? "").trim().slice(0, max);

async function caller(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Sesi login tidak ditemukan.");
  const { data: auth, error } = await db.auth.getUser(token);
  if (error || !auth.user) throw new Error("Sesi login tidak valid.");
  const { data: member, error: memberError } = await db.from("app_members")
    .select("role,display_name").eq("user_id", auth.user.id).maybeSingle();
  if (memberError || !member) throw new Error("Akun belum diaktifkan.");
  return { user: auth.user, member };
}
async function adminCaller(req: Request) {
  const c = await caller(req);
  if (!["owner", "admin"].includes(c.member.role)) throw new Error("Akses khusus Admin/Guru.");
  return c;
}
async function isAssigned(userId: string, assignmentId: string) {
  const { data: profile } = await db.from("student_profiles").select("user_id,status")
    .eq("user_id", userId).eq("status", "active").maybeSingle();
  if (!profile) return false;
  const { data: direct } = await db.from("assignment_targets").select("id")
    .eq("assignment_id", assignmentId).eq("student_user_id", userId).maybeSingle();
  if (direct) return true;
  const { data: memberships } = await db.from("class_memberships").select("class_id")
    .eq("student_user_id", userId).is("left_at", null);
  const ids = (memberships ?? []).map((x: any) => x.class_id);
  if (!ids.length) return false;
  const { data: targeted } = await db.from("assignment_targets").select("id")
    .eq("assignment_id", assignmentId).in("class_id", ids).limit(1);
  return !!targeted?.length;
}
function shuffle<T>(arr: T[]) { return arr.map(x => [Math.random(), x] as const).sort((a,b)=>a[0]-b[0]).map(x=>x[1]); }

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("Metode tidak didukung.", 405);
  try {
    const body = await req.json();
    const action = clean(body.action, 60);

    if (action === "create_student") {
      const { user } = await adminCaller(req);
      const studentId = normalizeId(clean(body.student_id, 24));
      const fullName = clean(body.full_name, 160);
      const password = String(body.password ?? "");
      const gradeId = clean(body.grade_level_id, 64);
      const classId = clean(body.class_id, 64);
      if (!/^[A-Z0-9-]{4,24}$/.test(studentId)) return fail("ID siswa harus 4–24 karakter: huruf, angka, atau tanda hubung.");
      if (fullName.length < 2) return fail("Nama siswa wajib diisi.");
      if (password.length < 8) return fail("Kata sandi awal minimal 8 karakter.");
      const { data: grade } = await db.from("grade_levels").select("id").eq("id", gradeId).maybeSingle();
      if (!grade) return fail("Jenjang/kelas tidak valid.");
      if (classId) {
        const { data: cls } = await db.from("class_groups").select("id,grade_level_id").eq("id", classId).maybeSingle();
        if (!cls || cls.grade_level_id !== gradeId) return fail("Rombel tidak sesuai dengan tingkat kelas siswa.");
      }
      const { data: existing } = await db.from("student_profiles").select("user_id").eq("student_id", studentId).maybeSingle();
      if (existing) return fail("ID siswa sudah digunakan.");
      const { data: created, error: createError } = await db.auth.admin.createUser({
        email: loginEmail(studentId), password, email_confirm: true,
        user_metadata: { display_name: fullName, account_kind: "student" },
      });
      if (createError || !created.user) return fail(createError?.message ?? "Akun siswa tidak dapat dibuat.");
      const uid = created.user.id;
      const { error: memberError } = await db.from("app_members").insert({ user_id: uid, display_name: fullName, role: "student" });
      if (!memberError) {
        const { error: profileError } = await db.from("student_profiles").insert({
          user_id: uid, student_id: studentId, full_name: fullName,
          grade_level_id: gradeId, must_change_password: true,
        });
        if (profileError) {
          await db.from("app_members").delete().eq("user_id", uid);
          await db.auth.admin.deleteUser(uid);
          return fail(profileError.message);
        }
      }
      if (memberError) {
        await db.auth.admin.deleteUser(uid);
        return fail(memberError.message);
      }
      if (classId) {
        const { error: enrollmentError } = await db.from("class_memberships").insert({ class_id: classId, student_user_id: uid });
        if (enrollmentError) {
          await db.from("student_profiles").delete().eq("user_id", uid);
          await db.from("app_members").delete().eq("user_id", uid);
          await db.auth.admin.deleteUser(uid);
          return fail(enrollmentError.message);
        }
      }
      return reply({ ok: true, student_id: studentId, full_name: fullName, created_by: user.id });
    }

    if (action === "update_student") {
      await adminCaller(req);
      const userId=clean(body.user_id,64),fullName=clean(body.full_name,160);
      const gradeId=clean(body.grade_level_id,64),classId=clean(body.class_id,64);
      const status=clean(body.status,20);
      if(!userId||fullName.length<2||!["active","inactive","graduated"].includes(status))return fail("Data siswa tidak valid.");
      const {data:grade}=await db.from("grade_levels").select("id").eq("id",gradeId).maybeSingle();
      if(!grade)return fail("Jenjang siswa tidak valid.");
      let nextClass:any=null;
      if(classId){
        const {data:cls}=await db.from("class_groups").select("id,grade_level_id,is_active").eq("id",classId).maybeSingle();
        if(!cls||!cls.is_active||cls.grade_level_id!==gradeId)return fail("Rombel tidak sesuai.");
        nextClass=cls;
      }
      const {data:profile}=await db.from("student_profiles").select("user_id").eq("user_id",userId).maybeSingle();
      if(!profile)return fail("Siswa tidak ditemukan.",404);
      const {data:memberships}=await db.from("class_memberships").select("id,class_id").eq("student_user_id",userId).is("left_at",null);
      const current=(memberships??[])[0]??null;
      const {error:pe}=await db.from("student_profiles").update({full_name:fullName,grade_level_id:gradeId,status,updated_at:new Date().toISOString()}).eq("user_id",userId);
      if(pe)return fail(pe.message);
      const {error:me}=await db.from("app_members").update({display_name:fullName}).eq("user_id",userId);
      if(me)return fail(me.message);
      if((current?.class_id??null)!==(nextClass?.id??null)){
        if(current){const {error}=await db.from("class_memberships").update({left_at:new Date().toISOString()}).eq("id",current.id);if(error)return fail(error.message);}
        if(nextClass){const {error}=await db.from("class_memberships").insert({class_id:nextClass.id,student_user_id:userId});if(error){if(current)await db.from("class_memberships").update({left_at:null}).eq("id",current.id);return fail(error.message);}}
      }
      return reply({ok:true,status,class_id:nextClass?.id??null});
    }

    if (action === "reset_student_password") {
      await adminCaller(req);
      const userId = clean(body.user_id, 64), password = String(body.password ?? "");
      if (password.length < 8) return fail("Kata sandi minimal 8 karakter.");
      const { error } = await db.auth.admin.updateUserById(userId, { password });
      if (error) return fail(error.message);
      await db.from("student_profiles").update({ must_change_password: true }).eq("user_id", userId);
      return reply({ ok: true });
    }

    if (action === "list_students") {
      await adminCaller(req);
      const { data, error } = await db.from("student_profiles")
        .select("user_id,student_id,full_name,status,must_change_password,grade_level_id,grade_levels(school_level,grade_name),class_memberships(class_id,left_at,class_groups(name,academic_year))")
        .order("created_at", { ascending: false });
      if (error) return fail(error.message, 500);
      return reply({ students: data ?? [] });
    }

    if (action === "create_class") {
      await adminCaller(req);
      const name = clean(body.name, 80), year = clean(body.academic_year, 20), gradeId = clean(body.grade_level_id, 64);
      if (!name || !year || !gradeId) return fail("Nama rombel, tahun ajaran, dan tingkat wajib diisi.");
      const { data, error } = await db.from("class_groups")
        .insert({ name, academic_year: year, grade_level_id: gradeId, homeroom_teacher: clean(body.homeroom_teacher, 120) || null })
        .select("id,name,academic_year,grade_level_id,grade_levels(school_level,grade_name)").single();
      if (error) return fail(error.message);
      return reply({ class_group: data });
    }

    if (action === "list_classes") {
      await adminCaller(req);
      const { data, error } = await db.from("class_groups")
        .select("id,name,academic_year,grade_level_id,is_active,grade_levels(school_level,grade_name),class_memberships(id)")
        .eq("is_active", true).order("academic_year", { ascending: false }).order("name");
      if (error) return fail(error.message, 500);
      return reply({ classes: data ?? [] });
    }

    if (action === "create_material") {
      const { user } = await adminCaller(req);
      const title=clean(body.title,180), content=String(body.content??"").trim(), gradeId=clean(body.grade_level_id,64);
      if(title.length<3||content.length<10||!gradeId)return fail("Judul, isi materi, dan tingkat kelas wajib diisi.");
      const {data,error}=await db.from("learning_materials").insert({
        title,summary:clean(body.summary,500)||null,content,grade_level_id:gradeId,
        subject_id:clean(body.subject_id,64)||null,status:body.status==="published"?"published":"draft",
        available_from:body.available_from?new Date(body.available_from).toISOString():new Date().toISOString(),created_by:user.id
      }).select("id,title,status").single();
      if(error)return fail(error.message);
      return reply({material:data});
    }

    if (action === "list_materials") {
      await adminCaller(req);
      const {data,error}=await db.from("learning_materials")
        .select("id,title,summary,content,status,available_from,grade_level_id,subject_id,grade_levels(school_level,grade_name),subjects(name)")
        .order("created_at",{ascending:false});
      if(error)return fail(error.message,500);
      return reply({materials:data??[]});
    }

    if (action === "create_assignment") {
      const { user } = await adminCaller(req);
      const title = clean(body.title, 180), setId = clean(body.question_set_id, 64);
      const classIds = Array.isArray(body.class_ids) ? body.class_ids.filter((x: unknown)=>typeof x==="string") : [];
      const studentIds = Array.isArray(body.student_user_ids) ? body.student_user_ids.filter((x: unknown)=>typeof x==="string") : [];
      const from = new Date(body.available_from), due = new Date(body.due_at);
      if (!title || !setId || !Number.isFinite(from.getTime()) || !Number.isFinite(due.getTime()) || due <= from) return fail("Judul, paket, dan jadwal yang valid wajib diisi.");
      if (!classIds.length && !studentIds.length) return fail("Pilih minimal satu kelas atau siswa.");
      const { data: set } = await db.from("question_sets").select("id,status,grade_level_id").eq("id",setId).maybeSingle();
      if (!set || set.status !== "ready") return fail("Paket soal harus berstatus Siap digunakan.");
      if (classIds.length && set.grade_level_id) {
        const { data: targetClasses, error: classError } = await db.from("class_groups").select("id,grade_level_id").in("id",classIds);
        if (classError || (targetClasses ?? []).length !== classIds.length || (targetClasses ?? []).some((c:any)=>c.grade_level_id !== set.grade_level_id)) {
          return fail("Paket soal dan tingkat kelas penerima harus sama.");
        }
      }
      const { data: assignment, error } = await db.from("assignments").insert({
        title, description: clean(body.description, 1200) || null, question_set_id: setId,
        assessment_type: body.assessment_type ?? "quiz", status: "scheduled",
        available_from: from.toISOString(), due_at: due.toISOString(),
        duration_minutes: body.duration_minutes ? Number(body.duration_minutes) : null,
        max_attempts: Math.min(10,Math.max(1,Number(body.max_attempts)||1)),
        shuffle_questions: !!body.shuffle_questions, shuffle_options: !!body.shuffle_options,
        late_submission: !!body.late_submission,
        show_score_at: body.show_score_at ? new Date(body.show_score_at).toISOString() : due.toISOString(),
        show_explanation_at: body.show_explanation_at ? new Date(body.show_explanation_at).toISOString() : null,
        created_by: user.id,
      }).select("id").single();
      if (error || !assignment) return fail(error?.message ?? "Tugas gagal dibuat.");
      const targets = [
        ...classIds.map((class_id: string)=>({assignment_id:assignment.id,class_id})),
        ...studentIds.map((student_user_id: string)=>({assignment_id:assignment.id,student_user_id})),
      ];
      const { error: targetError } = await db.from("assignment_targets").insert(targets);
      if (targetError) {
        await db.from("assignments").delete().eq("id",assignment.id);
        return fail(targetError.message);
      }
      return reply({ ok:true, assignment_id:assignment.id });
    }

    if (action === "admin_assignments") {
      await adminCaller(req);
      const { data, error } = await db.from("assignments")
        .select("*,question_sets(title),assignment_targets(class_id,student_user_id,class_groups(name))")
        .order("available_from",{ascending:false});
      if (error) return fail(error.message,500);
      return reply({ assignments:data ?? [] });
    }

    if (action === "student_dashboard") {
      const { user, member } = await caller(req);
      if (member.role !== "student") return fail("Akun ini bukan akun siswa.",403);
      const { data: profile } = await db.from("student_profiles")
        .select("student_id,full_name,status,must_change_password,grade_levels(school_level,grade_name)")
        .eq("user_id",user.id).maybeSingle();
      if (!profile || profile.status !== "active") return fail("Akun siswa tidak aktif.",403);
      const { data: memberships } = await db.from("class_memberships")
        .select("class_id,class_groups(name,academic_year)").eq("student_user_id",user.id).is("left_at",null);
      const classIds = (memberships ?? []).map((x:any)=>x.class_id);
      const { data: targets } = await db.from("assignment_targets").select("assignment_id")
        .or(`student_user_id.eq.${user.id}${classIds.length ? ",class_id.in.("+classIds.join(",")+")" : ""}`);
      const ids = [...new Set((targets ?? []).map((x:any)=>x.assignment_id))];
      let assignments:any[] = [];
      if (ids.length) {
        const { data } = await db.from("assignments")
          .select("id,title,description,assessment_type,status,available_from,due_at,duration_minutes,max_attempts,show_score_at,question_sets(title,question_set_items(id))")
          .in("id",ids).in("status",["scheduled","published","closed"]).order("available_from");
        assignments = data ?? [];
      }
      const { data: attempts } = await db.from("assessment_attempts")
        .select("id,assignment_id,attempt_no,status,started_at,submitted_at,score,max_score")
        .eq("student_user_id",user.id).order("created_at",{ascending:false});
      return reply({ profile, classes:(memberships??[]).map((x:any)=>x.class_groups), assignments, attempts:attempts??[] });
    }

    if (action === "start_attempt") {
      const { user, member } = await caller(req);
      if (member.role !== "student") return fail("Akses siswa diperlukan.",403);
      const assignmentId = clean(body.assignment_id,64);
      if (!(await isAssigned(user.id,assignmentId))) return fail("Tugas tidak ditemukan.",404);
      const { data: assignment } = await db.from("assignments").select("*,question_sets(id,status)")
        .eq("id",assignmentId).maybeSingle();
      const now = new Date();
      if (!assignment || !["scheduled","published"].includes(assignment.status) ||
          now < new Date(assignment.available_from) ||
          (now > new Date(assignment.due_at) && !assignment.late_submission)) return fail("Tugas belum dibuka atau sudah ditutup.",403);
      const { data: previous } = await db.from("assessment_attempts").select("id,attempt_no,status")
        .eq("assignment_id",assignmentId).eq("student_user_id",user.id).order("attempt_no");
      const submittedCount = (previous??[]).filter((a:any)=>a.status!=="in_progress").length;
      const active = (previous??[]).find((a:any)=>a.status==="in_progress");
      if (active) return reply(await getAttempt(active.id));
      if (submittedCount >= assignment.max_attempts) return fail("Kesempatan mengerjakan sudah habis.",403);
      const { data: items, error: itemError } = await db.from("question_set_items")
        .select("position,points,questions(id,question_type,prompt,stimulus,answer_key,explanation,rubric,question_options(option_label,option_text,is_correct,sort_order))")
        .eq("question_set_id",assignment.question_set_id).order("position");
      if (itemError || !items?.length) return fail("Paket belum memiliki soal.",400);
      const ordered = assignment.shuffle_questions ? shuffle(items) : items;
      const { data: attempt, error: attemptError } = await db.from("assessment_attempts").insert({
        assignment_id:assignmentId,student_user_id:user.id,
        attempt_no:submittedCount+1,max_score:items.reduce((s:number,x:any)=>s+Number(x.points),0)
      }).select("id,started_at").single();
      if (attemptError || !attempt) return fail(attemptError?.message??"Tidak dapat memulai ujian.");
      const safe:any[] = [];
      for (let i=0;i<ordered.length;i++) {
        const item:any=ordered[i], q=item.questions;
        const opts=(q.question_options??[]).sort((a:any,b:any)=>a.sort_order-b.sort_order);
        const shown=assignment.shuffle_options?shuffle(opts):opts;
        const snapshot={question_type:q.question_type,prompt:q.prompt,stimulus:q.stimulus,
          options:shown.map((o:any)=>({label:o.option_label,text:o.option_text}))};
        const {data:aq,error:aqError}=await db.from("attempt_questions").insert({
          attempt_id:attempt.id,source_question_id:q.id,position:i+1,points:item.points,question_snapshot:snapshot
        }).select("id,position,points,question_snapshot").single();
        if(aqError) throw aqError;
        const correct=opts.find((o:any)=>o.is_correct)?.option_label??null;
        const {error:keyError}=await db.from("attempt_question_keys").insert({
          attempt_question_id:aq.id,answer_key:q.answer_key,correct_option_label:correct,
          explanation:q.explanation,rubric:q.rubric??[]
        });
        if(keyError) throw keyError;
        safe.push(aq);
      }
      return reply({ attempt_id:attempt.id,started_at:attempt.started_at,duration_minutes:assignment.duration_minutes,questions:safe });
    }

    if (action === "submit_attempt") {
      const { user, member } = await caller(req);
      if (member.role !== "student") return fail("Akses siswa diperlukan.",403);
      const attemptId=clean(body.attempt_id,64), answers=Array.isArray(body.answers)?body.answers:[];
      const {data:attempt}=await db.from("assessment_attempts").select("id,status,student_user_id,assignment_id,started_at,assignments(due_at,late_submission)")
        .eq("id",attemptId).eq("student_user_id",user.id).maybeSingle();
      if(!attempt || attempt.status!=="in_progress") return fail("Percobaan tidak aktif.",403);
      const due=new Date((attempt as any).assignments.due_at);
      if(new Date()>due && !(attempt as any).assignments.late_submission) return fail("Waktu pengerjaan telah berakhir.",403);
      const {data:qs}=await db.from("attempt_questions").select("id,points,question_snapshot").eq("attempt_id",attemptId);
      let objective=0, maxObjective=0, pendingEssay=0;
      for(const q of qs??[]){
        const input=answers.find((a:any)=>a.attempt_question_id===q.id)??{};
        const {data:key}=await db.from("attempt_question_keys").select("*").eq("attempt_question_id",q.id).single();
        const kind=(q.question_snapshot as any).question_type;
        const isEssay=kind==="essay";
        let correct:boolean|null=null, awarded:number|null=0;
        if(kind==="multiple_choice"){
          correct=clean(input.selected_option_label,8)===key.correct_option_label;
          awarded=correct?Number(q.points):0; objective+=awarded; maxObjective+=Number(q.points);
        }else if(kind==="short_answer"){
          const norm=(s:string)=>s.trim().toLocaleLowerCase("id-ID").replace(/\s+/g," ");
          correct=!!key.answer_key && norm(String(input.answer_text??""))===norm(String(key.answer_key));
          awarded=correct?Number(q.points):0; objective+=awarded; maxObjective+=Number(q.points);
        }else{
          awarded=null; pendingEssay++;
        }
        const {error}=await db.from("attempt_answers").upsert({
          attempt_question_id:q.id,answer_text:clean(input.answer_text,10000)||null,
          selected_option_label:clean(input.selected_option_label,8)||null,
          is_correct:correct,points_awarded:awarded
        },{onConflict:"attempt_question_id"});
        if(error) throw error;
      }
      const {data:assignment}=await db.from("assignments").select("show_score_at").eq("id",attempt.assignment_id).single();
      const status=pendingEssay?"submitted":"graded";
      const {error:updateError}=await db.from("assessment_attempts").update({
        status,submitted_at:new Date().toISOString(),objective_score:objective,
        manual_score:0,score:pendingEssay?null:objective
      }).eq("id",attemptId);
      if(updateError) throw updateError;
      return reply({ok:true,status,objective_score:objective,max_objective_score:maxObjective,essays_pending:pendingEssay,score_visible:!!assignment?.show_score_at && new Date()>=new Date(assignment.show_score_at)});
    }

    if (action === "grade_essay") {
      const {user}=await adminCaller(req);
      const attemptQuestionId=clean(body.attempt_question_id,64);
      const points=Number(body.points_awarded);
      const feedback=clean(body.teacher_feedback,2000);
      const {data:q}=await db.from("attempt_questions").select("id,points,question_snapshot,attempt_id").eq("id",attemptQuestionId).single();
      if(!q || (q.question_snapshot as any).question_type!=="essay" || points<0 || points>Number(q.points)) return fail("Penilaian esai tidak valid.");
      const {error}=await db.from("attempt_answers").update({points_awarded:points,teacher_feedback:feedback,graded_by:user.id,graded_at:new Date().toISOString()}).eq("attempt_question_id",attemptQuestionId);
      if(error)return fail(error.message);
      const {data:all}=await db.from("attempt_questions").select("id,points,question_snapshot,attempt_answers(points_awarded)").eq("attempt_id",q.attempt_id);
      const pending=(all??[]).some((x:any)=>x.question_snapshot.question_type==="essay" && x.attempt_answers?.[0]?.points_awarded===null);
      const total=(all??[]).reduce((s:number,x:any)=>s+Number(x.attempt_answers?.[0]?.points_awarded??0),0);
      if(!pending) await db.from("assessment_attempts").update({status:"graded",score:total,manual_score:total}).eq("id",q.attempt_id);
      return reply({ok:true,pending,score:total});
    }

    return fail("Aksi tidak dikenal.",404);
  } catch (error) {
    console.error(error);
    return fail(error instanceof Error ? error.message : "Terjadi kesalahan server.", 500);
  }
});

async function getAttempt(id:string){
  const {data:attempt}=await db.from("assessment_attempts").select("id,started_at").eq("id",id).single();
  const {data:questions}=await db.from("attempt_questions").select("id,position,points,question_snapshot").eq("attempt_id",id).order("position");
  return {attempt_id:attempt.id,started_at:attempt.started_at,questions:questions??[]};
}
