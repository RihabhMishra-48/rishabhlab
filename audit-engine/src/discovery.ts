import fs from 'fs';
import path from 'path';
import { DiscoveryResult, ProjectConfig } from './types';
import { isGitRepo, listFilesRecursive } from './utils';

function readJsonSafe(filePath: string): Record<string, any> | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return null;
  }
}

export function discoverApplication(project: ProjectConfig): DiscoveryResult {
  const root = project.repoPath;
  const clientDir = project.clientDir ? path.join(root, project.clientDir) : fs.existsSync(path.join(root, 'client')) ? path.join(root, 'client') : root;
  const serverDir = project.serverDir ? path.join(root, project.serverDir) : fs.existsSync(path.join(root, 'server')) ? path.join(root, 'server') : undefined;

  const rootPkg = readJsonSafe(path.join(root, 'package.json')) || {};
  const clientPkg = readJsonSafe(path.join(clientDir, 'package.json')) || rootPkg;
  const serverPkg = serverDir ? readJsonSafe(path.join(serverDir, 'package.json')) || {} : {};

  const clientDeps = { ...(clientPkg.dependencies || {}), ...(clientPkg.devDependencies || {}) };
  const serverDeps = { ...(serverPkg.dependencies || {}), ...(serverPkg.devDependencies || {}) };

  // Package manager
  let packageManager = 'npm';
  if (fs.existsSync(path.join(root, 'pnpm-lock.yaml'))) packageManager = 'pnpm';
  else if (fs.existsSync(path.join(root, 'yarn.lock'))) packageManager = 'yarn';
  else if (fs.existsSync(path.join(root, 'bun.lockb'))) packageManager = 'bun';

  // Deployment configs
  const deploymentConfig = ['vercel.json', 'client/vercel.json', 'netlify.toml', 'Dockerfile', 'render.yaml'].filter((f) =>
    fs.existsSync(path.join(root, f))
  );

  // Env var names ONLY (never read values from real .env files)
  const envVarNames = new Set<string>();
  const codeFiles = listFilesRecursive(root, { exts: ['.ts', '.tsx', '.js', '.jsx', '.mjs'] });
  for (const file of codeFiles) {
    const content = fs.readFileSync(file, 'utf-8');
    for (const m of content.matchAll(/(?:import\.meta\.env|process\.env)\.([A-Z][A-Z0-9_]+)/g)) {
      envVarNames.add(m[1]);
    }
  }
  for (const envEx of ['.env.example', 'client/.env.example', 'server/.env.example']) {
    const p = path.join(root, envEx);
    if (fs.existsSync(p)) {
      const content = fs.readFileSync(p, 'utf-8');
      for (const line of content.split('\n')) {
        const m = line.match(/^([A-Z][A-Z0-9_]+)=/);
        if (m) envVarNames.add(m[1]);
      }
    }
  }

  // State management & styling detection
  const stateManagement: string[] = [];
  if (fs.existsSync(path.join(clientDir, 'src/context'))) stateManagement.push('React Context');
  if (clientDeps['zustand']) stateManagement.push('Zustand');
  if (clientDeps['@reduxjs/toolkit'] || clientDeps['redux']) stateManagement.push('Redux');
  if (clientDeps['@tanstack/react-query']) stateManagement.push('React Query');

  const styling: string[] = [];
  if (clientDeps['tailwindcss']) styling.push(`Tailwind CSS (${clientDeps['tailwindcss']})`);
  if (clientDeps['framer-motion']) styling.push(`Framer Motion (${clientDeps['framer-motion']})`);
  if (clientDeps['lucide-react']) styling.push(`Lucide Icons (${clientDeps['lucide-react']})`);

  // Routes from React Router
  const routes: DiscoveryResult['routes'] = [];
  const routeSeen = new Set<string>();
  const appFiles = ['src/App.tsx', 'src/App.jsx', 'src/routes.tsx'].map((r) => path.join(clientDir, r)).filter((p) => fs.existsSync(p));
  for (const appFile of appFiles) {
    const content = fs.readFileSync(appFile, 'utf-8');
    const lines = content.split('\n');
    let inProtectedBlock = false;
    let protectedDepth = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('<Route element={<ProtectedRoute')) {
        inProtectedBlock = true;
        protectedDepth = 1;
        continue;
      }
      if (inProtectedBlock && line.includes('</Route>')) {
        protectedDepth -= 1;
        if (protectedDepth <= 0) inProtectedBlock = false;
      }
      if (inProtectedBlock && line.includes('<Route') && line.includes('element={<ProtectedRoute')) {
        protectedDepth += 1;
      }

      const routeMatch = line.match(/path="([^"]+)"/);
      if (!routeMatch) continue;
      const routePath = routeMatch[1];
      if (routePath === '*' || routeSeen.has(routePath)) continue;
      routeSeen.add(routePath);

      const rawTagLines: string[] = [line];
      let k = i;
      while (!rawTagLines[rawTagLines.length - 1].includes('/>') && !rawTagLines[rawTagLines.length - 1].includes('</Route>') && k < i + 6 && k + 1 < lines.length) {
        k++;
        rawTagLines.push(lines[k]);
        if (lines[k].includes('path="') && k > i) break;
      }
      const windowText = rawTagLines.join(' ');
      const compMatch = windowText.match(/<([A-Z][A-Za-z0-9]+)\b/);
      const rolesMatch = windowText.match(/allowedRoles=\{\[([^\]]+)\]\}/);
      const roles = rolesMatch
        ? rolesMatch[1]
            .split(',')
            .map((s) => s.replace(/['"\s]/g, ''))
            .filter(Boolean)
        : undefined;
      const authReq =
        inProtectedBlock ||
        windowText.includes('ProtectedRoute') ||
        Boolean(roles && roles.length > 0);
      const isNavigateOnly = /element=\{<Navigate\b/.test(line);

      routes.push({
        path: routePath,
        component: isNavigateOnly ? 'Navigate (Redirect)' : compMatch?.[1] === 'ProtectedRoute' ? windowText.match(/<([A-Z][A-Za-z0-9]+)\s*\/>/)?.[1] || 'ProtectedRoute' : compMatch?.[1],
        authRequired: authReq,
        roles,
        source: 'static',
      });
    }
  }

  // Server API Endpoints
  const apiEndpoints: DiscoveryResult['apiEndpoints'] = [];
  if (serverDir && fs.existsSync(path.join(serverDir, 'src'))) {
    const serverFiles = listFilesRecursive(path.join(serverDir, 'src'), { exts: ['.ts', '.js'] });
    const mountMap = new Map<string, string>();
    const indexFile = path.join(serverDir, 'src/index.ts');
    if (fs.existsSync(indexFile)) {
      const idx = fs.readFileSync(indexFile, 'utf-8');
      const importMap = new Map<string, string>();
      for (const m of idx.matchAll(/import\s+(\w+)\s+from\s+['"]\.\/routes\/([^'"]+)['"]/g)) {
        importMap.set(m[1], m[2]);
      }
      for (const m of idx.matchAll(/app\.use\(\s*['"]([^'"]+)['"]\s*,\s*(\w+)\s*\)/g)) {
        const routeFile = importMap.get(m[2]);
        if (routeFile) mountMap.set(routeFile, m[1]);
      }
    }

    for (const file of serverFiles) {
      if (!file.includes(`${path.sep}routes${path.sep}`)) continue;
      const rel = path.relative(root, file);
      const baseName = path.basename(file, path.extname(file));
      const prefix = mountMap.get(baseName) || `/api/${baseName.replace(/Routes$/, '').toLowerCase()}`;
      const lines = fs.readFileSync(file, 'utf-8').split('\n');
      const fileHasGlobalAuth = lines.some((l) => /router\.use\(\s*(authenticate|protect|requireAuth|verifyAuth)/.test(l));
      for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(/router\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"](.*)$/);
        if (!m) continue;
        const rest = m[3] || '';
        const hasAuthMiddleware = fileHasGlobalAuth || /(authenticate|protect|requireAuth|requireRole|authorize|verifyToken|verifyAuth)/.test(rest);
        apiEndpoints.push({
          method: m[1].toUpperCase(),
          path: `${prefix}${m[2] === '/' ? '' : m[2]}`,
          file: rel,
          line: i + 1,
          hasAuthMiddleware,
        });
      }
    }
  }

  // Features grouped from pages directory
  const features: DiscoveryResult['features'] = [];
  const pagesDir = path.join(clientDir, 'src/pages');
  if (fs.existsSync(pagesDir)) {
    const pageFiles = listFilesRecursive(pagesDir, { exts: ['.tsx', '.jsx'] });
    const groups = new Map<string, string[]>();
    for (const pf of pageFiles) {
      const rel = path.relative(pagesDir, pf);
      const area = rel.includes(path.sep) ? rel.split(path.sep)[0] : 'core';
      if (!groups.has(area)) groups.set(area, []);
      groups.get(area)!.push(path.relative(root, pf));
    }
    for (const [area, files] of groups.entries()) {
      const matchedApis = apiEndpoints
        .filter((e) => e.path.toLowerCase().includes(area.toLowerCase().replace(/s$/, '')))
        .map((e) => `${e.method} ${e.path}`);
      features.push({
        name: area.charAt(0).toUpperCase() + area.slice(1).replace(/-/g, ' '),
        area,
        files,
        apiEndpoints: matchedApis.slice(0, 12),
        description: `Discovered ${files.length} page component(s) under ${path.relative(root, pagesDir)}/${area}.`,
      });
    }
  }

  // Database SQL discovery
  const sqlFiles = listFilesRecursive(root, { exts: ['.sql'] }).filter((f) => !f.includes('seed_coding_problems'));
  const tablesMap = new Map<string, DiscoveryResult['database']['tables'][number]>();
  const functionsList: DiscoveryResult['database']['functions'] = [];

  for (const sqlPath of sqlFiles) {
    const rel = path.relative(root, sqlPath);
    const content = fs.readFileSync(sqlPath, 'utf-8');
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const tblMatch = line.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-zA-Z0-9_]+)\s*\(/i);
      if (tblMatch) {
        const name = tblMatch[1].toLowerCase();
        const blockLines: string[] = [];
        let j = i + 1;
        while (j < lines.length && !lines[j].trim().startsWith(');')) {
          blockLines.push(lines[j].trim());
          j++;
        }
        const cols = blockLines
          .filter((l) => l && !l.startsWith('--') && !/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)/i.test(l))
          .map((l) => l.split(/\s+/)[0])
          .filter(Boolean);
        const fks = blockLines
          .filter((l) => /REFERENCES\s+/i.test(l))
          .map((l) => l.replace(/,$/, ''));
        if (!tablesMap.has(name)) {
          tablesMap.set(name, {
            name,
            rlsEnabled: false,
            policies: [],
            columns: cols,
            foreignKeys: fks,
            lineNumber: i + 1,
            sourceFile: rel,
          });
        } else {
          const t = tablesMap.get(name)!;
          if (t.columns.length === 0) t.columns = cols;
        }
      }

      const rlsMatch = line.match(/ALTER\s+TABLE\s+(?:public\.)?([a-zA-Z0-9_]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/i);
      if (rlsMatch) {
        const name = rlsMatch[1].toLowerCase();
        const t = tablesMap.get(name);
        if (t) t.rlsEnabled = true;
      }

      const polMatch = line.match(/CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+(?:public\.)?([a-zA-Z0-9_]+)/i);
      if (polMatch) {
        const polName = polMatch[1];
        const tblName = polMatch[2].toLowerCase();
        const stmt = lines.slice(i, Math.min(i + 5, lines.length)).join(' ').replace(/\s+/g, ' ');
        const cmdMatch = stmt.match(/FOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)/i);
        const usingMatch = stmt.match(/USING\s*\(([^)]+)\)/i);
        const checkMatch = stmt.match(/WITH\s+CHECK\s*\(([^)]+)\)/i);
        if (!tablesMap.has(tblName)) {
          tablesMap.set(tblName, {
            name: tblName,
            rlsEnabled: false,
            policies: [],
            columns: [],
            foreignKeys: [],
            lineNumber: i + 1,
            sourceFile: rel,
          });
        }
        tablesMap.get(tblName)!.policies.push({
          name: polName,
          command: (cmdMatch?.[1] || 'UNKNOWN').toUpperCase(),
          usingExpr: usingMatch?.[1]?.trim(),
          checkExpr: checkMatch?.[1]?.trim(),
        });
      }

      const fnMatch = line.match(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([a-zA-Z0-9_]+)\s*\(/i);
      if (fnMatch) {
        const fnBody = lines.slice(i, Math.min(i + 45, lines.length)).join('\n');
        const endIdx = fnBody.indexOf('$$;');
        const scoped = endIdx >= 0 ? fnBody.slice(0, endIdx + 3) : fnBody;
        functionsList.push({
          name: fnMatch[1],
          securityDefiner: /SECURITY\s+DEFINER/i.test(scoped),
          hasSearchPath: /SET\s+search_path/i.test(scoped),
          sourceFile: rel,
          lineNumber: i + 1,
        });
      }
    }
  }

  const edgeFnDir = path.join(root, 'supabase/functions');
  const edgeFunctions = fs.existsSync(edgeFnDir)
    ? fs.readdirSync(edgeFnDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];

  // Integrations
  const integrations: DiscoveryResult['integrations'] = [];
  const allDeps = { ...clientDeps, ...serverDeps };
  const intSpecs: { name: string; type: string; pkgs: string[]; envHints: string[] }[] = [
    { name: 'Supabase', type: 'Database & Auth', pkgs: ['@supabase/supabase-js'], envHints: ['SUPABASE_URL', 'VITE_SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'] },
    { name: 'Google Gemini AI', type: 'LLM / AI', pkgs: ['@google/genai'], envHints: ['GEMINI_API_KEY'] },
    { name: 'PyCode', type: 'External Learning Hub', pkgs: [], envHints: ['PYCODE_BASE_URL', 'VITE_PYCODE_BASE_URL', 'PYCODE_API_KEY'] },
    { name: 'Resend', type: 'Transactional Email', pkgs: ['resend'], envHints: ['RESEND_API_KEY'] },
    { name: 'Nodemailer', type: 'SMTP Email', pkgs: ['nodemailer'], envHints: ['SMTP_HOST', 'SMTP_USER', 'EMAIL_USER'] },
    { name: 'MongoDB / Mongoose (legacy)', type: 'Database (check if unused)', pkgs: ['mongoose', 'mongodb-memory-server'], envHints: ['MONGO_URI', 'MONGODB_URI'] },
    { name: 'Monaco Editor', type: 'Code IDE Component', pkgs: ['@monaco-editor/react'], envHints: [] },
    { name: 'Vercel', type: 'Deployment / Serverless', pkgs: [], envHints: ['VERCEL'] },
  ];
  for (const spec of intSpecs) {
    const hasPkg = spec.pkgs.some((p) => Boolean(allDeps[p]));
    const matchingEnv = spec.envHints.filter((e) => envVarNames.has(e));
    if (hasPkg || matchingEnv.length > 0 || (spec.name === 'Vercel' && deploymentConfig.some((d) => d.includes('vercel')))) {
      const evidenceFiles = codeFiles
        .filter((f) => {
          const nameHit = f.toLowerCase().includes(spec.name.split(' ')[0].toLowerCase());
          return nameHit;
        })
        .slice(0, 5)
        .map((f) => path.relative(root, f));
      integrations.push({
        name: spec.name,
        type: spec.type,
        evidenceFiles,
        envVars: matchingEnv,
      });
    }
  }

  return {
    discoveredAt: new Date().toISOString(),
    app: {
      name: rootPkg.name || path.basename(root),
      reactVersion: clientDeps['react'],
      viteVersion: clientDeps['vite'],
      typescriptVersion: clientDeps['typescript'] || serverDeps['typescript'],
      packageManager,
      hasClientServerSplit: Boolean(serverDir),
      hasGitRepo: isGitRepo(root),
      clientDependencies: clientDeps,
      serverDependencies: serverDeps,
      envVarNames: Array.from(envVarNames).sort(),
      deploymentConfig,
      stateManagement,
      styling,
    },
    routes,
    features,
    database: {
      sqlFiles: sqlFiles.map((s) => path.relative(root, s)),
      tables: Array.from(tablesMap.values()),
      functions: functionsList,
      edgeFunctions,
    },
    integrations,
    apiEndpoints,
  };
}

