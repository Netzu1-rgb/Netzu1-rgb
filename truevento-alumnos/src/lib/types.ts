import { t } from '../i18n'

export type Role = 'admin' | 'instructor' | 'student'

export interface Me {
  role: Role | null
  full_name: string | null
  student_id: string | null
  instructor_id: string | null
  school_name: string
}

export type LessonStatus = 'requested' | 'confirmed' | 'cancelled' | 'done'

export interface Lesson {
  id: string
  student_id: string
  student_name: string
  instructor_id: string | null
  instructor_name: string | null
  lesson_date: string // YYYY-MM-DD
  /** null on a request: the time is agreed on WhatsApp */
  start_time: string | null // HH:MM[:SS]
  hours: number
  status: LessonStatus
  student_note: string | null
  staff_note: string | null
  created_at: string
  /** staff only: the school has not set this student's price yet */
  price_pending?: boolean
  /** the language the class is taught in */
  class_lang?: 'es' | 'pt' | 'en'
  /** school staff only: the student's WhatsApp and language, to write to them */
  student_phone?: string | null
  student_lang?: 'es' | 'pt' | 'en' | null
  /** a trip (e.g. Full day en la lagoa): hours are the class hours asked for during it (0 = only the trip) */
  kind?: 'class' | 'trip'
}

export interface BusySlot {
  lesson_date: string
  start_time: string
  hours: number
}

export interface Person {
  id: string
  full_name: string
}

export interface Skill {
  id: string
  level: number
  position: number
  name: string
  description: string | null
}

export type SkillStatus = 'learning' | 'done'

export interface StudentSkill {
  student_id: string
  skill_id: string
  status: SkillStatus
  updated_at: string
}

export interface LessonNote {
  id: string
  student_id: string
  instructor_id: string | null
  body: string
  created_at: string
}

export interface Announcement {
  id: string
  student_id: string | null
  title: string
  body: string | null
  author_name: string | null
  created_by: string | null
  created_at: string
}

export type Experience = 'none' | 'some' | 'independent'
export const EXPERIENCE: Experience[] = ['none', 'some', 'independent']
export const experienceLabel = (e: Experience) => t(e === 'none' ? 'exp.none' : e === 'some' ? 'exp.some' : 'exp.independent')

export interface PersonalData {
  full_name: string
  phone: string
  weight_kg: number | null
  experience: Experience | null
}

export interface StudentSummary {
  full_name: string
  phone: string | null
  weight_kg: number | null
  experience: Experience | null
  start_date: string
  hours: number
  classes: number
  last_class: string | null
}

export interface InvitePreview {
  kind: 'student' | 'instructor' | 'admin'
  first_name: string | null
}

export const levelName = (n: number) => n >= 1 && n <= 4 ? t(`level.${n}` as 'level.1') : t('level.n', { n })
