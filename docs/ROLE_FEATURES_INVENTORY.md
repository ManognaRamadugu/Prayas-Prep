# Prayas Prep — Easy Guide to Every Page & Feature

A simple, page-by-page guide showing what each user sees and can do in **Prayas Prep**.

---

## Before Signing In (Everyone)

- **Home Page**
  - Click between exams (**JEE Main**, **NEET UG**, **TS EAMCET**, **IIT Foundation**) to preview their subjects, classes, and practice style
  - Switch between the **3 Role Previews** (**Student**, **School Admin**, **Super Admin**) to see how each portal works
  - Buttons to **Sign In** or **Get Started (Activate Account)**

- **Login Page**
  - Sign in using either **Email** (for Admins & Students with email) or **Username** (for school students)
  - **Show / Hide Password** button
  - **Forgot Password?** button (sends a reset link to email users)
  - Automatically opens the right dashboard based on your role

- **Student Activation Page**
  - Used once by new students to turn on their school-created account
  - Enter **Student Username**, **16-character Activation Code** (given by school), optional **Email**, and choose a **Password**

---

## 1. Super Admin (Platform Owner)

Controls all schools, billing plans, central syllabus, shared master questions, and overall platform stats.

### Super Admin → Dashboard
- **Top Summary Cards**
  - Active Schools (how many schools are active out of total)
  - Activated Students (how many students have activated accounts out of total)
  - Published Questions (how many questions are live out of total)
  - Tests & Attempts (total tests created and total student attempts)
- **Readiness Bar & Alerts**
  - Progress bar showing % of Master Questions published
  - Count of questions waiting for review
  - Count of active exams live on the platform
- **Quick Action Shortcuts**
  - Bulk Upload Questions, Manage Subscriptions, and cards to open every Super Admin page

### Super Admin → Schools & Access
- **Add or Edit a School**
  - Enter School Name, School Code, Contact Email, Phone, City, and State
- **Schools List**
  - See every school's code, active students, subscription plan & expiry date, number of admins, tests, and status
  - Buttons to **Edit**, **Activate**, or **Deactivate** a school
- **Manage Selected School** (click any school row)
  - **School Admins**: Add a School Admin (using an existing email or creating a new login + password), and activate/deactivate admins
  - **Exam Permissions**: Choose which exams (**JEE**, **NEET**, **EAMCET**, **IIT Foundation**) each **Class (1–12)** and **Section (All or A–E)** is allowed to access

### Super Admin → Subscriptions
- **Top Numbers**
  - Active Plans, Trial Schools, Expiring Soon (within 14 days), Expired/Suspended Plans, and Total Contract Value (in ₹)
- **Subscriptions Table & Search**
  - Search by school name, code, or city; filter by plan status; **Export CSV**
  - Shows each school's plan (**TRIAL**, **STANDARD**, **PRO**, **ENTERPRISE**), billing cycle, student seat usage bar (used / max seats), start & expiry dates, days left, and contract price
- **Manage Plan Popup**
  - Change Plan, Billing Cycle (Monthly / Quarterly / Annual), Status, Max Student Seats, Amount (₹), Start & Expiry Dates
  - One-click extend buttons (**+30 days**, **+90 days**, **+1 year**), Auto-renew checkbox, and Admin notes

### Super Admin → Syllabus Management
- **Build & Organize Step-by-Step**
  - Select or create an **Exam** (e.g., JEE, IIT Foundation)
  - Select or create a **Curriculum** under that exam
  - Assign **Grades / Classes** (e.g., Class 6 to Class 12)
  - Add, edit, or remove **Subjects** for each specific grade
  - Add, edit, activate/deactivate, and reorder (`↑` / `↓`) **Chapters** and **Topics**
- **Bulk Syllabus Upload**
  - Download sample **Excel (.xlsx)** or **Word (.docx)** syllabus templates
  - Upload **Excel, CSV, Word (.docx/.doc), TXT, or JSON** files (even supports multiple comma-separated grades like `Class 11, Class 12`)
  - Preview all extracted rows before importing in one click

### Super Admin → Master Question Bank
- **Question Bank Home**
  - Summary counters: Matching Questions, Drafts, Pending Review, Published
  - **Search & Filters**: Search by question text or tags, plus filter by **Exam**, **Curriculum**, **Grade**, **Subject**, **Chapter**, **Topic**, **Status**, **Question Type**, **Difficulty**, **Source**, and **Master vs. School-Owned**
  - Quick workflow buttons right on the table: **Open**, **Submit**, **Approve**, **Publish**