export function writeInventoryMarkdown(discovery: DiscoveryResult, outDir: string): string[] {
  fs.mkdirSync(outDir, { recursive: true });
  const written: string[] = [];

  const appMd = `# Application Inventory

- **Name**: \`${discovery.app.name}\`
- **Discovered At**: ${discovery.discoveredAt}
- **React**: \`${discovery.app.reactVersion || 'unknown'}\`
- **Vite**: \`${discovery.app.viteVersion || 'unknown'}\`
- **TypeScript**: \`${discovery.app.typescriptVersion || 'unknown'}\`
- **Package Manager**: \`${discovery.app.packageManager}\`
- **Client/Server Split**: ${discovery.app.hasClientServerSplit ? 'Yes' : 'No'}
- **Git Repository Initialized**: ${discovery.app.hasGitRepo ? 'Yes' : 'No'}
- **Deployment Config**: ${discovery.app.deploymentConfig.map((d) => `\`${d}\``).join(', ') || 'none'}
- **State Management**: ${discovery.app.stateManagement.join(', ') || 'local state'}
- **Styling**: ${discovery.app.styling.join(', ') || 'custom CSS'}

## Environment Variable Names (Values Never Read)
${discovery.app.envVarNames.map((v) => `- \`${v}\``).join('\n')}

