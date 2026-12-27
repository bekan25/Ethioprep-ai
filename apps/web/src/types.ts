export type User = { id:string; name:string; email:string; role:'student'|'admin' };
export type Subject = { id:string; code:string; name:string; track:string; description:string; is_published?:boolean; chapters?:number; questions?:number };
export type Question = { id:string; prompt:string; options:string[]; correct_option?:number; explanation?:string; difficulty:string; source_label:string; grade_level?:number; curriculum_version?:string; language?:string; source_type?:string; source_year?:number|null; review_status?:string; review_notes?:string; is_published?:boolean; chapter_name?:string; subject_name?:string };
export type Exam = { id:string; duration_minutes:number; started_at:string; expires_at:string };
export type ExamResult = { id:string; score:number; correct_count:number; answered_count:number; status:string; started_at:string };
export type ExamAnswerReview = { question_id:string; prompt:string; options:string[]; correct_option:number; selected_option:number; is_correct:boolean; explanation:string; source_label:string; grade_level:number; curriculum_version:string; language:string; source_type:string; source_year:number|null };
