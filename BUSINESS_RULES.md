# Taskquay — Team Guide & Company Rules

> **Welcome to Taskquay** (by Fishtail Infosolutions)  
> **Website:** https://taskquay.com  
> **Who this guide is for:** Everyone in the company — team members, project leads, QA/testers, managers, and administrators. This document explains how work, approvals, deadlines, streaks, points, and daily clock-out rules work in plain language.

---

## 1. Signing In & Account Access

### Getting Started
- Sign in using your **company Google account** at https://taskquay.com.
- When you sign in for the first time, your account is placed on **Pending Approval**. An **Admin** will review your account, assign your role and department, and activate it before you can enter the workspace.
- If an employee leaves the company or is deactivated, their account is set to **Inactive** and they can no longer log in or appear on active reports and leaderboards.

### Who Can Do What
- **Admin:** Has full access to everything in the workspace—approving new team members, managing departments and office holidays, overseeing all projects and tickets, resolving QA audit flags, viewing all team reports, and managing database backups.
- **Manager:** Can create and manage projects, add team members to projects, create and assign tasks, mark urgent same-day priorities (**Mayday**), approve and close completed tickets, and view team performance reports.
- **Project Lead (per project):** Acts as the lead for a specific project—can assign tasks, set **Mayday** priority, approve and close tickets, reopen completed tickets, and remove completed subtasks inside that project.
- **QA / Tester:** Can review finished work, approve and move tickets to **Done**, or send them back to **In Progress** if fixes are needed.
- **Employee (Team Member):** Can view and work on projects they belong to, update their assigned tasks and subtasks, upload files and links, leave comments, and use personal tools (My To-Dos, Notes, Sticky Notes).

---

## 2. Projects, Tasks & Subtasks

### Project Membership
- Only people added to a project can be selected as that project's **Project Manager**, **Task Assignee**, or **Collaborator**.

