// Every call to the database goes through here.
import { supabase } from './supabase'
import { loginToEmail, normalizeUsername, USERNAME_PATTERN } from './username'
import { PASSWORD_VERSION, passwordOk } from './password'
import { SCHOOL, storageKey } from '../school'
import type {
  Announcement, BusySlot, InvitePreview, Lesson, LessonNote, Me, PersonalData, Person, Skill, SkillStatus, StudentSkill, StudentSummary,
} from './types'

const DOMAIN = (import.meta.env.VITE_USERNAME_DOMAIN as string | undefined) ?? SCHOOL.usernameDomain

function check<T>(res: { data: T; error: unknown } | { data: unknown; error: unknown }): T {
  if (res.error) throw res.error
  return res.data as T
}

// ------------------------------------------------------------------ session

export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

export function onAuthChange(fn: (userId: string | null) => void): () => void {
  const { data } = supabase.auth.onAuthStateChange((_e, session) => fn(session?.user.id ?? null))
  return () => data.subscription.unsubscribe()
}

export async function signIn(login: string, password: string) {
  check(await supabase.auth.signInWithPassword({ email: loginToEmail(login, DOMAIN), password }))
  // the password typed already follows the rules: no need to ask for a new one
  if (passwordOk(password)) void supabase.auth.updateUser({ data: { pw_v: PASSWORD_VERSION } }).catch(() => {})
  // a sign-in made now: required steps (like confirming the WhatsApp number) come first
  try { sessionStorage.setItem(storageKey('fresh-login'), '1') } catch { /* not kept */ }
}

export async function signOut() {
  await supabase.auth.signOut()
}

export function validUsername(username: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(username))
}

/** Creates the login (username + password). Then the account is linked with
 *  registerStudent (a new student) or claimInvite (a code from the school). */
export async function signUpAccount(username: string, password: string) {
  const user = normalizeUsername(username)
  const res = await supabase.auth.signUp({
    email: `${user}@${DOMAIN}`,
    password,
    options: { data: { username: user, pw_v: PASSWORD_VERSION } },
  })
  check(res)
  if (!res.data.session) {
    // projects that require email confirmation return no session
    check(await supabase.auth.signInWithPassword({ email: `${user}@${DOMAIN}`, password }))
  }
}

export async function registerStudent(d: PersonalData) {
  check(await supabase.rpc('register_student', {
    p_full_name: d.full_name, p_phone: d.phone, p_weight: d.weight_kg, p_experience: d.experience,
  }))
}

export async function updateMyDetails(d: Pick<PersonalData, 'phone' | 'weight_kg' | 'experience'>) {
  check(await supabase.rpc('update_my_details', { p_phone: d.phone, p_weight: d.weight_kg, p_experience: d.experience }))
}

/** The student's app language, so the school writes to them in it. */
export async function setMyLang(lang: string) {
  await supabase.rpc('set_my_lang', { p_lang: lang })
}

export async function claimInvite(code: string) {
  check(await supabase.rpc('claim_invite', { p_code: code }))
}

/** The school's admin code: this account becomes an admin. */
export async function claimAdminCode(code: string, name: string) {
  // a wrong code comes back as { error } (so the database can count the attempt)
  const r = check(await supabase.rpc('claim_admin_code', { p_code: code, p_name: name })) as { error?: string } | null
  if (r?.error) throw Object.assign(new Error(r.error), { code: 'P0001' })
}

// ------------------------------------------------------------------ password

/** Admin: a one-time code (2 hours) for a student who forgot the password. */
export async function createPasswordReset(studentId: string): Promise<{ code: string; username: string; expires_at: string; name: string; phone: string | null; lang: string | null }> {
  return check(await supabase.rpc('create_password_reset', { p_student: studentId })) as never
}

/** A new password with the school's code (no session needed). */
export async function resetPasswordWithCode(username: string, code: string, password: string) {
  const r = check(await supabase.rpc('reset_password_with_code', { p_username: normalizeUsername(username), p_code: code, p_password: password })) as { error?: string } | null
  if (r?.error) throw Object.assign(new Error(r.error), { code: 'P0001' })
}

/** A new password for the signed-in account; every other device is signed out. */
export async function changePassword(password: string) {
  check(await supabase.auth.updateUser({ password, data: { pw_v: PASSWORD_VERSION } }))
  await supabase.auth.signOut({ scope: 'others' }).catch(() => { /* this device stays in */ })
}

export async function invitePreview(code: string): Promise<InvitePreview | null> {
  return check(await supabase.rpc('invite_preview', { p_code: code })) as InvitePreview | null
}

export async function getMe(): Promise<Me | null> {
  return check(await supabase.rpc('app_me')) as Me | null
}

// ------------------------------------------------------------------ agenda

export async function agenda(from: string, to: string): Promise<Lesson[]> {
  const rows = check(await supabase.rpc('agenda', { p_from: from, p_to: to })) as Lesson[]
  return rows.map((r) => ({ ...r, hours: Number(r.hours) }))
}

/** Taken times (requested or confirmed classes), without names. */
export async function busySlots(from: string, to: string, excludeId: string | null): Promise<BusySlot[]> {
  const rows = check(await supabase.rpc('busy_slots', { p_from: from, p_to: to, p_exclude: excludeId })) as BusySlot[]
  return rows.map((r) => ({ ...r, start_time: r.start_time.slice(0, 5), hours: Number(r.hours) }))
}

export async function instructorDirectory(): Promise<Person[]> {
  return check(await supabase.rpc('instructor_directory')) as Person[]
}