## Client Dependencies (${Object.keys(discovery.app.clientDependencies).length})
${Object.entries(discovery.app.clientDependencies).map(([k, v]) => `- \`${k}\`: \`${v}\``).join('\n')}

## Server Dependencies (${Object.keys(discovery.app.serverDependencies).length})
${Object.entries(discovery.app.serverDependencies).map(([k, v]) => `- \`${k}\`: \`${v}\``).join('\n')}
`;
  const appPath = path.join(outDir, 'APPLICATION_INVENTORY.md');
  fs.writeFileSync(appPath, appMd, 'utf-8');
  written.push(appPath);

  const routeMd = `# Route Inventory

Total static routes discovered: **${discovery.routes.length}**

| Route Path | Component | Auth Required | Allowed Roles | Source |
| :--- | :--- | :---: | :--- | :--- |
${discovery.routes.map((r) => `| \`${r.path}\` | \`${r.component || '-'}\` | ${r.authRequired ? 'Yes' : 'No'} | ${r.roles?.join(', ') || (r.authRequired ? 'any authenticated' : 'public')} | ${r.source} |`).join('\n')}

## Backend API Endpoints (${discovery.apiEndpoints.length})

| Method | Path | Auth Middleware Detected | File |
| :--- | :--- | :---: | :--- |
${discovery.apiEndpoints.map((e) => `| \`${e.method}\` | \`${e.path}\` | ${e.hasAuthMiddleware ? 'Yes' : 'No (verify)'} | \`${e.file}:${e.line}\` |`).join('\n')}
`;
  const routePath = path.join(outDir, 'ROUTE_INVENTORY.md');
  fs.writeFileSync(routePath, routeMd, 'utf-8');
  written.push(routePath);

  const featMd = `# Feature Inventory