### Main Tickets & Subtasks
- **Main Ticket (Parent Task):** Represents a full deliverable with one main owner (**Assignee**) and optional **Collaborators**.
- **Subtasks:** Smaller steps inside a main ticket. Subtasks stay one level deep (you cannot create a subtask inside another subtask).
- **One-Click Split for Multiple Members:** When several team members need to do the same task separately (for example, each person researching 10 items), you can split the ticket in one click so every member gets their own individual subtask to track their own completion.
- **Respecting Each Other's Subtasks:**
  - If a subtask is assigned to another teammate, other collaborators **cannot** edit, check off, delete, or upload files/links to that person's subtask.
  - Only the person assigned to the subtask—or a supervisor (Admin, Manager, Project Lead, QA, or the main ticket's Assignee)—can manage it.
  - Once a subtask is marked **Done**, only an **Admin, Manager, or Project Lead** can delete it.

### Task Workflow & Quality Check Rules
Every main ticket moves in order through four stages:  
**To Do → In Progress → In Review (QA) → Done**

1. **Assign Before Starting:** A main ticket must have an Assignee before it can move out of **To Do**.
2. **Finish Blockers First:** If a ticket is marked as **Blocked by** another unfinished task, it cannot move to **In Review** or **Done** until the blocking task is finished.
3. **No Skipping Steps:**
   - You cannot jump straight from **To Do** to **Done**—you must move work to **In Progress** first.
   - Main tickets cannot skip **In Review (QA)**—they must be reviewed before moving to **Done**.
4. **All Subtasks Must Be Done First:** A main ticket cannot move to **In Review** or **Done** while any of its subtasks are still unfinished.
5. **Final Approval to Close:** Only **QA/Testers, Project Leads, Managers, or Admins** can move a main ticket to **Done**, send it back from **In Review**, or reopen a closed ticket.
6. **Clear Accountability:** Whenever a ticket is marked **Done**, Taskquay records **who closed it and when**, so the team always knows who gave final approval.
7. **Skipped QA Alerts:** If a ticket is ever closed without normal review, it is flagged for review and only an **Admin** can approve it or send it back to QA.

### How Progress Is Calculated
- **Tickets with subtasks:** Progress is based strictly on how many subtasks are marked **Done** (for example, 3 of 4 subtasks Done = `75%`). Reaching `100%` alerts the Project Manager and main Assignee that the ticket is ready for final review, but does **not** automatically close the main ticket.
- **Tickets without subtasks:** **To Do** = `0%`, **In Progress** = `40%`, **In Review** = `75%`, **Done** = `100%`.

### Files, Spreadsheet Links & Comments
- **Files & Links on Both Main Tickets and Subtasks:**
  - Employees can attach **files** (up to **10 MB per file**) by clicking **Upload File** or simply **dragging and dropping** one or more files onto the ticket or directly onto a subtask row.
  - Employees who work on **Google Sheets, Excel Online, Airtable, Google Docs, Figma, or other web tools** can attach **links** directly to any main ticket or subtask. Spreadsheet links are automatically highlighted with a green **Sheet** label.
- **Comments:**
  - Team members can reply in threads, `@mention` colleagues, add emojis/GIFs/stickers, react to comments, and **mention links** directly inside comments (either by picking a link already attached to the ticket in one click or pasting a new URL).
- **Live Board Updates:**
  - Whenever a teammate moves a card or updates a ticket, your board and open ticket view refresh automatically in real time—no manual page refresh needed.

---

## 3. Priority Levels, Mayday & Daily Clock-Out Rules

### Priority Levels
**Low · Medium · High · Urgent · Mayday (Same-Day Mandatory)**

- **Who Can Set Mayday:** Only **Admins, Managers, or the Project Lead** can mark a ticket or subtask as **Mayday**.
- **Personal To-Dos:** Marking a personal to-do as Mayday highlights it for your own attention only—it does **not** block your daily clock-out.

### How Mayday Affects Daily Clock-Out (HRMS Integration)
- When an employee tries to **clock out** in the company HRMS, it automatically checks Taskquay for any unfinished **Mayday** tasks or subtasks assigned to (or shared with) that employee.
- **If any Mayday task/subtask is still open:** Clock-out is **blocked** until it is marked **Done**.
- **Best Practice for Team Tasks (Parent = Urgent, Subtasks = Mayday):**
  - If a main ticket is set to **Urgent** and each team member has their own **Mayday** subtask:
    - As soon as a member finishes their own **Mayday** subtask, **that member is free to clock out**.
    - Only the member(s) who have not finished their **Mayday** subtask remain blocked from clocking out.
- **When the Main Ticket Itself Is Mayday:**
  - Everyone assigned to or collaborating on that main ticket stays blocked from clocking out until the main ticket itself is marked **Done**.

### Daily Shift Tracking
- **Full-Time Employees:** Progress is tracked against an **8-hour shift** (`4 hours` on a half-day).
- **Interns:** Progress is tracked against a **7-hour shift** (`3.5 hours` on a half-day).

---

## 4. Leaderboard, XP Points & Overdue Penalties

### How You Earn Points (XP)
Every **250 XP** advances you to the next Level.

| Activity | Points Earned |
|---|---|
| Complete a **Mayday** main ticket | `+100 XP` |
| Complete an **Urgent** main ticket | `+70 XP` |
| Complete a **High** priority main ticket | `+50 XP` |
| Complete a **Medium** priority main ticket | `+35 XP` |
| Complete a **Low** priority main ticket | `+20 XP` |
| Complete a **Subtask** | `+15 XP` |
| **On-Time Bonus** (finished on or before the due date) | `+20 XP` |
| **Collaboration Bonus** (helped finish a shared ticket) | `+15 XP` |
| **Daily Work Streak** | `+15 XP per day` |
| **Comments & Updates** | `+5 XP each` (up to `150 XP`) |

### Deadline & On-Time Rules
- **Full-Day Deadline:** If a ticket is due on **December 13**, you have **all day until the end of December 13** to complete it on time. It only counts as overdue starting **December 14**.
- **Tasks Without a Deadline:**
  - Never incur an overdue penalty.
  - Still earn full base XP, do not award the `+20 XP` on-time bonus, and do not negatively affect your On-Time percentage.

### Overdue Penalties & Shared Team Accountability
To encourage timely delivery, open overdue tasks and late completions deduct XP:

| Overdue Item | Penalty |
|---|---|
| Overdue **Mayday** ticket | `-40 XP` |
| Overdue **Urgent** ticket | `-30 XP` |
| Overdue **High** priority ticket | `-25 XP` |
| Overdue **Medium** priority ticket | `-20 XP` |
| Overdue **Low** priority ticket | `-10 XP` |
| Standalone overdue **Subtask** | `-10 XP` |
| **Partial Shared Penalty** (when you finished your own subtask on time, but the main ticket is still overdue because another teammate hasn't finished theirs) | **25% of the main ticket's penalty** (minimum `-5 XP`) |

#### Individual Task vs. Collaborative Task Responsibility
- **Individual Task (Solo Responsibility):** When a ticket belongs only to you (no collaborators or other members' subtasks), you have full control over completing it. If it goes overdue, **only you** receive the full penalty (`-10` to `-40 XP` based on priority).
- **Collaborative Task (Shared Responsibility):** When multiple teammates share a main ticket, the final deliverable only succeeds when **every part** is finished. Because responsibility is shared, penalties are split fairly based on each person's contribution:
  - **Teammate(s) who did NOT finish their part on time:** Receive the **full 100% penalty**, because they directly caused the delay.
  - **Teammate(s) who DID finish their own part on time:** Receive only a **small 25% partial penalty** (minimum `-5 XP`), never the full penalty.

#### Why a Member Who Finished Their Part Still Bears a Partial Penalty
1. **The Team Wins or Misses Together:** For a client or the company, a shared ticket that is 80% done is still not delivered. Every collaborator shares responsibility for the main ticket reaching **Done**.
2. **Encourages Helping & Early Escalation:** Rather than finishing your piece and ignoring a struggling teammate, shared accountability encourages checking in, offering help, or alerting a Manager/Project Lead early—before the deadline is missed.
3. **Fair & Balanced:** The person who missed their work feels the full impact (`100%`), while teammates who did their job on time keep their subtask XP and on-time bonus and only see a light reminder (`25%`).

> **Example:** A **High-priority** main ticket (`-25 XP` overdue penalty) has 4 team members, each with their own subtask. If 3 members finish their subtasks on time and 1 member does not:
> - The **1 member** who missed their subtask receives the **full `-25 XP` penalty**.
> - The **3 members** who finished on time receive only a **partial `-6 XP` penalty** (25% of 25) instead of `-25 XP`.

- A person's total XP will never drop below **`0 XP`**.

---

## 5. Daily Streaks & Office Holidays

### Building Your Streak
- Any day you log work—completing a task, subtask, or personal to-do, moving a task forward, creating a task, posting a comment, uploading a file, or adding a link—counts toward your **Overall Streak**.
- Taskquay also tracks **Project Streaks** separately for each project. Admins and Managers can review every team member's overall and project-specific streaks in **Reports**.

### Holiday Protection (Never Lose Your Streak on Holidays)
- **Every Saturday** is automatically treated as a weekly company holiday.
- **Manual Office Holidays:** Admins can add festivals, public holidays, or company off-days (upcoming or past) under **Settings → Holidays**.
- **How Holidays Work:**
  - Holidays **protect** your active streak—your streak pauses safely over Saturday or an office holiday and continues seamlessly when you return to work (without artificially adding extra days).
  - If you choose to work on a holiday, you still earn credit for that day.
  - On holidays, your streak card displays **Holiday · Safe** instead of warning you to log work.

---

## 6. Notifications, Reminders & Mandatory Alerts

### Instant Real-Time Alerts
- Task assignments, comments, mentions, reminders, and buzzes arrive **instantly** in your browser and inbox as soon as they happen.

### Mandatory Popup Notifications & Alert Sounds
- **Desktop Popup Notifications** and **Browser Alert Sounds** are mandatory for everyone in the workspace so urgent assignments, Mayday alerts, Buzzes, and meeting reminders are never missed.
- Notifications and sounds **cannot be turned off inside Settings**.
- If notifications are blocked or browser audio is paused, Taskquay will display a prompt asking you to turn them on before continuing.
- Please keep both **Notifications** and **Sound** set to **Allow** in your browser's site settings.

### Custom Reminders
- You can set reminders on any **Project Ticket** or **Personal To-Do** using quick options (such as 15 minutes, 1 hour, or tomorrow at 9:00 AM) or any exact custom time.
- When the reminder time arrives, Taskquay sends both an **in-app alert** and an **email reminder**.

---

## 7. Team Chat, Buzz & Meetings

- **Direct & Group Chat:** Message teammates one-on-one or in project/team groups, reply to messages, react with emojis, pin important messages, and drag-and-drop images or files (images are automatically optimized for fast loading).
- **Buzz:** Use **Buzz** when you need someone's immediate attention. It plays a **continuous ringing/buzzing sound** on their side until they acknowledge and stop it.
- **Meetings:**
  - Schedule meetings directly inside any chat conversation. Members see a clean meeting card with **Going / Maybe / Declined** RSVP options and a downloadable calendar invite.
  - Automated reminders notify attendees before the meeting starts and when it begins.
  - **Cancellation Rule:** Once a meeting's start time has passed, it **cannot be cancelled**.

---

## 8. Personal Tools, Search & Backups

- **My To-Dos:** Your private task list with categories, checklists, due dates, pins, and personal reminders.
- **Notes:** Rich-text workspace with quick `/` formatting shortcuts, sidebar pinning, and the ability to share individual notes with teammates (view-only or edit access).
- **Sticky Notes:** Color-coded quick notes you can arrange and pin for daily reminders.
- **Social Feed:** Company-wide space for announcements, wins, and updates—supports categories, drag-and-drop photos/GIFs (up to 4 per post), reactions, and comments.
- **Quick Search (`Ctrl+K` / `⌘K`):** Search across tasks, projects, and teammates from the sidebar (even with minor spelling typos).
- **Backups (Admins Only):** The workspace automatically saves a daily backup (kept for 14 days), and Admins can also create or download manual backups anytime under **Settings → Backups**.