export async function requestLesson(date: string, time: string | null, hours: number, instructorId: string | null, note: string, lang: string) {
  check(await supabase.rpc('request_lesson', {
    p_date: date, p_time: time, p_hours: hours, p_instructor: instructorId, p_note: note || null, p_lang: lang,
    // the student accepted the school's rules for this booking
    p_accept_rules: true,
  }))
}

/** Staff: the language the class is taught in. */
/** A trip request (e.g. Full day en la lagoa), with optional class hours during it. */
export async function requestTrip(date: string, classHours: number, note: string, lang: string) {
  return check(await supabase.rpc('request_trip', { p_date: date, p_class_hours: classHours, p_note: note || null, p_lang: lang, p_accept_rules: true })) as string
}

export async function setClassLang(id: string, lang: string) {
  check(await supabase.rpc('set_class_lang', { p_lesson: id, p_lang: lang }))
}

export async function scheduleLesson(studentId: string, instructorId: string, date: string, time: string, hours: number, note: string): Promise<string> {
  return check(await supabase.rpc('schedule_lesson', {
    p_student: studentId, p_instructor: instructorId, p_date: date, p_time: time, p_hours: hours, p_note: note || null,
  })) as string
}

export async function confirmLesson(id: string, instructorId: string, date: string, time: string, hours: number, note: string) {
  check(await supabase.rpc('confirm_lesson', {
    p_lesson: id, p_instructor: instructorId, p_date: date, p_time: time, p_hours: hours, p_note: note || null,
  }))
}

export async function cancelLesson(id: string, note: string) {
  check(await supabase.rpc('cancel_lesson', { p_lesson: id, p_note: note || null }))
}

export async function completeLesson(id: string, hours: number, note: string, learning: string[], done: string[]) {
  check(await supabase.rpc('complete_lesson', {
    p_lesson: id, p_hours: hours, p_note: note || null, p_learning: learning, p_done: done,
  }))
}

// ------------------------------------------------------------------ students and progress

export async function myStudentSummary(): Promise<StudentSummary | null> {
  const s = check(await supabase.rpc('my_student_summary')) as StudentSummary | null
  return s && { ...s, hours: Number(s.hours), classes: Number(s.classes) }
}

/** School staff only: active students' names. */
/** Students who use the app (the management app keeps every student, with or without an account). */
export async function listStudents(): Promise<Person[]> {
  return check(await supabase.rpc('app_students')) as Person[]
}

export async function listSkills(): Promise<Skill[]> {
  return check(await supabase.from('skills').select('id, level, position, name, description')
    .eq('active', true).order('level').order('position')) as Skill[]
}

export async function studentSkills(studentId: string): Promise<StudentSkill[]> {
  return check(await supabase.from('student_skills').select('student_id, skill_id, status, updated_at')
    .eq('student_id', studentId)) as StudentSkill[]
}

export async function setStudentSkill(studentId: string, skillId: string, status: SkillStatus | null) {
  check(await supabase.rpc('set_student_skill', { p_student: studentId, p_skill: skillId, p_status: status }))
}

export async function lessonNotes(studentId: string): Promise<LessonNote[]> {
  return check(await supabase.from('lesson_notes').select('id, student_id, instructor_id, body, created_at')
    .eq('student_id', studentId).order('created_at', { ascending: false }).limit(50)) as LessonNote[]
}

export async function addLessonNote(studentId: string, instructorId: string | null, body: string) {
  check(await supabase.from('lesson_notes').insert({ student_id: studentId, instructor_id: instructorId, body }))
}

// ------------------------------------------------------------------ announcements

export async function listAnnouncements(): Promise<Announcement[]> {
  return check(await supabase.from('announcements')
    .select('id, student_id, title, body, author_name, created_by, created_at')
    .order('created_at', { ascending: false }).limit(30)) as Announcement[]
}

export async function createAnnouncement(title: string, body: string, studentId: string | null) {
  check(await supabase.from('announcements').insert({ title, body: body || null, student_id: studentId }))
}

export async function deleteAnnouncement(id: string) {
  check(await supabase.from('announcements').delete().eq('id', id))
}

// ------------------------------------------------------------------ wind calibration

export interface WindObservation { id: string; observed_at: string; measured_kn: number; forecast_kn: number }

/** The school's correction for the forecast (factor 1 until there are 3 measurements). */
export async function windCalibration(): Promise<{ factor: number; count: number }> {
  const rows = check(await supabase.rpc('wind_calibration')) as { factor: number; count: number }[]
  const r = rows?.[0]
  return { factor: Number(r?.factor ?? 1), count: Number(r?.count ?? 0) }
}

/** Staff: the wind measured on the beach now, next to what the app forecast for this hour. */
export async function addWindObservation(measured: number, forecast: number): Promise<void> {
  check(await supabase.rpc('add_wind_observation', { p_measured: measured, p_forecast: forecast }))
}

export async function listWindObservations(): Promise<WindObservation[]> {
  const rows = check(await supabase.from('wind_observations').select('id, observed_at, measured_kn, forecast_kn')
    .order('observed_at', { ascending: false }).limit(10)) as WindObservation[]
  return rows.map((r) => ({ ...r, measured_kn: Number(r.measured_kn), forecast_kn: Number(r.forecast_kn) }))
}

export async function deleteWindObservation(id: string): Promise<void> {
  check(await supabase.rpc('delete_wind_observation', { p_id: id }))
}
