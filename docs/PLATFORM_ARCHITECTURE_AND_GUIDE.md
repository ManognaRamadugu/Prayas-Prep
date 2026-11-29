# Prayas Prep — Complete Platform Architecture & Working Guide

Prayas Prep is an integrated multi-role exam-preparation platform built across **Next.js 16** (`apps/web`), **NestJS** (`apps/api`), **Expo Router / React Native** (`apps/mobile`), and **Supabase** (PostgreSQL + Auth + Row-Level Security).

## 1. Roles & Access Architecture

1. **`SUPER_ADMIN`**: Platform governance — schools, school subscriptions, central grade-layered syllabi, shared Master Question Bank, and platform-wide reports.
2. **`SCHOOL_ADMIN`**: Single-school workspace — student roster CRUD & activation codes, school-specific questions + read-only Master Bank browsing, Mock/Weekly/Chapter test creation & class assignment, and class/student Excel/CSV reports.
3. **`STUDENT`**: Exam & Grade onboarding, syllabus browsing, auto-generated Practice Tests, scheduled School/Platform Mock Tests, performance analytics, and attempt review.

## 2. Database Tables (`supabase/migrations/`)

- `20261127000000_complete_platform_schema_and_rls.sql`: `schools` metadata (`code`, `city`, `state`, `contact_email`, `contact_phone`), `questions.school_id`, `tests` (`school_id`, `created_by`, `description`), `attempts.topic_id`, `test_questions`, `test_assignments`, RLS policies, and `service_role` / `authenticated` grants.
- `20261128000000_subscriptions_and_settings.sql`: `school_subscriptions`, `user_preferences`, `schools.settings`, RLS policies, and grants.

## 3. NestJS API Modules (`apps/api/src/`)

- `CommonModule`: `SupabaseAdminService` (`authenticate` + single-school guard) and `resolveFilteredTopicIds`.
- `PlatformModule` (`/platform/*`): Overview metrics, schools, school admins, class exam access, and school subscriptions.
- `CmsModule` (`/cms/*`): Syllabus CRUD + `POST /cms/syllabus/bulk-import`, Master Question Bank CRUD/review/publish/versioning + `POST /cms/questions/bulk-import`, and topic index.
- `SchoolPortalModule` (`/school-admin/*`): School syllabus, read-only Master + School questions, `POST /school-admin/questions/bulk-import`, Mock/Weekly/Chapter test management, and enriched Class & Student reports.
- `StudentAccountsModule` (`/student-accounts/*`): Student management, bulk student import, activation codes, and username resolution.
- `StudentPortalModule` (`/student/*`): Profile, onboarding, grade-scoped syllabus, assigned tests, test start, attempt review, and performance metrics.
- `PracticeAttemptsModule` (`/practice-attempts/*`): Auto-generated practice test creation (Topic, Chapter, Subject, Auto-Mix), answer checking, submission, and history.
- `AccountModule` (`/account/*`): `GET /account/me`, `PATCH /account/profile`, and `PATCH /account/settings` across all 3 roles.

## 4. Web Pages (`apps/web/app/`)

- **Public & Auth:** `/`, `/login`, `/register`, `/student-activation`, `/reset-password`, `/unauthorized`
- **Super Admin:** `/admin`, `/admin/schools`, `/admin/subscriptions`, `/admin/syllabus`, `/admin/question-bank`, `/admin/question-bank/new`, `/admin/question-bank/[id]`, `/admin/question-bank/bulk-upload`, `/admin/reports`, `/admin/profile`, `/admin/settings`
- **School Admin:** `/school-admin`, `/school-admin/students`, `/school-admin/question-bank`, `/school-admin/question-bank/bulk-upload`, `/school-admin/tests`, `/school-admin/tests/new`, `/school-admin/tests/[id]`, `/school-admin/reports`, `/school-admin/profile`, `/school-admin/settings`
- **Student:** `/onboarding`, `/dashboard`, `/learn`, `/practice`, `/tests`, `/tests/[id]`, `/performance`, `/history`, `/history/[attemptId]`, `/profile`, `/settings`
