# Route Inventory

Total static routes discovered: **34**

| Route Path | Component | Auth Required | Allowed Roles | Source |
| :--- | :--- | :---: | :--- | :--- |
| `/` | `Route` | No | public | static |
| `/features` | `Route` | No | public | static |
| `/pricing` | `Route` | No | public | static |
| `/about` | `Route` | No | public | static |
| `/login` | `Route` | No | public | static |
| `/mentor/login` | `Route` | No | public | static |
| `/college/login` | `Route` | No | public | static |
| `/admin/login` | `Route` | No | public | static |
| `/register` | `Route` | No | public | static |
| `/onboarding` | `OnboardingPage` | Yes | any authenticated | static |
| `/u/:username` | `Route` | No | public | static |
| `/python-hub` | `Route` | No | public | static |
| `/practice/python` | `Route` | No | public | static |
| `/dashboard` | `Route` | Yes | any authenticated | static |
| `/roadmap` | `Route` | Yes | any authenticated | static |
| `/missions` | `Route` | Yes | any authenticated | static |
| `/learn` | `Route` | Yes | any authenticated | static |
| `/learn/:track/:slug` | `Route` | Yes | any authenticated | static |
| `/practice` | `Route` | Yes | any authenticated | static |
| `/practice/:slug` | `Route` | Yes | any authenticated | static |
| `/debugging-lab` | `Route` | Yes | any authenticated | static |
| `/projects` | `Route` | Yes | any authenticated | static |
| `/projects/:slug` | `Route` | Yes | any authenticated | static |
| `/hackathons` | `Route` | Yes | any authenticated | static |
| `/hackathon` | `Route` | Yes | any authenticated | static |
| `/competitions` | `Route` | Yes | any authenticated | static |
| `/leaderboard` | `Route` | Yes | any authenticated | static |
| `/mentorship` | `Route` | Yes | any authenticated | static |
| `/weekly-review` | `Route` | Yes | any authenticated | static |
| `/profile` | `Route` | Yes | any authenticated | static |
| `/mentor` | `Navigate (Redirect)` | Yes | any authenticated | static |
| `/mentor/sessions` | `MentorSessionsPage` | Yes | mentor, super_admin, admin | static |
| `/college` | `CollegeDashboardPage` | Yes | college_admin, super_admin, admin | static |
| `/admin` | `AdminDashboardPage` | Yes | super_admin, admin | static |

## Backend API Endpoints (85)