- **Add New Question**
  - Pick **multiple grades / topics** for the same question (e.g., if a topic is shared across grades)
  - Choose Type (**Single Choice**, **Multiple Choice**, **Numerical**, **True/False**), Difficulty (**Easy/Medium/Hard**), Source, Tags, Options or Numerical Answer, Explanation, Hint, Marks, and Negative Marks
  - **Save Draft** or **Submit for Review**
- **View / Edit / Review Question**
  - Edit question text/options/topics (while not yet published)
  - **Approve**, **Return to Draft**, or **Reject** with review comments
  - **Publish Question** (makes it live for all schools), **Create New Draft Version** (to safely edit an already-published question), or **Archive**
- **Bulk Question Upload**
  - **Multi-Grade Mapping**: Either put comma-separated grades inside your file (`Class 11, Class 12`) OR select multiple grades & topics on screen (with an option to apply those selected topics to every question in the file)
  - **Multiple File Formats**: Upload **Excel (.xlsx/.xls)**, **CSV**, **Word (.docx/.doc)**, **TXT**, or **JSON**
  - Download ready-to-use **Excel**, **Word**, and **JSON** templates
  - Preview every question & its grade mapping, download an **Error Report** if anything is wrong, and import all valid questions together

### Super Admin → Platform Reports
- Top counts: Active Schools, Activated Students, Published Master Questions, Submitted Attempts
- Breakdown of questions by **Status** and **Difficulty**
- **School-by-School Table**: Each school's active students, activated count, and total tests created

### Super Admin → Profile & Settings
- **Profile**: Update your Name, Phone, Bio, and Change Password
- **Settings**: Email alerts toggle, compact tables toggle, default requirement for review before publishing Master Questions, and subscription expiry warning days (`7`, `14`, or `30` days)

---

## 2. School Admin (School Manager / Teacher)

Everything here is strictly private to one assigned school.

### School Admin → Dashboard
- **Activation Bar & Quick Launch**
  - Progress bar showing % of students who have activated their accounts
  - Count of submitted test attempts
  - Quick buttons to **Create Mock Test** and **Bulk Upload Questions**
- **Summary Cards**
  - Active / Total Students, Activated Accounts, Published / Total Tests, and School Average Test Score
- Shortcut cards for Students, Question Bank, Tests, and Reports

### School Admin → Students
- **Top Counters**: Total Students, Active Students, Number of Classes
- **Search & Filters**: Search by name, roll number, or email; filter by **Class**, **Section**, and **Status**
- **Student Actions**
  - **Add Student**: Create one student (Name, Roll No, Email, Class, Section)
  - **Student Upload**: Bulk import student list from Excel/CSV
  - **Generate Activation Codes**: Select students and generate usernames + activation codes for them to sign up
  - **Export CSV**: Download filtered student list
  - **Per-Student Row**: **View** profile details, **Edit** details & set per-student exam permissions (override class rules), or **Activate / Deactivate** student

### School Admin → Question Bank
- **Two Tabs**
  - **Shared Master Bank (Read-Only)**: Browse all published platform questions (cannot edit/delete, ready to use in school tests)
  - **School-Specific Questions**: Questions created/uploaded by your own school
- **Search & Filters**: Search text/tags + filter by **Exam**, **Grade**, **Subject**, **Chapter**, **Topic**, **Type**, **Difficulty**, **Source**, and **Status**
- **Add / Edit School Question**
  - Select **Exam → Grade → Subject → Chapter → Topic** and attach multiple grades if needed
  - Set Type, Difficulty, Marks, Negative Marks, Options/Numerical Answer, Explanation, Hint, Tags, and whether to **Publish immediately**
  - Edit or Activate/Archive your school's questions anytime
- **Bulk Upload School Questions**
  - Same multi-format (**Excel, CSV, Word, TXT, JSON**) & **multi-grade** uploader as Super Admin, with a toggle to publish imported school questions immediately

### School Admin → Tests & Assessments
- **Tests List**
  - View all school-created tests, their type, assigned classes, question & mark totals, student submission counts, and status
  - Buttons to open **Details & Results** or **Publish / Unpublish**
