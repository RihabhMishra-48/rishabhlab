import fs from 'fs';
import path from 'path';
import { DiscoveryResult, Finding, ProjectConfig } from '../types';
import { listFilesRecursive, makeFingerprint, makeUnifiedDiff } from '../utils';

export type FindingCandidate = Omit<
  Finding,
  'id' | 'occurrences' | 'firstSeenRunId' | 'lastSeenRunId' | 'createdAt' | 'updatedAt' | 'approvalStatus' | 'verificationStatus'
>;

export function runSupabaseAudit(
  project: ProjectConfig,
  discovery: DiscoveryResult
): { findings: FindingCandidate[]; checksRun: number; checksFailed: number; untestedAreas: string[] } {
  const findings: FindingCandidate[] = [];
  let checksRun = 0;
  let checksFailed = 0;

  // 1. Check tables missing RLS
  const sensitiveTables = new Set([
    'profiles',
    'roadmap_nodes',
    'mission_tasks',
    'hackathons',
    'mentorship_requests',
    'onboarding_records',
    'submissions',
    'student_projects',
    'weekly_reviews',
    'colleges',
    'roadmaps',
    'daily_missions',
  ]);
  for (const table of discovery.database.tables) {
    checksRun++;
    if (!table.rlsEnabled) {
      checksFailed++;
      const isHigh = sensitiveTables.has(table.name);
      const fixSql = `ALTER TABLE public.${table.name} ENABLE ROW LEVEL SECURITY;`;
      findings.push({
        fingerprint: makeFingerprint(['supabase', 'rls-disabled', table.name]),
        category: 'Supabase & Database',
        subcategory: 'Row Level Security',
        title: `RLS not enabled on public.${table.name}`,
        severity: isHigh ? 'P0' : 'P1',
        confidence: 'Confirmed',
        sourceTool: 'supabase-static-sql-auditor',
        specialist: 'AGENT 5: SUPABASE AUDITOR',
        affectedFile: table.sourceFile,
        lineNumber: table.lineNumber,
        evidence: `CREATE TABLE public.${table.name} found at ${table.sourceFile}:${table.lineNumber} without a matching ALTER TABLE public.${table.name} ENABLE ROW LEVEL SECURITY statement in migration SQL.`,
        screenshots: [],
        reproductionInstructions: `Inspect ${table.sourceFile} around line ${table.lineNumber} and verify RLS status in Supabase Dashboard -> Database -> Tables -> ${table.name}.`,
        expectedBehavior: `Row Level Security should be enabled on public.${table.name} with least-privilege policies for SELECT/INSERT/UPDATE/DELETE.`,
        actualBehavior: `No ENABLE ROW LEVEL SECURITY DDL exists in the repository schema for public.${table.name}; anon/authenticated clients with the public anon key may read or mutate rows directly via PostgREST.`,
        rootCause: `Missing ALTER TABLE ... ENABLE ROW LEVEL SECURITY statement and ownership policies in migration script.`,
        recommendedFix: `Enable RLS on public.${table.name} and add explicit ownership/role policies. (Requires manual DB review before applying to production.)`,
        regressionTest: `Verify User A cannot SELECT/UPDATE/DELETE User B's rows in public.${table.name} via Supabase REST API using dedicated test identities.`,
        proposedPatch: {
          file: table.sourceFile,
          targetSnippet: `ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;`,
          replacementSnippet: `ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;\n${fixSql}`,
          diff: makeUnifiedDiff(table.sourceFile, `-- Missing RLS on ${table.name}`, fixSql),
          sideEffects: `Queries without matching RLS policies will be denied until explicit policies are added. Verify service_role backend queries still function.`,
          risk: 'RESTRICTED',
          restrictedReason: 'Database RLS policy changes require separate explicit human approval and staging verification before production execution.',
          autoApplicable: false,
        },
      });
    }

    // 2. Check permissive policies (USING (true) / WITH CHECK (true))
    for (const pol of table.policies) {
      checksRun++;
      const usingAll = (pol.usingExpr || '').trim().toLowerCase() === 'true';
      const checkAll = (pol.checkExpr || '').trim().toLowerCase() === 'true';
      const isWriteCmd = ['ALL', 'INSERT', 'UPDATE', 'DELETE'].includes(pol.command);

      if (isWriteCmd && (usingAll || checkAll)) {
        checksFailed++;
        findings.push({
          fingerprint: makeFingerprint(['supabase', 'permissive-write-policy', table.name, pol.name]),
          category: 'Supabase & Database',
          subcategory: 'Overly Permissive RLS Policy',
          title: `Overly permissive ${pol.command} policy "${pol.name}" on public.${table.name}`,
          severity: 'P0',
          confidence: 'Confirmed',
          sourceTool: 'supabase-static-sql-auditor',
          specialist: 'AGENT 5: SUPABASE AUDITOR',
          affectedFile: table.sourceFile,
          lineNumber: table.lineNumber,
          evidence: `Policy "${pol.name}" on public.${table.name} uses FOR ${pol.command} with USING (${pol.usingExpr || 'none'}) / WITH CHECK (${pol.checkExpr || 'none'}).`,
          screenshots: [],
          reproductionInstructions: `Inspect policy "${pol.name}" on public.${table.name} in SQL migrations and test write access with a non-owner/anon test session.`,
          expectedBehavior: `Write policies (${pol.command}) must restrict rows to the authenticated owner (e.g., auth.uid() = user_id) or verified admin role.`,
          actualBehavior: `USING (true) permits ANY caller with the public anon key to modify or delete records in public.${table.name}.`,
          rootCause: `Development placeholder policy left enabled in migration SQL.`,
          recommendedFix: `Restrict policy to owner/role check: auth.uid() = user_id (or appropriate admin claim) and add WITH CHECK clause.`,
          regressionTest: `Attempt UPDATE/DELETE on another user's row in public.${table.name} as User B and confirm 0 rows affected / 403 denied.`,
          proposedPatch: {
            file: table.sourceFile,
            targetSnippet: `CREATE POLICY "${pol.name}"`,
            replacementSnippet: `-- Replace USING (true) with owner check: USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)`,
            diff: makeUnifiedDiff(
              table.sourceFile,
              `CREATE POLICY "${pol.name}" ON public.${table.name} FOR ${pol.command} USING (true);`,
              `CREATE POLICY "${pol.name}" ON public.${table.name} FOR ${pol.command} USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);`
            ),
            sideEffects: `Non-owner writes will be blocked. Ensure table has user_id populated for legitimate mentor/admin flows.`,
            risk: 'RESTRICTED',
            restrictedReason: 'Database RLS policy changes require separate explicit human approval.',
            autoApplicable: false,
          },
        });
      } else if (table.name === 'profiles' && pol.command === 'SELECT' && usingAll) {
        checksFailed++;
        findings.push({
          fingerprint: makeFingerprint(['supabase', 'profiles-public-select', pol.name]),
          category: 'Supabase & Database',
          subcategory: 'Data Exposure via RLS',
          title: `public.profiles SELECT policy "${pol.name}" exposes all user rows (USING true)`,
          severity: 'P1',
          confidence: 'Confirmed',
          sourceTool: 'supabase-static-sql-auditor',
          specialist: 'AGENT 5: SUPABASE AUDITOR',
          affectedFile: table.sourceFile,
          lineNumber: table.lineNumber,
          evidence: `Policy "${pol.name}" on public.profiles grants SELECT USING (true), exposing columns such as email, role, mentor_linkedin, and profile details to any anon client.`,
          screenshots: [],
          reproductionInstructions: `Query public.profiles with the publishable anon key without authentication in staging.`,
          expectedBehavior: `Users should only read their own private profile columns (auth.uid() = id); public portfolio pages (/u/:username) should read from a limited public view excluding email and internal metadata.`,
          actualBehavior: `Full profiles table rows are selectable by anyone.`,
          rootCause: `Broad USING (true) SELECT policy applied to public.profiles instead of splitting private profile fields from a public portfolio view.`,
          recommendedFix: `Restrict SELECT on public.profiles to auth.uid() = id (and admin role), and create a public_profiles view exposing only non-PII fields for /u/:username.`,
          regressionTest: `Confirm unauthenticated SELECT on public.profiles cannot return email addresses of other users.`,
          proposedPatch: {
            file: table.sourceFile,
            targetSnippet: `USING (true);`,
            replacementSnippet: `USING (auth.uid() = id);`,
            diff: makeUnifiedDiff(
              table.sourceFile,
              `CREATE POLICY "${pol.name}" ON public.profiles FOR SELECT USING (true);`,
              `CREATE POLICY "${pol.name}" ON public.profiles FOR SELECT USING (auth.uid() = id);`
            ),
            sideEffects: `Public portfolio /u/:username must switch to a dedicated non-PII public view or backend endpoint.`,
            risk: 'RESTRICTED',
            restrictedReason: 'Database RLS policy changes require separate explicit human approval.',
            autoApplicable: false,
          },
        });
      }
    }
  }

  // 3. Check SECURITY DEFINER functions missing search_path
  for (const fn of discovery.database.functions) {
    checksRun++;
    if (fn.securityDefiner && !fn.hasSearchPath) {
      checksFailed++;
      findings.push({
        fingerprint: makeFingerprint(['supabase', 'secdef-search-path', fn.name, fn.sourceFile]),
        category: 'Supabase & Database',
        subcategory: 'Database Function Security',
        title: `SECURITY DEFINER function public.${fn.name}() missing fixed search_path`,
        severity: 'P1',
        confidence: 'Confirmed',
        sourceTool: 'supabase-static-sql-auditor',
        specialist: 'AGENT 5: SUPABASE AUDITOR',
        affectedFile: fn.sourceFile,
        lineNumber: fn.lineNumber,
        evidence: `public.${fn.name}() at ${fn.sourceFile}:${fn.lineNumber} is declared SECURITY DEFINER without SET search_path = public, pg_temp.`,
        screenshots: [],
        reproductionInstructions: `Run Supabase Database Linter or inspect ${fn.sourceFile}:${fn.lineNumber}.`,
        expectedBehavior: `All SECURITY DEFINER functions must pin search_path (e.g. SET search_path = public, pg_temp) to prevent schema-shadowing attacks.`,
        actualBehavior: `Function executes with definer privileges using caller-mutable search_path.`,
        rootCause: `SET search_path omitted when authoring trigger function.`,
        recommendedFix: `Add SET search_path = public, pg_temp to the function definition.`,
        regressionTest: `Verify Supabase linter reports zero function_search_path_mutable warnings for public.${fn.name}.`,
      });
    }
  }

  // 4. Inspect SQL triggers for trusting client-supplied role metadata (privilege escalation!)
  for (const sqlRel of discovery.database.sqlFiles) {
    const sqlFull = path.join(project.repoPath, sqlRel);
    if (!fs.existsSync(sqlFull)) continue;
    const content = fs.readFileSync(sqlFull, 'utf-8');
    checksRun++;
    const hasBlindRoleTrust =
      /COALESCE\s*\(\s*NEW\.raw_user_meta_data\s*->>\s*'role'/i.test(content) ||
      (/raw_user_meta_data\s*->>\s*'role'/i.test(content) && !/CASE[\s\S]{0,120}raw_user_meta_data\s*->>\s*'role'[\s\S]{0,120}ELSE\s+'student'/i.test(content));
    if (hasBlindRoleTrust) {
      checksFailed++;
      const lineIdx = content.split('\n').findIndex((l) => /raw_user_meta_data\s*->>\s*'role'/i.test(l));
      findings.push({
        fingerprint: makeFingerprint(['supabase', 'role-metadata-escalation', sqlRel]),
        category: 'Auth & Authorization',
        subcategory: 'Privilege Escalation',
        title: `Signup trigger trusts user-supplied raw_user_meta_data->>'role'`,
        severity: 'P0',
        confidence: 'Confirmed',
        sourceTool: 'supabase-static-sql-auditor',
        specialist: 'AGENT 5: SUPABASE AUDITOR',
        affectedFile: sqlRel,
        lineNumber: lineIdx + 1,
        evidence: `${sqlRel}:${lineIdx + 1} assigns profile role directly from NEW.raw_user_meta_data->>'role' without restricting allowed self-signup roles.`,
        screenshots: [],
        reproductionInstructions: `Inspect handle_new_user() in ${sqlRel} around line ${lineIdx + 1}. A user registering via Supabase Auth can pass metadata { role: 'super_admin' } unless restricted server-side.`,
        expectedBehavior: `Public signup triggers must assign 'student' by default (or allowlist only safe self-signup roles such as 'student' and pending 'mentor'), never trusting 'admin', 'college_admin', or 'super_admin' from client metadata.`,
        actualBehavior: `Any client-supplied role string passing the CHECK constraint is inserted directly into public.profiles.role, and approved immediately if not 'mentor'.`,
        rootCause: `Missing server-side allowlist inside SECURITY DEFINER trigger handle_new_user().`,
        recommendedFix: `Allowlist only 'student' (default) and 'mentor' (with verification_status='pending'); assign privileged roles exclusively through admin service-role actions.`,
        regressionTest: `Register a test account with raw_user_meta_data={role:'super_admin'} in staging and verify resulting profile role is 'student'.`,
        proposedPatch: {
          file: sqlRel,
          targetSnippet: `assigned_role := COALESCE(NEW.raw_user_meta_data->>'role', 'student');`,
          replacementSnippet: `assigned_role := CASE WHEN NEW.raw_user_meta_data->>'role' = 'mentor' THEN 'mentor' ELSE 'student' END;`,
          diff: makeUnifiedDiff(
            sqlRel,
            `assigned_role := COALESCE(NEW.raw_user_meta_data->>'role', 'student');`,
            `assigned_role := CASE WHEN NEW.raw_user_meta_data->>'role' = 'mentor' THEN 'mentor' ELSE 'student' END;`
          ),
          sideEffects: `New self-signups can only be 'student' or pending 'mentor'. Admin accounts must be provisioned via server script or Supabase Dashboard.`,
          risk: 'RESTRICTED',
          restrictedReason: 'Authentication / database trigger changes require separate explicit human approval.',
          autoApplicable: false,
        },
      });
    }
  }

  // 5. Verify service_role key never appears in frontend files or hardcoded fallbacks
  const allCode = listFilesRecursive(project.repoPath, { exts: ['.ts', '.tsx', '.js', '.jsx'] });
  for (const file of allCode) {
    const rel = path.relative(project.repoPath, file);
    const isClient = rel.startsWith('client/');
    const lines = fs.readFileSync(file, 'utf-8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (isClient && /SERVICE_ROLE/i.test(line)) {
        checksRun++;
        checksFailed++;
        findings.push({
          fingerprint: makeFingerprint(['supabase', 'client-service-role', rel, i + 1]),
          category: 'Supabase & Database',
          subcategory: 'Credential Exposure',
          title: `Reference to Supabase service_role found in client code`,
          severity: 'P0',
          confidence: 'Confirmed',
          sourceTool: 'supabase-static-sql-auditor',
          specialist: 'AGENT 5: SUPABASE AUDITOR',
          affectedFile: rel,
          lineNumber: i + 1,
          evidence: `Client file ${rel}:${i + 1} references SERVICE_ROLE.`,
          screenshots: [],
          reproductionInstructions: `Inspect ${rel}:${i + 1}.`,
          expectedBehavior: `Client bundles must only ever use the publishable/anon key.`,
          actualBehavior: `SERVICE_ROLE identifier detected in frontend source.`,
          rootCause: `Server credential leaked into frontend code.`,
          recommendedFix: `Remove all service_role usage from client code and route privileged operations through authenticated server endpoints.`,
          regressionTest: `Search built client/dist/assets/*.js for service_role JWT claims and confirm 0 matches.`,
        });
      }
      // Check hardcoded JWT with service_role payload (decoded safely without printing secret!)
      const jwtMatch = line.match(/eyJ[A-Za-z0-9_-]{8,}\.([A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/);
      if (jwtMatch) {
        checksRun++;
        try {
          const payloadJson = Buffer.from(jwtMatch[1], 'base64url').toString('utf-8');
          const payload = JSON.parse(payloadJson);
          if (payload.role === 'service_role') {
            checksFailed++;
            findings.push({
              fingerprint: makeFingerprint(['supabase', 'hardcoded-service-role-jwt', rel]),
              category: 'Supabase & Database',
              subcategory: 'Hardcoded Secret',
              title: `Hardcoded Supabase service_role JWT committed in ${rel}`,
              severity: 'P0',
              confidence: 'Confirmed',
              sourceTool: 'supabase-static-sql-auditor',
              specialist: 'AGENT 5: SUPABASE AUDITOR',
              affectedFile: rel,
              lineNumber: i + 1,
              evidence: `A JWT containing claim role="service_role" for ref="${payload.ref || 'unknown'}" is hardcoded as a fallback at ${rel}:${i + 1}. (Token value redacted: [REDACTED_JWT])`,
              screenshots: [],
              reproductionInstructions: `Open ${rel} line ${i + 1}. The fallback credential bypasses all Supabase Row Level Security policies if exposed or leaked.`,
              expectedBehavior: `SUPABASE_SERVICE_ROLE_KEY must be loaded strictly from server environment variables with no hardcoded fallback. Rotate the exposed key immediately in Supabase Dashboard.`,
              actualBehavior: `Live service_role JWT is embedded directly in source code.`,
              rootCause: `Convenience fallback added during local development and committed to the repository.`,
              recommendedFix: `1) Rotate the service_role key in Supabase Dashboard immediately. 2) Remove the hardcoded fallback string and fail fast or run degraded when process.env.SUPABASE_SERVICE_ROLE_KEY is absent.`,
              regressionTest: `Run secret scanner across repo and git history confirming zero service_role JWT literals.`,
              proposedPatch: {
                file: rel,
                targetSnippet: line.trim(),
                replacementSnippet: `  process.env.SUPABASE_ANON_KEY || '';`,
                diff: makeUnifiedDiff(rel, line.trim(), `  process.env.SUPABASE_ANON_KEY || '';`),
                sideEffects: `Server requires SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY) to be supplied via server/.env or Vercel environment settings.`,
                risk: 'RESTRICTED',
                restrictedReason: 'Credential removal & rotation requires explicit approval plus setting environment variables in Vercel/server/.env.',
                autoApplicable: false,
              },
            });
          } else if (payload.role === 'anon' && isClient) {
            findings.push({
              fingerprint: makeFingerprint(['supabase', 'hardcoded-anon-fallback', rel]),
              category: 'Supabase & Database',
              subcategory: 'Configuration Hygiene',
              title: `Hardcoded Supabase anon key fallback in ${rel}`,
              severity: 'P3',
              confidence: 'Confirmed',
              sourceTool: 'supabase-static-sql-auditor',
              specialist: 'AGENT 5: SUPABASE AUDITOR',
              affectedFile: rel,
              lineNumber: i + 1,
              evidence: `Hardcoded public anon JWT fallback found at ${rel}:${i + 1} (value redacted). Note: anon/publishable keys are intentionally public when protected by strong RLS, NOT equivalent to service_role keys.`,
              screenshots: [],
              reproductionInstructions: `Inspect ${rel}:${i + 1}.`,
              expectedBehavior: `Environment-driven configuration via VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY with clear setup state when unset.`,
              actualBehavior: `Falls back silently to a hardcoded Supabase project ref "${payload.ref || 'unknown'}".`,
              rootCause: `Hardcoded defaults used for zero-config previews.`,
              recommendedFix: `Require VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY via env configuration so staging and production never accidentally talk to the same DB.`,
              regressionTest: `Build client with missing env vars and verify clean misconfiguration state instead of silent live-DB fallback.`,
            });
          }
        } catch {
          // ignore non-JSON base64 segment
        }
      }
    }
  }

  return {
    findings,
    checksRun,
    checksFailed,
    untestedAreas: [
      'Live cross-user RLS verification (User A vs User B) requires dedicated staging test accounts & live Supabase credentials.',
      'Supabase CLI `db lint` unavailable locally because `supabase` CLI is not installed on host.',
      'Storage bucket policies require live Supabase project API inspection.',
    ],
  };
}