| Feature Area | Pages / Files | Matched API Endpoints | Notes |
| :--- | :--- | :--- | :--- |
${discovery.features.map((f) => `| **${f.name}** | ${f.files.map((x) => `\`${x}\``).join('<br>')} | ${f.apiEndpoints.length ? f.apiEndpoints.map((a) => `\`${a}\``).join('<br>') : '-'} | ${f.description} |`).join('\n')}
`;
  const featPath = path.join(outDir, 'FEATURE_INVENTORY.md');
  fs.writeFileSync(featPath, featMd, 'utf-8');
  written.push(featPath);

  const dbMd = `# Database Inventory (Supabase / PostgreSQL)

- **SQL Files Analyzed**: ${discovery.database.sqlFiles.map((s) => `\`${s}\``).join(', ') || 'none'}
- **Edge Functions**: ${discovery.database.edgeFunctions.length ? discovery.database.edgeFunctions.join(', ') : 'none'}

## Tables (${discovery.database.tables.length})

| Table | RLS Enabled | Policies | Source |
| :--- | :---: | :--- | :--- |
${discovery.database.tables.map((t) => `| \`public.${t.name}\` | ${t.rlsEnabled ? 'Yes' : '**NO**'} | ${t.policies.length ? t.policies.map((p) => `${p.command}: \`${p.name}\``).join('<br>') : 'None'} | \`${t.sourceFile}:${t.lineNumber}\` |`).join('\n')}

## Database Functions (${discovery.database.functions.length})

| Function | SECURITY DEFINER | Sets search_path | Source |
| :--- | :---: | :---: | :--- |
${discovery.database.functions.map((fn) => `| \`public.${fn.name}()\` | ${fn.securityDefiner ? '**Yes**' : 'No'} | ${fn.hasSearchPath ? 'Yes' : '**NO**'} | \`${fn.sourceFile}:${fn.lineNumber}\` |`).join('\n')}
`;
  const dbPath = path.join(outDir, 'DATABASE_INVENTORY.md');
  fs.writeFileSync(dbPath, dbMd, 'utf-8');
  written.push(dbPath);

  const intMd = `# Integration Inventory

| Integration | Type | Env Vars | Evidence Files |
| :--- | :--- | :--- | :--- |
${discovery.integrations.map((i) => `| **${i.name}** | ${i.type} | ${i.envVars.map((e) => `\`${e}\``).join(', ') || '-'} | ${i.evidenceFiles.map((e) => `\`${e}\``).join('<br>') || '-'} |`).join('\n')}
`;
  const intPath = path.join(outDir, 'INTEGRATION_INVENTORY.md');
  fs.writeFileSync(intPath, intMd, 'utf-8');
  written.push(intPath);

  return written;
}