- **Create Mock / Weekly / Chapter Test**
  - Set Test Name, Curriculum, Type (**Mock Test**, **Weekly Test**, **Chapter Test**), Duration (minutes), Instructions, and Publish toggle
  - Assign to one or more **Classes & Sections** (e.g., `Class 11 - All Sections`, `Class 12 - Section A`)
  - Pick questions from **both Master Bank and School Questions** using Grade, Subject, Chapter, Difficulty, and text filters
- **Test Details & Results**
  - View included questions and every student attempt with their score, correct/wrong counts, and percentage

### School Admin → Reports & Analytics
- **Top Summary Cards**: Active / Total Students, Activated Accounts, Submitted Attempts, School Average Score
- **Class Performance Summary**
  - Shows every class's student count, activated count, submitted attempts, average %, and highest %
  - **Click any class** (or click **Students →**) to view that class's full student roster below, or click **Download Class Report**
- **Selected Class → Individual Student Reports**
  - Filter by **Section** or search by student **Name / Roll No.**
  - **Download Class CSV** or **Download Class Report (.xlsx)** (contains Class Summary sheet + full Attempt Details sheet)
  - For each student: see Account status, Attempts count, Avg %, and Best %
  - Click **Tests** to expand and see every test score for that student
  - Click **Download Report** to download an Excel report card just for that student
- **Recent Student Submissions**: Quick table of the newest submitted attempts across the school

### School Admin → Profile & Settings
- **Profile**: Edit personal Name, Phone, Bio, and School Contact info (Email, Phone, City, State); view current **School Subscription** plan, seat limit, and expiry date; **Change Password**
- **Settings**: Email alerts, compact tables, Default Test Duration, Default Marks & Negative Marks, Auto-Publish School Questions toggle, and Show Solutions After Test Submit toggle

---

## 3. Student Portal (Learner)

### Student → First-Time Setup (Onboarding)
- Pick your allowed **Target Exam** (e.g., JEE, NEET, EAMCET, IIT Foundation) and your **Grade / Class** (only exams allowed for your school/class are shown)

### Student → Dashboard
- Welcome banner showing your selected Exam & Class/Section + quick **Quick Practice →** and **Change Exam / Class** buttons
- **4 Study Cards**: Today's Study Time (mins), Overall Accuracy (%), Average Score (%), Completed Sessions
- Quick launch cards for **Browse Syllabus**, **Topic Practice**, and **Mock & School Tests**
- Preview list of **Available & Assigned Tests** with **Start Test** / **Retake** buttons

### Student → Syllabus & Learn
- Switch between your **Subjects**
- Browse **Chapters** and **Topics** organized for your grade, with live question counts
- Click **Practice** next to any topic to start practicing that topic immediately

### Student → Topic Practice (Auto-Generated)
- Choose practice scope: **Single Topic**, **Full Chapter**, **Full Subject**, or **Grade Syllabus Mix**
- Pick Subject / Chapter / Topic, Difficulty (**Mixed / Easy / Medium / Hard**), and Number of Questions (**5, 10, 20, 30**)
- Click **Generate & Start Practice Test** to auto-create a fresh randomized practice set from existing questions
- While practicing: use **Show Hint**, submit with **Check Answer** for instant score & **Explanation**, then move to Next Question or **End & Submit**

### Student → Mock & School Tests
- **Tests List**: View Mock, Weekly, and Chapter tests assigned by your school or platform (duration, question count, total marks, previous score)
- **Timed Test Screen**: Live countdown timer (auto-submits when time runs out), auto-saves answers as you click, **Previous / Next**, clickable **Question Palette** showing Answered vs Unvisited questions, and **Submit Test**

### Student → Performance
- Cards for Overall Accuracy, Average Score, Completed Sessions, Total Study Time
- **Recent Score Trend** progress bars (last 10 attempts)
- **Topic-Level Accuracy** sorted to show weak topics first (color-coded green, amber, red)

### Student → History & Solutions
- List of all past Practice & Test attempts with date, score %, and correct / wrong / skipped counts
- Click **Review Solutions** to inspect every question, your selected answer vs the correct answer, marks awarded, and full **Explanation**

### Student → My Profile & Settings
- **My Profile**: Edit Name, Phone, Bio; view Academic card (Target Exam, Grade, School Name, Class/Section, Roll Number) with button to **Change Exam / Grade**; **Change Password**
- **Settings**: Email alerts, Daily Study Goal (`15–90 mins`), Default Practice Questions (`5–20`), Default Difficulty, and Toggle Hints during practice