| Method | Path | Auth Middleware Detected | File |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/mentors` | Yes | `server/src/routes/adminRoutes.ts:114` |
| `POST` | `/api/admin/mentors` | Yes | `server/src/routes/adminRoutes.ts:232` |
| `PUT` | `/api/admin/mentors/:id` | Yes | `server/src/routes/adminRoutes.ts:351` |
| `DELETE` | `/api/admin/mentors/:id` | Yes | `server/src/routes/adminRoutes.ts:569` |
| `GET` | `/api/admin/colleges` | Yes | `server/src/routes/adminRoutes.ts:623` |
| `POST` | `/api/admin/colleges` | Yes | `server/src/routes/adminRoutes.ts:684` |
| `DELETE` | `/api/admin/colleges/:id` | Yes | `server/src/routes/adminRoutes.ts:777` |
| `GET` | `/api/admin/problems` | Yes | `server/src/routes/adminRoutes.ts:826` |
| `POST` | `/api/admin/problems` | Yes | `server/src/routes/adminRoutes.ts:891` |
| `PUT` | `/api/admin/problems/:id` | Yes | `server/src/routes/adminRoutes.ts:975` |
| `DELETE` | `/api/admin/problems/:id` | Yes | `server/src/routes/adminRoutes.ts:1032` |
| `GET` | `/api/admin/roadmaps` | Yes | `server/src/routes/adminRoutes.ts:1067` |
| `POST` | `/api/admin/roadmaps` | Yes | `server/src/routes/adminRoutes.ts:1164` |
| `PUT` | `/api/admin/roadmaps/:id` | Yes | `server/src/routes/adminRoutes.ts:1221` |
| `DELETE` | `/api/admin/roadmaps/:id` | Yes | `server/src/routes/adminRoutes.ts:1281` |
| `GET` | `/api/admin/missions` | Yes | `server/src/routes/adminRoutes.ts:1310` |
| `POST` | `/api/admin/missions` | Yes | `server/src/routes/adminRoutes.ts:1457` |
| `PUT` | `/api/admin/missions/:id` | Yes | `server/src/routes/adminRoutes.ts:1506` |
| `DELETE` | `/api/admin/missions/:id` | Yes | `server/src/routes/adminRoutes.ts:1553` |
| `GET` | `/api/admin/pricing` | Yes | `server/src/routes/adminRoutes.ts:1580` |
| `PUT` | `/api/admin/pricing/:key` | Yes | `server/src/routes/adminRoutes.ts:1671` |
| `GET` | `/api/admin/users` | Yes | `server/src/routes/adminRoutes.ts:1728` |
| `PUT` | `/api/admin/users/:id/role` | Yes | `server/src/routes/adminRoutes.ts:1821` |
| `POST` | `/api/admin/users` | Yes | `server/src/routes/adminRoutes.ts:1974` |
| `DELETE` | `/api/admin/users/:id` | Yes | `server/src/routes/adminRoutes.ts:2097` |
| `GET` | `/api/admin/hackathons` | Yes | `server/src/routes/adminRoutes.ts:2154` |
| `POST` | `/api/admin/hackathons/sync` | Yes | `server/src/routes/adminRoutes.ts:2253` |
| `DELETE` | `/api/admin/hackathons/:id` | Yes | `server/src/routes/adminRoutes.ts:2267` |
| `POST` | `/api/auth/send-otp` | No (verify) | `server/src/routes/authRoutes.ts:26` |
| `POST` | `/api/auth/verify-otp` | No (verify) | `server/src/routes/authRoutes.ts:410` |
| `POST` | `/api/auth/confirm-signup` | No (verify) | `server/src/routes/authRoutes.ts:413` |
| `POST` | `/api/auth/register` | No (verify) | `server/src/routes/authRoutes.ts:419` |
| `POST` | `/api/auth/login` | No (verify) | `server/src/routes/authRoutes.ts:593` |
| `POST` | `/api/auth/session-token` | No (verify) | `server/src/routes/authRoutes.ts:717` |
| `GET` | `/api/auth/me` | Yes | `server/src/routes/authRoutes.ts:782` |
| `GET` | `/api/code` | No (verify) | `server/src/routes/codingRoutes.ts:65` |
| `GET` | `/api/code/:slug` | No (verify) | `server/src/routes/codingRoutes.ts:135` |
| `POST` | `/api/code/run` | No (verify) | `server/src/routes/codingRoutes.ts:176` |
| `POST` | `/api/code/submit` | Yes | `server/src/routes/codingRoutes.ts:199` |
| `POST` | `/api/code/hint` | No (verify) | `server/src/routes/codingRoutes.ts:287` |
| `GET` | `/api/college/overview` | Yes | `server/src/routes/collegeRoutes.ts:11` |
| `GET` | `/api/dashboard` | Yes | `server/src/routes/dashboardRoutes.ts:14` |
| `GET` | `/api/hackathons/categories` | No (verify) | `server/src/routes/hackathonAggregatorRoutes.ts:7` |
| `GET` | `/api/hackathons/stats` | No (verify) | `server/src/routes/hackathonAggregatorRoutes.ts:10` |
| `POST` | `/api/hackathons/sync` | No (verify) | `server/src/routes/hackathonAggregatorRoutes.ts:13` |
| `POST` | `/api/hackathons/scrape/trigger` | No (verify) | `server/src/routes/hackathonAggregatorRoutes.ts:14` |
| `GET` | `/api/hackathons` | No (verify) | `server/src/routes/hackathonAggregatorRoutes.ts:17` |
| `GET` | `/api/hackathons/:id` | No (verify) | `server/src/routes/hackathonAggregatorRoutes.ts:20` |
| `GET` | `/api/hackathon/leaderboard` | No (verify) | `server/src/routes/hackathonRoutes.ts:12` |
| `GET` | `/api/hackathon` | No (verify) | `server/src/routes/hackathonRoutes.ts:242` |
| `POST` | `/api/hackathon/ai-tool` | No (verify) | `server/src/routes/hackathonRoutes.ts:338` |
| `GET` | `/api/lessons` | No (verify) | `server/src/routes/learningRoutes.ts:12` |
| `GET` | `/api/lessons/:slug` | No (verify) | `server/src/routes/learningRoutes.ts:56` |
| `POST` | `/api/lessons/:slug/complete` | Yes | `server/src/routes/learningRoutes.ts:118` |
| `POST` | `/api/lessons/:slug/quiz` | No (verify) | `server/src/routes/learningRoutes.ts:159` |
| `GET` | `/api/mentors` | No (verify) | `server/src/routes/mentorshipRoutes.ts:25` |
| `POST` | `/api/mentors/request` | Yes | `server/src/routes/mentorshipRoutes.ts:115` |
| `GET` | `/api/mentors/my-requests` | Yes | `server/src/routes/mentorshipRoutes.ts:393` |
| `GET` | `/api/mentors/mentor/sessions` | Yes | `server/src/routes/mentorshipRoutes.ts:487` |
| `PUT` | `/api/mentors/sessions/:id` | Yes | `server/src/routes/mentorshipRoutes.ts:683` |
| `POST` | `/api/mentors/sessions/:id/message` | Yes | `server/src/routes/mentorshipRoutes.ts:886` |
| `DELETE` | `/api/mentors/sessions/:id` | Yes | `server/src/routes/mentorshipRoutes.ts:1017` |
| `GET` | `/api/mentors/mentor/profile` | Yes | `server/src/routes/mentorshipRoutes.ts:1059` |
| `PUT` | `/api/mentors/mentor/profile` | Yes | `server/src/routes/mentorshipRoutes.ts:1176` |
| `GET` | `/api/missions/today` | Yes | `server/src/routes/missionRoutes.ts:11` |
| `POST` | `/api/missions/:missionId/task/:taskId/toggle` | Yes | `server/src/routes/missionRoutes.ts:138` |
| `POST` | `/api/missions/:missionId/ship` | Yes | `server/src/routes/missionRoutes.ts:195` |
| `POST` | `/api/onboarding/complete` | Yes | `server/src/routes/onboardingRoutes.ts:15` |
| `POST` | `/api/onboarding/not-sure-assessment` | No (verify) | `server/src/routes/onboardingRoutes.ts:272` |
| `GET` | `/api/profile` | Yes | `server/src/routes/profileRoutes.ts:14` |
| `GET` | `/api/profile/public/:username` | No (verify) | `server/src/routes/profileRoutes.ts:113` |
| `PATCH` | `/api/profile` | Yes | `server/src/routes/profileRoutes.ts:218` |
| `GET` | `/api/projects` | No (verify) | `server/src/routes/projectRoutes.ts:11` |
| `GET` | `/api/projects/:slug` | No (verify) | `server/src/routes/projectRoutes.ts:38` |
| `POST` | `/api/projects/:id/task-toggle` | Yes | `server/src/routes/projectRoutes.ts:61` |
| `POST` | `/api/projects/:id/submit-proof` | Yes | `server/src/routes/projectRoutes.ts:114` |
| `GET` | `/api/pycode/user-data` | No (verify) | `server/src/routes/pycodeRoutes.ts:141` |
| `GET` | `/api/pycode/questions` | No (verify) | `server/src/routes/pycodeRoutes.ts:154` |
| `GET` | `/api/pycode/codeathons` | No (verify) | `server/src/routes/pycodeRoutes.ts:217` |
| `GET` | `/api/pycode/codeathons/:id/leaderboard` | No (verify) | `server/src/routes/pycodeRoutes.ts:229` |
| `GET` | `/api/roadmap` | Yes | `server/src/routes/roadmapRoutes.ts:13` |
| `POST` | `/api/roadmap/generate` | Yes | `server/src/routes/roadmapRoutes.ts:106` |
| `POST` | `/api/roadmap/node/:nodeId/status` | Yes | `server/src/routes/roadmapRoutes.ts:153` |
| `GET` | `/api/weekly-review` | Yes | `server/src/routes/weeklyReviewRoutes.ts:10` |
| `POST` | `/api/weekly-review/submit` | Yes | `server/src/routes/weeklyReviewRoutes.ts:133` |
