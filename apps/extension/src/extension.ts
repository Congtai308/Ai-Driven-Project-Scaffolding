import { DOC_FILES, makeDoc, runTests, type CaptureGuide } from './projects/handover-action.js';
import type { GuideImages } from './projects/handover.js';
import { fork, spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { readdir, readFile, rm, statfs, writeFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { confirmRescaffold, homeRoute, requestBuild, waitHealthy } from './projects/build-actions.js';
import { readDashboard } from './projects/dashboard.js';
import { cancelDeploy, deployView, lanAddress, runDeployAction } from './projects/deploy-action.js';
import { findRunning, planWeb, signInBroken } from './projects/web-ports.js';
import { resolveInside } from './projects/files.js';
import { readStory, storyReport } from './projects/story.js';
import { freemem, homedir, networkInterfaces, tmpdir, totalmem } from 'node:os';
import * as vscode from 'vscode';
import { captureSite, cdpSiteBrowser, cliSkillSource, exportSrs, findBrowser, nodeShell, parseFind, parseSrsDesign, prepareVps, queryOf, rankFor, toSource } from '@aipco/core/team';
import { addSkillsToKhung, splitWishes } from './projects/add-skill.js';
import { TestsDoc, artifactOf, ARTIFACT_PATHS, BUILTIN_KNOWLEDGE, businessChangeHint, emptySnapshot, findKnowledge, GITHUB_OPTIONS_PATH, GithubOptions, GithubRecord, LLM_AGENTS, LLM_MODELS, MODEL_PRESETS, ModelPreset, type SettingsPatch, type SettingsView, ProjectFile, redact, RunOptions, type KnowledgeSystem, STORE_PATHS, type AiProbe, type EnvReport, type NavFilter, type NewProjectState, type ScreenId, type SkillCandidate, type ToWebview, type UsageLimits, type UsageReport, SRS_STYLE } from '@aipco/contracts';
import { backupAipso, latestBackup, restoreAipso } from './projects/backup.js';
import { createProject, ProjectExistsError } from './projects/create.js';
import { formFromDraft } from './projects/draft.js';
import { ProjectRegistry, sameDir } from './projects/registry.js';
import { replaySnapshot } from './projects/replay.js';
import { recolorProject, addUiPage, approveDesign, approveUi, chooseArch, chooseUi, readProjectView, readUiShots, requestCriticFix, requestUi, saveM2 } from './projects/view.js';
import { approveIntake, cancelChange, openChange, submitChange } from './projects/changes.js';
import { AipsoStore } from './store/aipso-store.js';
import { lockExists } from './store/lock.js';
import { srsPrompt } from './knowledge/srs-prompt.js';
import { LessonStore, lessonsFrom, withLessons } from './knowledge/srs-lessons.js';
import { saveSrs, writeSrs } from './projects/write-srs.js';
import { KnowledgeError, KnowledgeStore } from './knowledge/store.js';
import { initRepo } from './github/git.js';
import { PushError, pushToGithub, type GithubApi } from './github/push.js';
import { scanSecrets } from './github/secret-scan.js';
import { buildGithubView, khungOf, readGithubOptions, type GithubMemo } from './github/view.js';
import { aggregateUsage, blocksNewRun, readCalls } from './usage/usage.js';
import { installCommand } from './env/install.js';
import { defaultExec, runDoctor, type SysInfo } from './env/doctor.js';
import { PanelManager } from './panels/panel-manager.js';
import { routeMessage } from './panels/router.js';
import { SidebarProvider } from './panels/sidebar.js';
import { AutoResume } from './runner/auto-resume.js';
import { choiceAction, restartNow, RunnerHost, type Restart } from './runner/host.js';
import { readAiConfig } from './ai-config.js';
import { adviceMarkdown, askAdvice } from './projects/advice.js';
import { monthBuildTokens, planOf, projectPricing } from './projects/pricing.js';
import { registerUpdater } from './update/vscode-updater.js';

const GB = 1024 ** 3;
const round1 = (n: number) => Math.round(n * 10) / 10;

async function sysInfo(secrets: vscode.SecretStorage): Promise<SysInfo> {
  const dir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? homedir();
  const freeDiskGB = await statfs(dir).then((s) => round1((s.bavail * s.bsize) / GB), () => 0);
  const githubSignedIn = await Promise.resolve(vscode.authentication.getSession('github', ['repo'], { silent: true })).then((s) => !!s, () => false);
  const aiMode = vscode.workspace.getConfiguration('aipso').get<string>('ai.mode') === 'apiKey' ? 'apiKey' : 'subscription';
  const apiKeySet = !!(await secrets.get('aipso.anthropicApiKey'));
  return { totalMemGB: round1(totalmem() / GB), freeMemGB: round1(freemem() / GB), freeDiskGB, editorVersion: vscode.version, editorName: vscode.env.appName, githubSignedIn, aiMode, apiKeySet, browserPath: findBrowser() };
}

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('AIPSO');
  let env: EnvReport | null = null;
  let current: ScreenId = 'M0';

  /** Bộ lọc của lần mở màn gần nhất; gửi một lần kèm trạng thái màn (tab có sẵn: ngay; tab mới: khi webview báo ready). */
  let navFilter: NavFilter | null = null;
  const stateFor = (screen: ScreenId): ToWebview => {
    const f = navFilter;
    navFilter = null;
    return { type: 'state', screen, project: null, env, ...(f ? { filter: f } : {}) };
  };
  const handle = (raw: unknown, screen: ScreenId, reply: (msg: ToWebview) => void) =>
    routeMessage(raw, {
      isTrusted: () => vscode.workspace.isTrusted,
      open: (s, f) => open(s, f),
      openExternal: (url) => void vscode.env.openExternal(vscode.Uri.parse(url)),
      recheck: () => checkEnv(),
      install: (tool) => {
        const term = vscode.window.createTerminal({ name: 'AIPSO: cài đặt', shellPath: 'powershell.exe' });
        term.show();
        term.sendText(installCommand(tool));
      },
      sendState: () => {
        reply(stateFor(screen));
        reply({ type: 'run.snapshot', snapshot: runner.snapshot });
        // Lỗi khi chuẩn bị dữ liệu màn không được nuốt: ghi kênh AIPSO và báo lên màn (trước đây M1 kẹt ở "Đang chuẩn bị form…").
        screenData(screen, reply).catch((e: unknown) => {
          const msg = e instanceof Error ? e.message : String(e);
          log.appendLine(`[${screen}] Lỗi chuẩn bị dữ liệu: ${e instanceof Error ? (e.stack ?? msg) : msg}`);
          reply({ type: 'error', message: `Không mở được màn ${screen}: ${msg}` });
        });
      },
      postError: (message) => reply({ type: 'error', message }),
      log: (m) => log.appendLine(m),
      runDemo: () => runDemo(),
      // Bấm Tạm dừng là muốn dừng thật: bỏ mọi hẹn tự chạy lại đã đặt trước đó.
      pauseRun: () => {
        if (otherRunning()) return;
        restartAfter = null;
        runner.pause();
        void refreshSidebar();
      },
      stopRun: () => {
        if (otherRunning()) return;
        stopNow();
      },
      resumeRun: () => resumeActive(),
      fixCritic: (index) => withActive(async (dir) => {
        if (runner.runningDir && sameDir(runner.runningDir, dir)) return void vscode.window.showInformationMessage('AIPSO: đội Agent đang chạy. Chờ xong hoặc Tạm dừng rồi bấm sửa lỗ hổng.');
        await requestCriticFix(dir, new Date(), index);
        await runProject(dir);
      }),
      cancelAutoResume: async () => {
        autoResume.cancel();
        await postView();
      },
      testAi: () => testAi(),
      setKey: async () => {
        await vscode.commands.executeCommand('aipso.setApiKey');
        await screenData('M7');
        await screenData('M12');
      },
      screenData: (sc) => screenData(sc, reply),
      projectAction: (id, action, sc) => projectAction(id, action, sc),
      m1: (action) => m1Pick(action, reply),
      writeSrs: (name, description) => writeSrsFor(name, description),
      createProject: (draft) => createFromDraft(draft, reply),
      searchSkills: async (query) => reply({ type: 'skills.results', query, ...(await searchSkills(query)) }),
      saveLimits: (l) => saveLimits(l),
      confirmM2: (features, answers, skills) => withActive(async (dir) => {
        await saveM2(dir, features, answers, new Date(), skills);
        await afterChoice(dir);
      }),
      approveDesign: () => withActive(async (dir) => {
        await approveDesign(dir, new Date());
        await afterChoice(dir);
      }),
      choosePattern: (pattern) => withActive(async (dir) => {
        await chooseArch(dir, pattern);
        await afterChoice(dir);
      }),
      // Yêu cầu bổ sung (S2-75): gửi thì chạy ngay (đang chạy thì xếp hàng); duyệt thì chạy tiếp; hủy phải xác nhận.
      change: (action, value) => withActive(async (dir) => {
        if (action === 'submit') {
          const cr = await submitChange(dir, value, new Date(), { backupRoot: registry.backupRoot });
          if (runner.running && !runner.ending) void vscode.window.showInformationMessage(`AIPSO: đã nhận ${cr.id}. Đội Agent đang chạy, ${cr.id} chạy ngay khi xong.`);
          else await (runner.running ? afterChoice(dir) : runProject(dir));
        } else if (action === 'approve') {
          await approveIntake(dir, value, new Date());
          await afterChoice(dir, { stay: true });
        } else {
          if (runner.running && runner.isFor(dir)) return void vscode.window.showWarningMessage('AIPSO: đội Agent đang chạy yêu cầu này. Bấm Tạm dừng rồi hủy.');
          const pick = await vscode.window.showWarningMessage(`Hủy ${value}? Khung về đúng trước yêu cầu bằng commit hoàn tác (lịch sử git vẫn còn); dữ liệu .aipso/ về bản trước yêu cầu.`, { modal: true }, 'Hủy yêu cầu');
          if (pick !== 'Hủy yêu cầu') return;
          await cancelChange(dir, value, new Date());
        }
        await postView();
      }),
      uiShots: (paths) => withActive(async (dir) => reply({ type: 'ui.shots', shots: await readUiShots(dir, paths) })),
      uiColors: (colors) => withActive(async (dir) => {
        // Đang chạy thì Agent UX/UI có thể đang ghi chính các file này: chờ xong.
        if (runner.running && runner.runningDir && sameDir(runner.runningDir, dir)) return void vscode.window.showWarningMessage('AIPSO: đội Agent đang chạy. Chờ xong rồi đổi màu.');
        const browser = findBrowser();
        await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: đổi màu và chụp lại mockup' }, () => recolorProject(dir, colors, { skillsDir: context.asAbsolutePath('skills'), browser }));
        if (!browser) void vscode.window.showWarningMessage('AIPSO: đã đổi màu trong mockup nhưng không có Edge/Chrome để chụp lại, ảnh ở màn này còn màu cũ.');
        await postView();
      }),
      ui: (action, value, scope) => withActive(async (dir) => {
        // M11 "Vẽ thêm" (C3): ghi trang vào danh sách, Agent UX/UI chỉ vẽ trang mới (trang đã vẽ dùng lại).
        if (action === 'addPage' && value) {
          await addUiPage(dir, value);
          await afterChoice(dir, { stay: true });
          return;
        }
        if (action === 'openBrowser') {
          const index = join(dir, '.aipso', 'design', 'ui', 'index.html');
          if (!existsSync(index)) {
            void vscode.window.showWarningMessage('Agent UX/UI chưa ghi trang tổng giao diện. Chờ vẽ xong rồi mở lại.');
            return;
          }
          // openExternal(file:) trên Windows bị mã hóa "d%3A" nên báo không tìm thấy file (0x2): mở thẳng bằng trình duyệt.
          const browser = findBrowser();
          if (browser) spawn(browser, [index], { detached: true, stdio: 'ignore' }).unref();
          else await vscode.env.openExternal(vscode.Uri.parse(`file:///${index.replace(/\\/g, '/')}`));
          return;
        }
        // Yêu cầu giống đổi nghiệp vụ (vd. "thêm size XL"): hỏi lại trước, xác nhận thì mở phiếu cho Spec (SRS mục 2.2).
        if (action === 'request' && !scope) {
          const term = businessChangeHint(value!, (await readProjectView(dir))?.businessTerms ?? []);
          if (term) {
            reply({ type: 'ui.confirmBusiness', text: value!, term });
            return;
          }
        }
        if (action === 'choose') await chooseUi(dir, value!);
        else if (action === 'request') await requestUi(dir, value!, new Date(), scope);
        else await approveUi(dir, new Date());
        // Ở lại M11 (không nhảy sang Đội Agent). Agent UX/UI đang vẽ theo hướng cũ: tạm dừng rồi tự chạy lại với lựa chọn
        // mới (L-02); đội Agent đang làm việc khác: giữ lựa chọn, tự chạy tiếp khi xong.
        await afterChoice(dir, { stay: true, stopUx: action !== 'approve' });
      }),
      kb: (action, id, system) => kbAction(action, id, system),
      exportStory: () => exportStory(),
      github: (action) => githubAction(action),
      openResult: (target) => withActive(async (dir) => {
        // Khung nằm trong thư mục con mang tên dự án (design/scaffold.json: outDir).
        const out = (await readProjectView(dir))?.scaffold?.outDir ?? '.';
        const khung = join(dir, out);
        if (target === 'advice') await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(join(dir, '.aipso', 'metrics', 'advice.md')));
        else if (target === 'prompt') await vscode.window.showTextDocument(vscode.Uri.file(join(khung, 'PROMPT.md')));
        // Báo cáo dự án (S2-91) dạng xem trước Markdown; khung cũ chưa có thì mở báo cáo khung.
        else if (target === 'report') {
          const full = join(khung, 'docs', 'BAO-CAO-DU-AN.md');
          await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(existsSync(full) ? full : join(khung, 'BAO-CAO-KHUNG.md')));
        }
        // Mở khung ở cửa sổ mới để build bằng Claude Code ngay trong thư mục đó.
        else await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(khung), { forceNewWindow: true });
      }),
      ghOption: async (key, value) => {
        if (!activeDir) return;
        const store = new AipsoStore(activeDir);
        await store.writeJson(GITHUB_OPTIONS_PATH, { ...(await readGithubOptions(activeDir)), [key]: value });
        await ghState();
      },
      openFile: (rel) => withActive(async (dir) => {
        const khung = join(dir, (await readProjectView(dir))?.scaffold?.outDir ?? '.');
        const abs = resolveInside(khung, rel);
        if (!abs) return void vscode.window.showWarningMessage('AIPSO: chỉ mở được file nằm trong thư mục khung.');
        if (abs.endsWith('.md')) await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(abs));
        else await vscode.window.showTextDocument(vscode.Uri.file(abs));
      }),
      deployLink: (action, target) => withActive(async (dir) => {
        const now = await deployView(dir);
        const url = target === 'local' ? now.url : target === 'lan' ? now.lan : now.public;
        if (!url) return void (await postView());
        if (action === 'open') await vscode.env.openExternal(vscode.Uri.parse(url));
        else {
          await vscode.env.clipboard.writeText(url);
          vscode.window.setStatusBarMessage('AIPSO: đã sao chép link', 3000);
        }
      }),
      vpsOpen: (target) => withActive(async (dir) => {
        const view = await readProjectView(dir);
        const files = prepareVps({ dir, khung: join(dir, view?.scaffold?.outDir ?? '.') });
        if (target === 'folder') await vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(files.env));
        else await vscode.window.showTextDocument(vscode.Uri.file(target === 'env' ? files.env : files.script));
      }),
      handover: (kind, open) => withActive(async (dir) => {
        if (open && kind !== 'test') {
          const khung = (await readProjectView(dir))?.scaffold?.outDir;
          const file = khung ? join(dir, khung, DOC_FILES[kind]) : '';
          if (file && existsSync(file)) return void vscode.env.openExternal(vscode.Uri.file(file));
        }
        // Đội Agent đang ghi vào khung thì không chen commit hay build thử.
        if (runner.running && runner.isFor(dir)) return void vscode.window.showWarningMessage('AIPSO: đội Agent đang chạy. Chờ xong rồi làm bước này.');
        if (handingOver) return void vscode.window.showInformationMessage('AIPSO: đang làm, chờ xong.');
        handingOver = true;
        try {
          if (kind === 'test') {
            const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: đang kiểm thử (lint, typecheck, build, test)' }, () => runTests(dir, nodeShell()));
            void vscode.window.showInformationMessage(`AIPSO: kiểm thử xong, ${r.ok}/${r.total} bước đạt.`);
          } else {
            let note = '';
            const file = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: đang viết tài liệu' }, (p) =>
              makeDoc(dir, kind, new Date(), { ...(kind === 'guide' ? { capture: captureGuide(dir, (message) => p.report({ message })) } : {}), note: (text) => (note = text) }));
            if (note) void vscode.window.showWarningMessage(`AIPSO: ${note}`);
            void vscode.env.openExternal(vscode.Uri.file(file));
          }
        } finally {
          handingOver = false;
          await postView();
        }
      }),
      advise: () => withActive(async (dir) => {
        if (advising) return;
        const ai = await aiConfig();
        const view = ai && (await readProjectView(dir));
        if (!ai || !view) return void (await postView());
        advising = true;
        try {
          const advice = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: Agent tư vấn đang đọc dự án' }, () => askAdvice(ai, view));
          await new AipsoStore(dir).writeJson(STORE_PATHS.advice, advice);
          writeFileSync(join(dir, '.aipso', 'metrics', 'advice.md'), adviceMarkdown(view.name, advice), 'utf8');
        } finally {
          advising = false;
        }
        await postView();
      }),
      saveOptions: (o) => withActive(async (dir) => {
        const store = new AipsoStore(dir);
        const cur = await store.readJson(STORE_PATHS.runOptions, RunOptions).catch(() => null);
        if (!cur) return void vscode.window.showWarningMessage('AIPSO: dự án chưa có cấu hình chạy (.aipso/input/run-options.json).');
        await store.writeJson(STORE_PATHS.runOptions, { ...cur, runMode: o.runMode, workers: o.workers, buildAfterScaffold: o.buildAfterScaffold, ...(o.compareUi === undefined ? {} : { compareUi: o.compareUi }), ...(o.acceptance === undefined ? {} : { acceptance: o.acceptance }), ...(o.testLevels && (cur.testLevels || o.testLevels.length < 3) ? { testLevels: o.testLevels } : {}) });
        // Đổi bộ test khi đã có test (S2-112): dự án đã xong không còn nút chạy, nên hỏi áp dụng ngay.
        const all = ['edge', 'security', 'ui'];
        const levels = (x?: readonly string[]) => [...(x ?? all)].sort().join();
        const changed = !!o.testLevels && levels(o.testLevels) !== levels(cur.testLevels) && !!(await store.readJson(ARTIFACT_PATHS.tests, artifactOf(TestsDoc)).catch(() => null));
        await postView();
        // Bật lại test nghiệm thu (S2-136): dự án đã xong cần chạy tiếp mới sinh và chạy test.
        const turnedOn = cur.acceptance === false && o.acceptance === true;
        if (!changed && !turnedOn) return void vscode.window.showInformationMessage('AIPSO: đã lưu cấu hình chạy, áp dụng cho lần chạy sau.');
        void vscode.window.showInformationMessage(turnedOn ? 'AIPSO: đã bật test nghiệm thu. Áp dụng ngay sẽ chạy tiếp dự án: sinh test và chạy trên web đã build.' : 'AIPSO: đã đổi bộ test. Áp dụng ngay sẽ chạy tiếp dự án: sinh phần mới bật, bỏ phần đã tắt.', 'Áp dụng ngay').then((pick) => {
          if (pick) resumeActive();
        });
      }),
      ghConfig: (c) => withActive(async (dir) => {
        Object.assign(ghMemo, { error: null, notice: null });
        const store = new AipsoStore(dir);
        const cur = await readGithubOptions(dir);
        const pushed = await store.readJson(STORE_PATHS.github, GithubRecord).catch(() => null);
        const repoName = c.repoName?.trim().toLowerCase() || null;
        if (pushed && repoName && repoName !== pushed.name) {
          ghMemo.error = `Repo đã tạo là ${pushed.owner}/${pushed.name}; đổi tên trên GitHub rồi bấm Đọc lại, AIPSO không đổi tên repo đã đẩy.`;
          return ghState();
        }
        const next = GithubOptions.safeParse({ ...cur, repoName: pushed ? cur.repoName : repoName, topics: [...new Set(c.topics.map((t) => t.trim().toLowerCase()).filter(Boolean))], branch: c.branch || null });
        if (!next.success) {
          ghMemo.error = 'Tên repo chỉ gồm chữ thường, số, "-" và kết thúc bằng "-aipso" (tối đa 50 ký tự); topics chỉ gồm chữ thường, số, "-".';
          return ghState();
        }
        await store.writeJson(GITHUB_OPTIONS_PATH, next.data);
        ghMemo.notice = 'Đã lưu cấu hình kho, áp dụng ở lần đẩy sau.';
        await ghState();
      }),
      settings: (p) => saveSetting(p),
      openSettingsJson: async () => {
        await vscode.commands.executeCommand('workbench.action.openSettingsJson');
      },
      sidebarCommand: async (cmd) => {
        if (cmd === 'settings') {
          open('M12');
          await screenData('M12');
        }
        else await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.joinPath(context.extensionUri, 'README.md'));
      },
      dashboard: async (id) => {
        dashSelected = id;
        await screenData('M8');
      },
      build: (action, mode) => withActive(async (dir) => {
        if (action === 'start') {
          await requestBuild(dir, mode ?? 'sequential', new Date());
          if (runner.running && !runner.ending) return void vscode.window.showInformationMessage('AIPSO: đội Agent đang chạy. Bấm Tạm dừng rồi Chạy tiếp để build theo lựa chọn mới.');
          await (runner.running ? afterChoice(dir) : runProject(dir));
        } else if (action === 'rescaffold') {
          const pick = await vscode.window.showWarningMessage('Dựng lại khung sẽ ghi đè code Build Agent đã viết (vẫn còn trong lịch sử git). Tiếp tục?', { modal: true }, 'Dựng lại khung');
          if (pick !== 'Dựng lại khung') return;
          await confirmRescaffold(dir, new Date());
          await runProject(dir);
        } else if (action === 'deployVps') {
          if (runner.running && runner.isFor(dir)) return void vscode.window.showWarningMessage('AIPSO: đội Agent đang chạy. Chờ xong rồi Deploy.');
          const view = await readProjectView(dir);
          const files = prepareVps({ dir, khung: join(dir, view?.scaffold?.outDir ?? '.') });
          // Terminal thật: ssh tự hỏi mật khẩu máy chủ, AIPSO không đọc được và không lưu.
          vscode.window.createTerminal({ name: 'AIPSO: Deploy lên VPS', shellPath: 'powershell.exe', shellArgs: ['-NoExit', '-ExecutionPolicy', 'Bypass', '-File', files.send] }).show();
        } else if (action === 'deployCancel') {
          cancelDeploy(dir);
        } else if (action === 'deploy' || action === 'deployPublic' || action === 'deployStop') {
          const khung = join(dir, (await readProjectView(dir))?.scaffold?.outDir ?? '.');
          await runDeployAction(action, dir, khung, {
            shell: nodeShell(),
            busy: () => runner.running && runner.isFor(dir),
            confirm: async (text, ok) => (await vscode.window.showWarningMessage(text, { modal: true }, ok)) === ok,
            progress: (title, run) =>
              Promise.resolve(
                vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title, cancellable: true }, (p, token) => {
                  const abort = new AbortController();
                  token.onCancellationRequested(() => abort.abort());
                  return run((message) => p.report({ message }), abort.signal);
                }),
              ),
            done: (text, url) => {
              void vscode.window.showInformationMessage(text, ...(url ? ['Mở', 'Sao chép link'] : [])).then((pick) => {
                if (pick === 'Mở' && url) void vscode.env.openExternal(vscode.Uri.parse(url));
                if (pick === 'Sao chép link' && url) void vscode.env.clipboard.writeText(url);
              });
            },
            warn: (text) => void vscode.window.showWarningMessage(text),
            error: (text) => void vscode.window.showErrorMessage(text),
            lan: () => lanAddress(networkInterfaces()),
            changed: () => void postView(),
          });
        } else if (action === 'exportSrs') {
          // Đang build thì web và cổng 3000/4000 đang được đội Agent dùng.
          if (runner.running && runner.isFor(dir)) return void vscode.window.showWarningMessage('AIPSO: đội Agent đang chạy. Chờ xong rồi xuất SRS.');
          if (exportingSrs) return void vscode.window.showInformationMessage('AIPSO: đang xuất SRS, chờ xong.');
          const browser = findBrowser();
          if (!browser) return void vscode.window.showWarningMessage('AIPSO: cần Edge hoặc Chrome để chụp web.');
          const khung = join(dir, (await readProjectView(dir))?.scaffold?.outDir ?? '.');
          exportingSrs = true;
          const held: number[] = [];
          try {
            // Web của dự án đang chạy thì chụp nó; chưa thì bật ở cổng trống (S2-145).
            const name = await projectName(khung);
            const running = await findRunning(name, nodeShell(), signInBroken(khung));
            const plan = running ? null : await planWeb({ dir, khung, shell: nodeShell(), held: heldPorts });
            if (plan) held.push(plan.fe, plan.be, plan.db);
            const serve = running ?? plan!;
            const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: xuất SRS nộp' }, (p) =>
              exportSrs({ aipsoDir: join(dir, '.aipso'), khung, serve, shell: nodeShell(), open: cdpSiteBrowser(context.asAbsolutePath('skills'), browser), progress: (message) => p.report({ message }) }));
            const note = r.skipped.length ? ` Bỏ ${r.skipped.length} trang: ${r.skipped.map((x) => `${x.route} (${x.why})`).join('; ').slice(0, 300)}.` : '';
            const file = join(khung, r.path);
            void vscode.window.showInformationMessage(`AIPSO: đã xuất SRS kèm ảnh ${r.screens} trang: ${r.path}.${note}`, 'Mở file').then((pick) => {
              if (pick) void vscode.env.openExternal(vscode.Uri.file(file));
            });
          } catch (e) {
            void vscode.window.showErrorMessage(`AIPSO: chưa xuất được SRS. ${(e as Error).message} Kiểm tra Docker đang chạy. Nếu file đang mở trong Word thì đóng lại.`);
          } finally {
            exportingSrs = false;
            for (const p of held) heldPorts.delete(p);
          }
        } else {
          // Mở website: bật DB và chạy web trong terminal của editor, chờ backend báo health rồi mở trình duyệt.
          const khung = join(dir, (await readProjectView(dir))?.scaffold?.outDir ?? '.');
          const pages = await readFile(join(khung, 'blueprint.json'), 'utf8').then((t) => (JSON.parse(t) as { pages?: { route: string; auth: string }[] }).pages ?? []).catch(() => []);
          const health = async (port: number) => (await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(3000) }).catch(() => null))?.status ?? null;
          const show = (port: number) => vscode.env.openExternal(vscode.Uri.parse(`http://localhost:${port}${homeRoute(pages)}`));
          const name = await projectName(khung);
          const on = await findRunning(name, nodeShell(), signInBroken(khung));
          if (on) return void (await show(on.fe));
          if (startingWebs.has(dir)) return void vscode.window.showInformationMessage('AIPSO: web đang khởi động, chờ một chút.');
          // Dự án khác đang giữ cổng mặc định thì web này lấy cổng kế (S2-145).
          const plan = await planWeb({ dir, khung, shell: nodeShell(), held: heldPorts });
          const term = vscode.window.createTerminal({ name: `AIPSO: website ${basename(dir)} :${plan.fe}`, cwd: khung, env: plan.env });
          startingWebs.add(dir);
          term.show();
          // Hai dòng riêng (không nối bằng ;): chạy được ở PowerShell lẫn cmd.exe; dòng sau chờ dòng trước xong.
          for (const c of plan.commands) term.sendText(c);
          if (plan.fe !== 3000) void vscode.window.showInformationMessage(`AIPSO: web khác đang chạy ở cổng 3000, web này mở ở http://localhost:${plan.fe}.`);
          const ok = await waitHealthy(() => health(plan.be), 180_000);
          // Web đã lên thì cổng tự bận, không cần giữ chỗ nữa.
          for (const p of [plan.fe, plan.be, plan.db]) heldPorts.delete(p);
          startingWebs.delete(dir);
          if (ok) await show(plan.fe);
          else void vscode.window.showWarningMessage(`AIPSO: backend chưa báo health sau 3 phút. Xem terminal "${term.name}".`);
        }
      }),
    }).catch((e: unknown) => log.appendLine(`Lỗi xử lý thông điệp: ${(e as Error).message}`));

  /** Lỗi trong router không được nuốt im lặng: ghi kênh AIPSO và báo lên màn đang mở. */
  const safeHandle = (raw: unknown, screen: ScreenId, reply: (msg: ToWebview) => void) =>
    handle(raw, screen, reply).catch((e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      log.appendLine(`[${screen}] Lỗi xử lý thông điệp: ${e instanceof Error ? (e.stack ?? msg) : msg}`);
      reply({ type: 'error', message: msg });
    });
  const panels = new PanelManager(context, safeHandle, stateFor, (sc, reply) => {
    reply({ type: 'run.snapshot', snapshot: runner.snapshot });
    screenData(sc, reply).catch((e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e);
      log.appendLine(`[${sc}] Lỗi chuẩn bị dữ liệu: ${e instanceof Error ? (e.stack ?? msg) : msg}`);
      reply({ type: 'error', message: msg });
    });
  });
  // Đội Agent chạy ở tiến trình con (dist/runner.cjs) để editor không bị đơ.
  let doneSeen = 0;
  let costTimer: ReturnType<typeof setTimeout> | undefined;
  const runner = new RunnerHost({
    fork: (script) => {
      const child = fork(script, [], { silent: true });
      // Lỗi và cảnh báo của tiến trình con hiện ở Output "AIPSO"; không đọc thì mất dấu vết khi bộ chạy chết (L-41).
      child.stderr?.setEncoding('utf8').on('data', (s: string) => log.append(redact(s, 4000)));
      child.stdout?.resume();
      return child;
    },
    script: context.asAbsolutePath(join('dist', 'runner.cjs')),
    post: (snapshot) => {
      panels.post({ type: 'run.snapshot', snapshot });
      void refreshSidebar(false);
      // Xong thêm một việc: đọc lại dự án để tổng chi phí cả dự án ở M3 theo kịp (L-50). Chờ một nhịp cho bộ chạy ghi xong calls.jsonl.
      const done = Object.values(snapshot.tasks).filter((t) => t.state === 'done').length;
      if (done !== doneSeen && snapshot.status === 'running') {
        doneSeen = done;
        clearTimeout(costTimer);
        costTimer = setTimeout(() => void postView().catch(() => undefined), 1500);
      }
    },
    log: (m) => log.appendLine(m),
    notify: (m) => void vscode.window.showWarningMessage(m),
    // Màn chờ duyệt đã sẵn sàng trong lúc đội Agent vẫn làm phần khác: báo ngay, bấm để mở đúng màn.
    onAwait: (screen, detail) => {
      void vscode.window.showInformationMessage(`AIPSO: ${detail} Đội Agent vẫn làm tiếp phần không cần chờ.`, `Mở ${screen}`).then((pick) => {
        if (pick && (screen === 'M2' || screen === 'M11' || screen === 'M3')) open(screen);
      });
    },
    // Sau mỗi lần chạy: sao lưu .aipso/ của dự án thật (mục 6.2), cập nhật hạn mức và M0.
    onDone: (status, cmd) => {
      const snap = runner.snapshot;
      const again = restartAfter && restartNow(restartAfter, status, snap.pauseReason) ? restartAfter.dir : null;
      restartAfter = null;
      void (async () => {
        if (!sameDir(cmd.projectDir, demoDir)) await backup(cmd.projectDir).catch((e: unknown) => log.appendLine(`Sao lưu lỗi: ${(e as Error).message}`));
        // Chỗ tài liệu thiếu, mơ hồ bắt được ở lần chạy này bổ sung cho prompt viết SRS (không gọi AI).
        if (!cmd.demo) await learnFrom(cmd.projectDir).catch((e: unknown) => log.appendLine(`Ghi bài học SRS lỗi: ${(e as Error).message}`));
        await usage();
        await screenData('M0');
        void refreshSidebar();
        // Trong lúc sao lưu người dùng đã tự bấm chạy: lần chạy mới lo phần còn lại.
        if (runner.running) return;
        // Hẹn chạy dự án khác (dừng dự án này để chạy dự án kia).
        if (again && !sameDir(again, cmd.projectDir)) {
          if (sameDir(again, demoDir)) await runDemo();
          else await runProject(again, { stay: true });
          return;
        }
        if (cmd.demo) return void (again && (await runDemo()));
        // Yêu cầu bổ sung xong mà còn yêu cầu đang chờ: chạy yêu cầu kế tiếp (một yêu cầu một lúc).
        if (status === 'done' && cmd.cr && (await openChange(cmd.projectDir).catch(() => null))) {
          await runProject(cmd.projectDir, { stay: true });
          return;
        }
        // Người dùng đổi lựa chọn (M2, M3, M11) khi đang chạy, hoặc bấm Chạy tiếp lúc đang dừng: chạy lại ngay.
        if (again) {
          await runProject(again, { stay: true });
          return;
        }
        // Đội Agent thật: chờ bạn ở M2 / M11 (duyệt giao diện) / M3 (duyệt thiết kế) thì mở đúng màn đó; xong khung thì mở M4 Kết quả.
        await postView();
        // Hết hạn mức gói Claude có giờ mở lại: hẹn hỏi (hoặc tự chạy tiếp nếu đã bật; chỉ khi cửa sổ còn mở, đúng dự án, không có lần chạy khác).
        if (status === 'paused' && snap.pauseReason === 'ai' && snap.pauseResumeAt) {
          autoResume.schedule(cmd.projectDir, new Date(snap.pauseResumeAt));
          await postView();
        }
        // Công tắc "Tự đẩy sau khi build xong" (M5): lần chạy này build xong phần tích hợp thì tự đẩy lên GitHub.
        if (status === 'done' && snap.tasks['build-integration']?.state === 'done' && (await readGithubOptions(cmd.projectDir)).autoPush) {
          activeDir = cmd.projectDir;
          void githubAction('push');
        }
        // Máy chưa sẵn sàng (cổng bận, Docker tắt, ổ đầy): báo ngay việc cần làm, không để người dùng bấm Chạy tiếp mãi (L-19).
        if (status === 'paused' && snap.pauseReason === 'env' && snap.pauseDetail) void vscode.window.showWarningMessage(`AIPSO: ${snap.pauseDetail}`);
        // Build còn lỗi sau các lượt sửa (vd. test nghiệm thu đúng mà code sai): báo lỗi nào, hỏi có sửa tiếp không.
        if (status === 'paused' && snap.pauseReason === 'fix') {
          const dir = cmd.projectDir;
          void vscode.window.showWarningMessage(`AIPSO: ${snap.pauseDetail ?? 'Còn lỗi chưa sửa được.'} Bạn có muốn Build sửa tiếp không?`, 'Sửa lỗi').then((a) => {
            if (a === 'Sửa lỗi' && !runner.running) void runProject(dir);
          });
        }
        const wait = status === 'paused' && snap.pauseReason === 'review' ? snap.pauseScreen : null;
        if (wait === 'M2' || wait === 'M11' || wait === 'M3') open(wait);
        else if (status === 'done') open('M4');
      })();
    },
    // Bộ chạy lỗi hoặc chết giữa chừng: bỏ hẹn chạy lại, vẽ lại nút (M3, M4) và danh sách dự án.
    onStop: () => {
      restartAfter = null;
      void (async () => {
        await postView();
        await screenData('M0');
        void refreshSidebar();
      })().catch((e: unknown) => log.appendLine(`Cập nhật màn sau khi bộ chạy dừng lỗi: ${(e as Error).message}`));
    },
  });
  /** Người dùng có bật tự chạy tiếp không; mặc định không: chỉ hỏi. */
  const autoResumeOn = () => vscode.workspace.getConfiguration('aipso').get<boolean>('autoResume') === true;
  const autoResume = new AutoResume({
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    resume: (dir) => {
      if (autoResumeOn()) {
        log.appendLine(`Tự chạy tiếp ${dir} sau khi gói Claude mở lại (aipso.autoResume đang bật).`);
        void vscode.window.showInformationMessage('AIPSO: gói Claude đã mở lại, đội Agent tự chạy tiếp. Tắt trong Settings: aipso.autoResume.');
        return void runProject(dir);
      }
      void (async () => {
        const name = (await registry.findByDir(dir))?.name ?? basename(dir);
        const pick = await vscode.window.showInformationMessage(`AIPSO: gói Claude đã mở lại. Chạy tiếp dự án "${name}"?`, 'Chạy tiếp');
        if (pick === 'Chạy tiếp') await runProject(dir);
      })();
    },
    activeDir: () => activeDir,
    busy: () => runner.running,
  });
  context.subscriptions.push({ dispose: () => autoResume.cancel() });
  const globalDir = context.globalStorageUri.fsPath;
  const demoDir = join(globalDir, 'demo-project');
  const registry = new ProjectRegistry(globalDir);
  const knowledge = new KnowledgeStore(globalDir);
  const lessons = new LessonStore(globalDir);
  const learnFrom = async (dir: string) => {
    const aipso = join(dir, '.aipso');
    const topic = JSON.parse(await readFile(join(aipso, STORE_PATHS.topic), 'utf8')) as { source?: { kind?: string } };
    await lessons.add(lessonsFrom(aipso, topic.source?.kind === 'docs'));
  };
  /** M5 GitHub: trạng thái tạm trong phiên; token chỉ lấy từ đăng nhập GitHub của VS Code khi bấm Đẩy, không lưu. */
  const ghMemo: GithubMemo = { busy: null, error: null, notice: null, scan: null };
  const ghState = async () => panels.post({ type: 'gh.state', view: await buildGithubView(activeDir, ghMemo) });
  const githubApi = (token: string): GithubApi => async (method, path, body) => {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'AIPSO', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, json: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
  };
  const githubAction = async (action: 'refresh' | 'init' | 'push' | 'open' | 'copyClone') => {
    const dir = activeDir;
    Object.assign(ghMemo, { error: null, notice: null });
    const view = await buildGithubView(dir, ghMemo);
    const khung = view.project?.khungDir;
    if (action === 'open') {
      if (view.record) await vscode.env.openExternal(vscode.Uri.parse(view.record.url));
      return;
    }
    if (action === 'copyClone') {
      if (view.record) await vscode.env.clipboard.writeText(`gh repo clone ${view.record.owner}/${view.record.name}`);
      ghMemo.notice = 'Đã chép lệnh clone.';
      return ghState();
    }
    if (!dir || !khung) return ghState();
    try {
      if (action === 'refresh') {
        const f = await scanSecrets(khung);
        ghMemo.scan = { ok: !f.length, findings: f };
      } else if (action === 'init') {
        await initRepo(khung);
        ghMemo.notice = 'Đã khởi tạo git cho thư mục khung (nhánh main, commit đầu).';
      } else {
        let token = '';
        ghMemo.busy = 'Đang chuẩn bị';
        await ghState();
        const k = await khungOf(dir);
        const rec = await pushToGithub({
          khungDir: khung,
          store: new AipsoStore(dir),
          slug: k.slug ?? 'du-an',
          projectName: k.name,
          features: k.features,
          session: async () => {
            const s = await vscode.authentication.getSession('github', ['repo'], { createIfNone: true });
            token = s.accessToken;
            return { token, login: s.account.label };
          },
          api: (m, pth, b) => githubApi(token)(m, pth, b),
          confirm: async (message, detail) => (await vscode.window.showWarningMessage(message, { modal: true, detail }, 'Tạo repo và đẩy')) === 'Tạo repo và đẩy',
          now: () => new Date(),
          ...(({ pushModuleBranches, repoName, topics, branch }) => ({ pushModuleBranches, repoName, topics, branch }))(await readGithubOptions(dir)),
          progress: (t) => { ghMemo.busy = t; void ghState(); },
        });
        ghMemo.scan = { ok: true, findings: [] };
        ghMemo.notice = `Đã đẩy lên ${rec.url} (commit ${rec.commit}).`;
      }
    } catch (e) {
      if (e instanceof PushError) {
        ghMemo.error = e.message;
        if (e.findings.length) ghMemo.scan = { ok: false, findings: e.findings };
      } else {
        log.appendLine(`[M5] ${(e as Error).message}`);
        ghMemo.error = 'Thao tác GitHub lỗi. Xem kênh AIPSO trong Output để biết chi tiết.';
      }
    } finally {
      ghMemo.busy = null;
    }
    await ghState();
  };
  /** M10: gửi bộ tri thức (có sẵn + của tôi) cho mọi màn đang mở; select = loại cần chọn, error = lỗi kiểm cấu trúc. */
  const kbState = async (select: string | null = null, error: string | null = null) =>
    panels.post({ type: 'kb.state', builtIn: [...BUILTIN_KNOWLEDGE], mine: await knowledge.mine(), select, error });
  const kbAction = async (action: 'add' | 'copy' | 'save' | 'remove' | 'import' | 'export' | 'srsCopy' | 'srsOpen', id?: string, system?: KnowledgeSystem) => {
    if (action === 'srsCopy' || action === 'srsOpen') {
        const doc = await readFile(join(context.extensionPath, 'dist', 'PROMPT-VIET-SRS.md'), 'utf8');
        if (action === 'srsOpen') await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ content: withLessons(doc, await lessons.list()), language: 'markdown' }));
        else {
          await vscode.env.clipboard.writeText(withLessons(srsPrompt(doc), await lessons.list()));
          void vscode.window.showInformationMessage('AIPSO: đã chép prompt viết SRS. Dán vào AI, điền phần Ý TƯỞNG rồi lưu kết quả thành file SRS.');
        }
        return;
      }
    try {
      let select: string | null = null;
      if (action === 'add') select = (await knowledge.add()).id;
      else if (action === 'copy') select = (await knowledge.copy(id!)).id;
      else if (action === 'save') select = (await knowledge.save(id!, system!)).id;
      else if (action === 'remove') await knowledge.remove(id!);
      else if (action === 'import') {
        const f = await vscode.window.showOpenDialog({ canSelectFiles: true, canSelectMany: false, filters: { 'Bộ tri thức AIPSO': ['json'] }, openLabel: 'Nhập bộ tri thức' });
        if (!f?.[0]) return;
        const n = await knowledge.importFrom(f[0].fsPath);
        void vscode.window.showInformationMessage(`AIPSO: đã nhập ${n} loại hệ thống vào Bộ tri thức.`);
      } else {
        const f = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(join(homedir(), 'bo-tri-thuc-aipso.json')), filters: { 'Bộ tri thức AIPSO': ['json'] }, saveLabel: 'Xuất bộ tri thức' });
        if (!f) return;
        const n = await knowledge.exportTo(f.fsPath);
        void vscode.window.showInformationMessage(`AIPSO: đã xuất ${n} loại hệ thống của bạn.`);
      }
      await kbState(select);
    } catch (e) {
      if (e instanceof KnowledgeError) await kbState(id ?? null, e.message);
      else throw e;
    }
  };
  /** M6 Xuất báo cáo: Story của dự án đang xem thành file Markdown, người dùng chọn chỗ lưu (mặc định thư mục dự án). */
  const exportStory = async () => {
    const dir = activeDir;
    const v = dir ? await readStory(dir) : null;
    if (!dir || !v) {
      void vscode.window.showWarningMessage('AIPSO: chưa chọn dự án nào để xuất Story.');
      return;
    }
    const f = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(join(dir, 'STORY.md')), filters: { Markdown: ['md'] }, saveLabel: 'Xuất báo cáo' });
    if (!f) return;
    await writeFile(f.fsPath, storyReport(v), 'utf8');
    void vscode.window.showInformationMessage(`AIPSO: đã xuất Story ra ${f.fsPath}.`);
  };
  /** Dự án thật đang làm việc (M2, M3, M4, Chạy tiếp). */
  let activeDir: string | null = null;
  /** Dự án đang xem trên Dashboard (M8); null = tất cả. */
  let dashSelected: string | null = null;
  /** Dự án cần chạy lại ngay khi lần chạy hiện tại dừng (duyệt M2, M3, M11 trong lúc đội Agent còn làm việc khác). */
  let restartAfter: Restart | null = null;
  /**
   * Sau khi người dùng duyệt: chạy ngay, hoặc (đội Agent còn làm phần không phụ thuộc) giữ lựa chọn và tự chạy tiếp khi
   * lần chạy dừng, thay vì báo "đang chạy" rồi bỏ qua. Xem choiceAction.
   */
  const afterChoice = async (dir: string, o: { stay?: boolean; stopUx?: boolean } = {}) => {
    // Đang chạy dự án khác thì không tạm dừng dự án đó, chỉ hẹn chạy dự án này khi nó xong.
    const here = !!runner.runningDir && sameDir(runner.runningDir, dir);
    const act = choiceAction(runner.running, runner.snapshot, (o.stopUx ?? false) && here);
    if (act === 'run') return runProject(dir, { stay: o.stay ?? false });
    restartAfter = { dir, always: true };
    if (act === 'pause-restart') {
      runner.pause();
      runner.queueResume();
    } else if (runner.ending && here) runner.queueResume();
    else void vscode.window.showInformationMessage('AIPSO: đã lưu lựa chọn. Đội Agent đang làm nốt phần khác, xong sẽ tự chạy tiếp theo lựa chọn của bạn.');
    await postView();
  };
  /**
   * Màn Đội Agent hiện đúng dự án đang làm việc: không có lần chạy nào đang chạy mà trạng thái đang hiện là của dự án khác
   * (hoặc rỗng sau khi mở lại VS Code) thì dựng lại lần chạy gần nhất của dự án này từ đĩa; chưa chạy lần nào thì để trống.
   * Mọi lối mở dự án (M0, thanh bên, Dự án, Chạy tiếp) đều qua postView nên không còn "Chưa chạy" cho dự án đã xong.
   */
  const syncTeam = async (dir: string) => {
    if (runner.running || runner.isFor(dir)) return;
    const snap = await replaySnapshot(dir).catch(() => null);
    runner.show(snap ?? emptySnapshot(), dir);
  };
  const postView = async (send: (m: ToWebview) => void = (m) => panels.post(m)) => {
    if (activeDir) await syncTeam(activeDir);
    const read = activeDir ? await readProjectView(activeDir) : null;
    // Nút Chạy/Tạm dừng cần biết đội Agent đang chạy chính dự án này hay dự án khác.
    const rd = runner.runningDir;
    const busy = read && rd ? { here: sameDir(rd, read.dir), name: sameDir(rd, read.dir) ? read.name : ((await registry.list()).find((p) => sameDir(p.dir, rd))?.name ?? basename(rd)) } : null;
    // Quy đổi tiền ở M3 (S2-88): model từng Agent theo Settings hiện tại và tỉ giá VNĐ.
    const cfg = vscode.workspace.getConfiguration('aipso');
    const reader = { get: <T>(k: string) => cfg.get<T>(k), isSet: (k: string) => { const i = cfg.inspect(k); return i?.globalValue !== undefined || i?.workspaceValue !== undefined || i?.workspaceFolderValue !== undefined; } };
    // Quy đổi tiền ở M3 (S2-88, S2-89): giá API theo model từng Agent; dùng gói Claude thì thêm giá gói và sức chứa ước tính.
    const pricing = projectPricing(reader);
    const view = read ? { ...read, busy, pricing } : null;
    const hen = autoResume.pending;
    send({ type: 'project.view', view: view && hen && autoResumeOn() && sameDir(hen.dir, view.dir) ? { ...view, autoResumeAt: hen.at.toISOString() } : view });
  };
  /** Tên dự án đang chạy (để thông báo nói rõ dự án nào). */
  const runningName = async (): Promise<string> => {
    const rd = runner.runningDir;
    if (!rd) return '';
    return sameDir(rd, demoDir) ? 'Chạy thử (Agent giả)' : ((await registry.findByDir(rd))?.name ?? basename(rd));
  };
  /** Màn đang xem là dự án khác với dự án đang chạy: nút hay phím Space ở đây không được dừng nhầm dự án kia (L-47). */
  const otherRunning = (): boolean => {
    const rd = runner.runningDir;
    if (!rd || !activeDir || sameDir(rd, activeDir)) return false;
    void runningName().then((n) => vscode.window.showInformationMessage(`AIPSO: đang chạy dự án "${n}", không phải dự án bạn đang xem. Dừng dự án đó ở khung bên hoặc màn Dự án.`));
    return true;
  };
  const stopNow = () => {
    restartAfter = null;
    runner.stop();
    void refreshSidebar();
  };
  /** Nút Dừng của một dự án (khung bên, M0): chỉ dừng đúng dự án đó, hỏi dừng ngay hay làm nốt việc dở. */
  const stopProject = async (dir: string, name: string) => {
    const mine = () => !!runner.runningDir && sameDir(runner.runningDir, dir);
    if (!mine()) {
      if (await lockExists(join(new AipsoStore(dir).root, STORE_PATHS.lock))) void vscode.window.showWarningMessage(`AIPSO: dự án "${name}" đang chạy ở cửa sổ khác. Mở cửa sổ đó để dừng.`);
      return void refreshSidebar();
    }
    const now = 'Dừng ngay';
    const soft = 'Làm nốt việc dở rồi dừng';
    const pick = await vscode.window.showWarningMessage(`Dừng đội Agent của dự án "${name}"?`, { modal: true, detail: 'Phần đã xong được giữ, bấm Chạy tiếp là làm tiếp từ đó. Dừng ngay thì việc đang làm dở phải làm lại.' }, now, ...(runner.snapshot.stopping ? [] : [soft]));
    // Trong lúc hỏi, lần chạy có thể đã xong hoặc đổi sang dự án khác.
    if (!pick || !mine()) return;
    if (pick === now) return stopNow();
    restartAfter = null;
    runner.pause();
    void refreshSidebar();
  };
  /** Đang hỏi Agent tư vấn: bấm thêm không gọi lần hai. */
  let exportingSrs = false;
  let handingOver = false;
  /** Cổng đã chọn cho web đang khởi động, và dự án đang khởi động (S2-145). */
  const heldPorts = new Set<number>();
  /** Hướng dẫn sử dụng (S2-151): chụp web đang chạy (chưa chạy thì bật ở cổng trống) và đo chỗ cần khoanh trên từng trang. */
  const captureGuide = (dir: string, progress: (message: string) => void): CaptureGuide => async ({ khung, pages, accounts, terms }) => {
    const browser = findBrowser();
    if (!browser) throw new Error('không có trình duyệt Edge hoặc Chrome');
    const name = await projectName(khung);
    const running = await findRunning(name, nodeShell(), signInBroken(khung));
    const plan = running ? null : await planWeb({ dir, khung, shell: nodeShell(), held: heldPorts });
    try {
      const outDir = join(dir, '.aipso', 'tmp', 'guide-shots');
      await rm(outDir, { recursive: true, force: true });
      const r = await captureSite({ khung, shell: nodeShell(), outDir, pages, accounts, open: cdpSiteBrowser(context.asAbsolutePath('skills'), browser), serve: running ?? plan!, projectName: name, progress, mobileAll: false, marks: (route) => terms[route] ?? [] });
      const images: GuideImages = {};
      for (const shot of r.shots) {
        const list = terms[shot.page.route] ?? [];
        images[shot.page.route] = { src: `data:image/jpeg;base64,${(await readFile(shot.file)).toString('base64')}`, marks: Object.fromEntries(list.map((t, i) => [t.join('|'), shot.marks?.[i] ?? null])) };
      }
      return { images, failed: r.skipped };
    } finally {
      if (plan) for (const p of [plan.fe, plan.be, plan.db]) heldPorts.delete(p);
    }
  };
  const startingWebs = new Set<string>();
  const projectName = (khung: string) => readFile(join(khung, 'blueprint.json'), 'utf8').then((t) => (JSON.parse(t) as { project?: { name?: string } }).project?.name ?? '').catch(() => '');
  let advising = false;
  const withActive = async (f: (dir: string) => Promise<void>) => {
    if (!activeDir) return void vscode.window.showWarningMessage('AIPSO: chưa chọn dự án. Mở "Dự án" và bấm việc cần làm tiếp của dự án.');
    try {
      await f(activeDir);
    } catch (e) {
      void vscode.window.showErrorMessage(`AIPSO: ${(e as Error).message}`);
      // Vẽ lại để nút vừa bấm (đã tắt chờ trạng thái mới) bấm lại được.
      await postView();
    }
  };
  const aipsoVersion = String((context.extension.packageJSON as { version?: string }).version ?? '0.0.0');

  /* ---------- M7 Usage và hạn mức (UC-11) ---------- */
  const limits = (): UsageLimits => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    const n = (k: string, d: number) => Math.max(0, Number(cfg.get<number>(k) ?? d) || 0);
    return {
      monthlyTokens: Math.floor(n('limit.monthlyTokens', 0)),
      monthlyUsd: n('limit.monthlyUsd', 0),
      warnPercent: Math.min(100, Math.floor(n('limit.warnPercent', 80))),
      onLimit: cfg.get<string>('limit.onLimit') === 'warn' ? 'warn' : 'pause',
      perRunTokens: Math.floor(n('limit.perRunTokens', 0)),
    };
  };
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  status.command = 'aipso.openUsage';
  const usage = async (): Promise<UsageReport> => {
    const projects = (await registry.list()).map((p) => ({ name: p.name, dir: p.dir }));
    const report = aggregateUsage(await readCalls([...projects, { name: 'Chạy thử (Agent giả)', dir: demoDir }]), new Date(), limits());
    const l = report.limit;
    if (l.percent === null) status.hide();
    else {
      status.text = `$(pulse) Hạn mức tháng ${Math.round(l.percent)}%`;
      status.tooltip = 'AIPSO: token đã dùng trong tháng so với hạn mức bạn đặt';
      status.backgroundColor = l.level === 'over' ? new vscode.ThemeColor('statusBarItem.errorBackground') : l.level === 'warn' ? new vscode.ThemeColor('statusBarItem.warningBackground') : undefined;
      status.show();
    }
    return report;
  };
  /** Hết hạn mức và chọn tạm dừng: không cho chạy mới (UC-11 3a). */
  const limitBlocks = async () => {
    if (!blocksNewRun(await usage())) return false;
    void vscode.window.showWarningMessage('AIPSO: đã hết hạn mức tháng. Nâng hạn mức ở Usage & hạn mức hoặc chọn "Chỉ cảnh báo".');
    return true;
  };
  const saveLimits = async (l: UsageLimits) => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    const g = vscode.ConfigurationTarget.Global;
    await cfg.update('limit.monthlyTokens', l.monthlyTokens, g);
    await cfg.update('limit.monthlyUsd', l.monthlyUsd, g);
    await cfg.update('limit.warnPercent', l.warnPercent, g);
    await cfg.update('limit.onLimit', l.onLimit, g);
    await cfg.update('limit.perRunTokens', l.perRunTokens, g);
    await screenData('M7');
    void vscode.window.showInformationMessage('AIPSO: đã lưu hạn mức.');
  };

  /* ---------- M12 Cài đặt: Settings aipso.* phạm vi người dùng ---------- */
  const settingsView = async (): Promise<SettingsView> => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    const int = (k: string, d: number) => Math.floor(Number(cfg.get<number>(k) ?? d) || d);
    const githubSignedIn = await Promise.resolve(vscode.authentication.getSession('github', ['repo'], { silent: true })).then((x) => !!x, () => false);
    return {
      models: LLM_MODELS.map(({ id, label, tier, usdInPerM, usdOutPerM }) => ({ id, label, tier, usdInPerM, usdOutPerM })),
      presets: MODEL_PRESETS,
      workers: Math.min(6, Math.max(1, int('workers', 3))),
      backup: { maxRuns: int('backup.maxRuns', 20), maxMB: int('backup.maxMB', 500) },
      limits: limits(),
      updateCheck: cfg.get<boolean>('update.check') !== false,
      githubSignedIn,
    };
  };
  /** Ghi một Settings người dùng chọn ở M12 (phạm vi người dùng). Chọn đúng model của gói thì bỏ "tự đặt" để Agent đi theo gói. */
  const saveSetting = async (p: SettingsPatch) => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    const g = vscode.ConfigurationTarget.Global;
    if (p.key === 'model') {
      const preset = ModelPreset.catch('balanced').parse(cfg.get('models.preset'));
      await cfg.update(`models.${p.agent}`, p.value === null || p.value === MODEL_PRESETS[preset][p.agent] ? undefined : p.value, g);
    } else if (p.key === 'models.reset') {
      for (const a of LLM_AGENTS) await cfg.update(`models.${a}`, undefined, g);
    } else await cfg.update(p.key, p.value, g);
    if (p.key === 'model' || p.key === 'models.reset') {
      const left = LLM_AGENTS.filter((a) => { const i = cfg.inspect(`models.${a}`); return i?.workspaceValue !== undefined || i?.workspaceFolderValue !== undefined; });
      if (left.length) void vscode.window.showWarningMessage(`AIPSO: thư mục này đặt model riêng cho ${left.join(', ')} trong .vscode/settings.json, giá trị đó vẫn được dùng.`);
    }
    await screenData('M12');
    void refreshSidebar();
  };

  /* ---------- M1 Dự án mới (UC-04) ---------- */
  let m1Dir: string | null = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? null;
  let m1Docs: string[] = [];
  let m1Errors: Record<string, string> = {};
  let m1Mockup: string | undefined;
  const hasProject = (dir: string) => new AipsoStore(dir).readJson(STORE_PATHS.project, ProjectFile).then(() => true, () => false);
  /** Màu đọc được ở mục Giao diện của tài liệu đang chọn; nhớ theo file và giờ sửa để không đọc lại mỗi lần vẽ màn. */
  let srsCache: { key: string; colors: string[] | null } | null = null;
  const srsColorsOf = async (paths: string[]): Promise<string[] | null> => {
    if (!paths.length) return null;
    const key = (await Promise.all(paths.map(async (p) => `${p}:${(await stat(p).catch(() => null))?.mtimeMs ?? 0}`))).join('|');
    if (srsCache?.key !== key) {
      const sources = await Promise.all(paths.map(async (p) => toSource(basename(p), await readFile(p).catch(() => Buffer.alloc(0)))));
      const design = parseSrsDesign(sources);
      srsCache = { key, colors: design ? Object.values(design.colors) : null };
    }
    return srsCache.colors;
  };
  const m1State = async (): Promise<NewProjectState> => {
    const ai = await readAi();
    const srsColors = await srsColorsOf(m1Docs);
    return {
      dir: m1Dir,
      dirHasProject: m1Dir ? await hasProject(m1Dir) : false,
      docs: m1Docs,
      ...(m1Mockup ? { mockup: m1Mockup } : {}),
      envMissing: (env?.checks ?? []).filter((c) => c.status === 'missing').map((c) => c.label),
      limitOver: blocksNewRun(await usage()),
      presets: MODEL_PRESETS,
      modelIds: LLM_MODELS.map((m) => m.id),
      preset: ai.status.preset,
      models: Object.fromEntries(ai.status.agents.map((a) => [a.agent, a.model])) as NewProjectState['models'],
      errors: m1Errors,
      ...(m1Srs ? { srsFile: m1Srs } : {}),
      ...(srsColors ? { srsColors } : {}),
      systems: [...BUILTIN_KNOWLEDGE.map((k) => ({ name: k.name, features: k.features.length, mine: false })), ...(await knowledge.mine()).map((k) => ({ name: k.name, features: k.features.length, mine: true }))],
    };
  };
  let writingSrs = false;
  let m1Srs: string | undefined;
  /** Prompt chuẩn đóng kèm, cộng bài học từ các lần chạy trước (S2-129). */
  const srsPromptDoc = async () => readFile(join(context.extensionPath, 'dist', 'PROMPT-VIET-SRS.md'), 'utf8');
  const writeSrsFor = async (name: string, description: string) => {
    if (name.trim().length < 2) return void vscode.window.showWarningMessage('AIPSO: gõ tên đề tài trước.');
    if (!m1Dir) return void vscode.window.showWarningMessage('AIPSO: chọn thư mục dự án trước, file SRS sẽ lưu ở đó.');
    if (writingSrs) return;
    const ai = await aiConfig();
    if (!ai) return;
    writingSrs = true;
    const dir = m1Dir;
    try {
      const prompt = withLessons(srsPrompt(await srsPromptDoc()), await lessons.list());
      const text = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `AIPSO: AI đang viết SRS cho "${name.trim()}" (vài phút)` }, () => writeSrs(ai, { name: name.trim(), description }, prompt));
      m1Srs = saveSrs(dir, name, text);
      m1Docs = [m1Srs];
      await vscode.window.showTextDocument(vscode.Uri.file(m1Srs));
      void vscode.window.showInformationMessage('AIPSO: đã viết SRS và chọn làm tài liệu đầu vào. Đọc lại, sửa chỗ chưa đúng ý rồi bấm "Đề xuất chức năng".');
    } catch (e) {
      void vscode.window.showErrorMessage(`AIPSO: ${(e as Error).message}`);
    } finally {
      writingSrs = false;
    }
    panels.post({ type: 'm1.state', state: await m1State() });
  };
  const m1Pick = async (action: 'pickDir' | 'pickDocs' | 'clearDocs' | 'pickMockup' | 'clearMockup', send: (m: ToWebview) => void) => {
    if (action === 'pickMockup' || action === 'clearMockup') {
      if (action === 'clearMockup') m1Mockup = undefined;
      else {
        const r = await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: 'Chọn mockup mẫu', filters: { 'Trang đầu của mockup (index.html)': ['html', 'htm'] } });
        if (r?.[0]) m1Mockup = r[0].fsPath;
      }
      return send({ type: 'm1.state', state: await m1State() });
    }
    if (action === 'pickDir') {
      const r = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, openLabel: 'Chọn thư mục dự án' });
      if (r?.[0]) m1Dir = r[0].fsPath;
    } else if (action === 'pickDocs') {
      const r = await vscode.window.showOpenDialog({ canSelectMany: true, openLabel: 'Chọn tài liệu yêu cầu', filters: { 'Tài liệu yêu cầu': ['md', 'txt', 'docx', 'pdf'] } });
      if (r?.length) m1Docs = r.map((u) => u.fsPath);
    } else m1Docs = [];
    send({ type: 'm1.state', state: await m1State() });
  };
  const writeModelSettings = async (dir: string, preset: string, models: Record<string, string>) => {
    // Settings của workspace chỉ ghi được khi thư mục dự án là thư mục đang mở.
    const ws = vscode.workspace.workspaceFolders?.find((f) => sameDir(f.uri.fsPath, dir));
    if (!ws) return false;
    const cfg = vscode.workspace.getConfiguration('aipso', ws.uri);
    await cfg.update('models.preset', preset, vscode.ConfigurationTarget.Workspace);
    for (const [agent, model] of Object.entries(models)) await cfg.update(`models.${agent}`, model, vscode.ConfigurationTarget.Workspace);
    return true;
  };
  const createFromDraft = async (draft: Record<string, unknown>, send: (m: ToWebview) => void) => {
    const r = formFromDraft(draft, m1Dir, m1Docs, m1Mockup);
    if (!r.ok) {
      m1Errors = r.errors;
      send({ type: 'm1.state', state: await m1State() });
      return;
    }
    if (r.form.topic.webStyle === SRS_STYLE && !(await srsColorsOf(m1Docs))) {
      m1Errors = { webStyle: 'Tài liệu chưa có bảng màu ở mục Giao diện. Thêm bảng màu hoặc chọn phong cách khác.' };
      send({ type: 'm1.state', state: await m1State() });
      return;
    }
    m1Errors = {};
    try {
      const created = await createProject(r.form, { registry, now: () => new Date(), aipsoVersion, knowledge: async (n) => findKnowledge(n, await knowledge.mine()) });
      m1Docs = [];
      m1Srs = undefined;
      m1Mockup = undefined;
      const wrote = await writeModelSettings(created.dir, r.form.preset, r.form.models);
      if (!wrote) log.appendLine(`Dự án ${created.dir} không phải thư mục đang mở: model chọn ở M1 chưa ghi vào Settings của workspace.`);
      await screenData('M0');
      // "Đề xuất chức năng": tạo xong thì đội Agent bắt đầu, Spec Agent đề xuất trước (UC-04 bước 7).
      await runProject(created.dir);
    } catch (e) {
      if (e instanceof ProjectExistsError) {
        const p = await new AipsoStore(e.dir).readJson(STORE_PATHS.project, ProjectFile);
        await registry.upsert({ id: p.id, name: p.name, dir: e.dir });
        open('M0');
        await screenData('M0');
        void vscode.window.showInformationMessage(`AIPSO: thư mục đã có dự án "${p.name}", đã mở dự án đó thay vì tạo mới.`);
        return;
      }
      void vscode.window.showErrorMessage(`AIPSO: chưa tạo được dự án. ${(e as Error).message}`);
    }
  };

  /* ---------- M0 Tất cả dự án, sao lưu (UC-03, UC-13) ---------- */
  const backupLimits = () => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    return { maxRuns: Math.max(1, Math.floor(cfg.get<number>('backup.maxRuns') ?? 20)), maxMB: Math.max(1, cfg.get<number>('backup.maxMB') ?? 500) };
  };
  const backup = async (dir: string) => {
    const store = new AipsoStore(dir);
    const p = await store.readJson(STORE_PATHS.project, ProjectFile);
    const runs = (await readdir(join(store.root, 'runs')).catch(() => [] as string[])).sort();
    const runId = runs.at(-1) ?? new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
    await backupAipso(dir, registry.backupRoot, p.id, runId, backupLimits());
  };
  const restore = async (id: string, dir: string) => {
    const b = await latestBackup(registry.backupRoot, id);
    if (!b) return void vscode.window.showWarningMessage('AIPSO: không còn bản sao của dự án này.');
    try {
      await restoreAipso(b, dir);
      void vscode.window.showInformationMessage('AIPSO: đã khôi phục .aipso/ từ bản sao gần nhất.');
    } catch (e) {
      void vscode.window.showErrorMessage(`AIPSO: ${(e as Error).message}`);
    }
  };
  /**
   * M1: tìm skill trên skills.sh theo chữ người dùng gõ (lọc stack, nguồn tin cậy trước, tối đa 8).
   * Nhớ kết quả theo từ khóa trong phiên để gõ lại không gọi mạng lần nữa.
   */
  const skillCache = new Map<string, { results: SkillCandidate[]; error: string | null }>();
  const searchSkills = async (query: string) => {
    const key = query.trim().toLowerCase();
    const hit = skillCache.get(key);
    if (hit) return hit;
    try {
      const out = await cliSkillSource(join(tmpdir(), 'aipso-skills')).find(queryOf(query));
      const r = { results: rankFor(query, parseFind(out), new Set(), 8), error: null };
      skillCache.set(key, r);
      return r;
    } catch (e) {
      return { results: [], error: `Không tìm được trên skills.sh (${(e as Error).message.slice(0, 120)}).` };
    }
  };
  /** Menu … ở M0 "Thêm skill cho khung": tìm trên skills.sh, chọn, cài vào .claude/skills/ của khung đã dựng (S2-24). */
  const addSkillFromMenu = async (dir: string) => {
    const source = cliSkillSource(join(dir, '.aipso', 'tmp', 'skills'));
    const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'AIPSO: thêm skill cho khung' }, (bar) =>
      addSkillsToKhung(dir, {
        askWishes: async () => {
          const s = await vscode.window.showInputBox({ title: 'Skill muốn thêm cho khung', prompt: 'Mỗi ý cách nhau bằng dấu phẩy. Ví dụ: tối ưu truy vấn Postgres, kiểm thử e2e', ignoreFocusOut: true });
          return s ? splitWishes(s) : undefined;
        },
        pick: async (cands) => {
          const items = cands.map((c) => ({ label: c.skill, description: `${c.repo} · ${c.installs.toLocaleString('vi-VN')} lượt cài${c.trusted ? '' : ' · nguồn khác, xem kỹ'}`, detail: `Cho ý: ${c.wish}${c.recommended ? ' · AIPSO đề xuất' : ''}`, picked: c.recommended, c }));
          const chosen = await vscode.window.showQuickPick(items, { canPickMany: true, title: 'Chọn skill cài vào khung', ignoreFocusOut: true });
          return chosen?.map((x) => x.c);
        },
        progress: (note) => bar.report({ message: note }),
      }, source, new Date()),
    );
    if (result.kind === 'no-khung') void vscode.window.showWarningMessage('AIPSO: dự án chưa có khung. Dựng khung trước rồi mới thêm skill.');
    else if (result.kind === 'not-found') void vscode.window.showWarningMessage(result.error ? `AIPSO: không tìm được skill (${result.error}).` : 'AIPSO: không tìm thấy skill hợp stack React · NestJS · Prisma · PostgreSQL.');
    else if (result.kind === 'done') {
      const ok = result.installs.filter((x) => x.ok);
      const bad = result.installs.filter((x) => !x.ok).map((x) => `${x.id}: ${x.problem}`);
      void vscode.window.showInformationMessage(`AIPSO: đã cài ${ok.length} skill vào .claude/skills/ và ghi vào CLAUDE.md của khung.${bad.length ? ` Không cài: ${bad.join('; ')}` : ''}`);
    }
  };
  const projectAction = async (id: string, action: string, sc?: 'M2' | 'M3' | 'M11') => {
    const entry = await registry.get(id);
    if (!entry) return;
    // Mở màn duyệt của dự án (M0 "Duyệt chức năng", "Duyệt kiến trúc"…): chọn dự án, không chạy đội Agent.
    if (action === 'review') {
      activeDir = entry.dir;
      open(sc ?? 'M3');
      await postView();
      return;
    }
    if (action === 'open') await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(entry.dir), { forceNewWindow: true });
    else if (action === 'stop') return stopProject(entry.dir, entry.name);
    else if (action === 'remove') {
      if (runner.runningDir && sameDir(runner.runningDir, entry.dir)) return void vscode.window.showWarningMessage(`AIPSO: dự án "${entry.name}" đang chạy. Dừng trước rồi mới gỡ khỏi danh sách.`);
      await registry.remove(id);
    }
    else if (action === 'relocate') {
      const r = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, openLabel: 'Chọn thư mục mới của dự án' });
      if (r?.[0]) {
        const p = await new AipsoStore(r[0].fsPath).readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
        if (p?.id === id) await registry.upsert({ id, name: p.name, dir: r[0].fsPath });
        else void vscode.window.showWarningMessage('AIPSO: thư mục này không chứa dự án đó (khác id trong .aipso/project.json).');
      }
    } else if (action === 'restore') await restore(id, entry.dir);
    else if (action === 'github') {
      // M0: nút GitHub của thẻ dự án mở màn GitHub của đúng dự án đó.
      activeDir = entry.dir;
      open('M5');
      await screenData('M5');
      return;
    } else if (action === 'addSkill') {
      await addSkillFromMenu(entry.dir);
      return;
    } else if (action === 'build') {
      // M0 "Build đủ chức năng": mở M4 để chọn Lần lượt/Song song rồi bấm build.
      activeDir = entry.dir;
      open('M4');
      await postView();
      return;
    }
    else await runProject(entry.dir);
    await screenData('M0');
  };
  /** Mở thư mục đã có .aipso/ thì thêm vào chỉ mục; mất .aipso/ mà còn bản sao thì hỏi khôi phục (UC-13). */
  const registerWorkspace = async () => {
    for (const f of vscode.workspace.workspaceFolders ?? []) {
      const dir = f.uri.fsPath;
      const p = await new AipsoStore(dir).readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
      if (p) {
        await registry.upsert({ id: p.id, name: p.name, dir });
        activeDir ??= dir;
        continue;
      }
      const known = await registry.findByDir(dir);
      if (known && (await latestBackup(registry.backupRoot, known.id))) {
        const pick = await vscode.window.showWarningMessage('Phát hiện dữ liệu AIPSO của dự án này bị xóa. Khôi phục?', 'Khôi phục');
        if (pick === 'Khôi phục' && vscode.workspace.isTrusted) await restore(known.id, dir);
      }
    }
  };

  /** Dữ liệu của màn vừa mở. */
  const screenData = async (screen: ScreenId, send: (m: ToWebview) => void = (m) => panels.post(m)) => {
    if (screen === 'M0') send({ type: 'projects.list', projects: await registry.summaries() });
    else if (screen === 'M1') send({ type: 'm1.state', state: await m1State() });
    else if (screen === 'M10') send({ type: 'kb.state', builtIn: [...BUILTIN_KNOWLEDGE], mine: await knowledge.mine(), select: null, error: null });
    else if (screen === 'M5') {
      // Trang đầu M5 liệt kê mọi dự án và repo GitHub của từng dự án, nên gửi kèm danh sách dự án.
      send({ type: 'projects.list', projects: await registry.summaries() });
      send({ type: 'gh.state', view: await buildGithubView(activeDir, ghMemo) });
    }
    else if (screen === 'M7') {
      const ai = (await readAi()).status;
      const report = await usage();
      // Gói Claude (S2-89): chi phí tháng theo gói = token chưa cache (lời gọi AI + Build mọi dự án) × giá gói ÷ sức chứa.
      const ucfg = vscode.workspace.getConfiguration('aipso');
      const p = planOf({ get: <T>(k: string) => ucfg.get<T>(k), isSet: () => true });
      const rate = Number(ucfg.get<number>('cost.vndPerUsd'));
      const plan = p ? { ...p, monthTokens: report.month.tokens + (await monthBuildTokens((await registry.list()).map((x) => x.dir), new Date())), vndPerUsd: rate > 0 ? rate : 26_000 } : null;
      send({ type: 'usage.report', report, ai: { mode: ai.mode, apiKeySet: ai.apiKeySet }, plan });
    } else if (screen === 'M6') send({ type: 'story.state', view: activeDir ? await readStory(activeDir) : null });
    else if (screen === 'M8') {
      const cfg = vscode.workspace.getConfiguration('aipso');
      const view = await readDashboard(await registry.list(), dashSelected, new Date(), { buildModel: cfg.get<string>('models.build'), vndPerUsd: cfg.get<number>('cost.vndPerUsd') || undefined });
      // Gói Claude (S2-89): token chưa cache đã dùng trong tháng (lời gọi AI + phiên Build mọi dự án) so với sức chứa gói.
      const plan = planOf({ get: <T>(k: string) => cfg.get<T>(k), isSet: () => true });
      view.plan = plan ? { ...plan, monthTokens: (await usage()).month.tokens + (await monthBuildTokens((await registry.list()).map((p) => p.dir), new Date())) } : null;
      // Môi trường và hạn mức tháng: thêm vào việc cần xử lý (nặng trước) để Dashboard bao quát mọi vấn đề.
      const rep = await usage();
      const lim = rep.limit;
      view.money = { label: rep.month.label, tokens: rep.month.tokens, tokensIn: rep.month.tokensIn, tokensOut: rep.month.tokensOut, calls: rep.month.calls, cacheHits: rep.month.cacheHits, usd: rep.month.usd, valueUsd: rep.month.valueUsd, days: rep.days, byModel: rep.byModel, limitPercent: lim.percent, limitTokens: lim.monthlyTokens };
      const missing = env ? env.checks.filter((c) => c.status === 'missing').map((c) => c.label) : [];
      view.health = { envOk: env ? !missing.length : null, envMissing: missing, quotaPercent: lim.percent, quotaLevel: lim.level };
      const extra: typeof view.issues = [];
      if (missing.length) extra.push({ tone: 'neg', title: `Thiếu ${missing.length} thành phần môi trường`, detail: missing.join(', '), projectId: null, project: null, action: 'env' });
      if (lim.level === 'over' || lim.level === 'warn') extra.push({ tone: lim.level === 'over' ? 'neg' : 'warn', title: lim.level === 'over' ? 'Đã hết hạn mức tháng' : `Đã dùng ${Math.round(lim.percent ?? 0)}% hạn mức tháng`, detail: lim.onLimit === 'pause' && lim.level === 'over' ? 'Không chạy lần mới cho tới khi nâng hạn mức' : 'Xem Usage & hạn mức', projectId: null, project: null, action: 'usage' });
      view.issues = [...extra, ...view.issues].sort((x, y) => ({ neg: 0, warn: 1, blue: 2 })[x.tone] - ({ neg: 0, warn: 1, blue: 2 })[y.tone]);
      send({ type: 'dashboard.state', view });
    }
    else if (screen === 'M9') await postAi(send);
    else if (screen === 'M12') {
      await postAi(send);
      send({ type: 'settings.state', view: await settingsView() });
    }
    else if (screen === 'M2' || screen === 'M3' || screen === 'M4' || screen === 'M11') await postView(send);
  };

  // Chạy thử bằng Agent giả: dự án nằm trong globalStorage, không ghi vào workspace. Chạy tiếp cũng là lệnh này (checkpoint bỏ qua phần đã đạt).
  /** Lần chạy gần nhất là chạy thử (Agent giả): chỉ khi đó "Chạy tiếp" mà chưa chọn dự án mới chạy lại bản thử. */
  let lastDemo = false;
  const runDemo = async () => {
    lastDemo = true;
    activeDir = null;
    await postView();
    if (queueIfEnding(demoDir)) return;
    if (!vscode.workspace.isTrusted) {
      void vscode.window.showWarningMessage('AIPSO: cần tin cậy thư mục (Workspace Trust) để chạy đội Agent.');
      return;
    }
    if (await limitBlocks()) return;
    open('M3');
    const keepRuns = vscode.workspace.getConfiguration('aipso').get<number>('backup.maxRuns') ?? 20;
    runner.start({ type: 'start', projectDir: demoDir, untilStep: 'scaffold', demo: true, keepRuns: Math.max(1, Math.floor(keepRuns)) });
  };
  /**
   * Bấm Chạy tiếp khi dự án này đang dừng (làm nốt việc dở, hoặc tiến trình con chưa thoát): hẹn chạy lại khi dừng xong thay
   * vì báo "đang chạy" rồi bỏ qua. Lúc còn đang dừng thì chỉ chạy lại khi dừng đúng vì Tạm dừng (xong hẳn, chờ duyệt thì thôi).
   */
  const queueIfEnding = (dir: string): boolean => {
    if (!runner.ending || !runner.runningDir || !sameDir(runner.runningDir, dir)) return false;
    restartAfter = { dir, always: restartAfter?.always === true || runner.snapshot.status !== 'running' };
    runner.queueResume();
    return true;
  };
  /** Chạy đội Agent thật trên thư mục dự án (bản POC theo SRS); chạy tiếp cũng là lệnh này (checkpoint). */
  const runProject = async (dir: string, o: { stay?: boolean } = {}) => {
    if (!vscode.workspace.isTrusted) {
      void vscode.window.showWarningMessage('AIPSO: cần tin cậy thư mục (Workspace Trust) để chạy đội Agent.');
      return postView();
    }
    // Không chạy được (hết hạn mức, cấu hình AI lỗi) thì vẽ lại để nút vừa bấm không kẹt ở trạng thái tắt.
    if (await limitBlocks()) return postView();
    const ai = await aiConfig();
    if (!ai) return postView();
    if (queueIfEnding(dir)) {
      activeDir = dir;
      if (!o.stay) open('M3');
      return postView();
    }
    // Mỗi cửa sổ chạy một dự án một lúc: đang chạy dự án khác thì nói rõ dự án nào và cho đổi, không từ chối chung chung.
    if (runner.runningDir && !sameDir(runner.runningDir, dir)) {
      const [other, mine] = [await runningName(), (await registry.findByDir(dir))?.name ?? basename(dir)];
      const swap = 'Dừng dự án đó, chạy dự án này';
      const pick = await vscode.window.showWarningMessage(`AIPSO: đang chạy dự án "${other}". Mỗi cửa sổ chạy một dự án một lúc, nên "${mine}" chưa chạy được.`, swap);
      if (pick !== swap) return postView();
      if (runner.runningDir && !sameDir(runner.runningDir, dir)) {
        stopNow();
        restartAfter = { dir, always: true };
        activeDir = dir;
        if (!o.stay) open('M3');
        return postView();
      }
    }
    // Bấm Chạy tiếp tay (hoặc tới giờ tự chạy) thì bỏ hẹn cũ.
    autoResume.cancel();
    lastDemo = false;
    activeDir = dir;
    if (!o.stay) open('M3');
    await postView();
    // Còn yêu cầu bổ sung dở (chờ, tạm dừng, lỗi): Chạy tiếp chạy đúng yêu cầu đó, không chạy luồng chính (S2-75).
    const cr = await openChange(dir).catch(() => null);
    // Đang chạy dự án khác thì không đổi dự án đang xem sang trạng thái của dự án kia.
    // Báo cáo dự án trong khung (S2-91): chép đầu vào theo Settings, tiền theo chế độ AI (S2-89).
    const rcfg = vscode.workspace.getConfiguration('aipso');
    const reader = { get: <T>(k: string) => rcfg.get<T>(k), isSet: () => true };
    const pricing = projectPricing(reader);
    const report = { copyInputs: rcfg.get<boolean>('report.copyInputs') !== false, cost: { vndPerUsd: pricing.vndPerUsd, plan: pricing.plan, buildModel: ai.models.build } };
    if (runner.start({ type: 'start', projectDir: dir, untilStep: 'scaffold', demo: false, ai, packsDir: context.asAbsolutePath(join('dist', 'stack-packs')), skillsDir: context.asAbsolutePath('skills'), report, ...(cr ? { cr: cr.id } : {}) })) await postView();
  };
  /**
   * "Chạy tiếp" ở M3: chạy dự án đang xem. Chưa chọn dự án (vừa tải lại cửa sổ, mở M3 từ Dashboard) thì lấy dự án duy nhất
   * đang dở; nhiều dự án dở thì mở màn Dự án để chọn. Không bao giờ âm thầm chạy dự án thử thay dự án thật.
   */
  const resumeActive = async () => {
    if (activeDir) return runProject(activeDir);
    if (lastDemo) return runDemo();
    const open_ = (await registry.summaries()).filter((p) => p.status === 'paused' || p.status === 'failed' || p.status === 'running');
    if (open_.length === 1) return runProject(open_[0]!.dir);
    open('M0');
    void vscode.window.showWarningMessage(open_.length ? 'AIPSO: có nhiều dự án đang dở. Bấm "Chạy tiếp" trên thẻ của dự án cần chạy ở màn Dự án.' : 'AIPSO: chưa chọn dự án để chạy tiếp. Mở màn Dự án và chọn dự án.');
  };
  /** Lần thử kết nối AI gần nhất, hiện trên M9. */
  let aiProbe: AiProbe | null = null;
  const readAi = async () => {
    const cfg = vscode.workspace.getConfiguration('aipso');
    const reader = {
      get: <T>(key: string) => cfg.get<T>(key),
      isSet: (key: string) => {
        const i = cfg.inspect(key);
        return i?.globalValue !== undefined || i?.workspaceValue !== undefined || i?.workspaceFolderValue !== undefined;
      },
    };
    // Key chỉ đi vào cấu hình chạy ở chế độ apiKey (readAiConfig lo việc này); ở đây đọc để M9 báo đã lưu hay chưa.
    const key = await context.secrets.get('aipso.anthropicApiKey');
    return readAiConfig(reader, key, join(context.globalStorageUri.fsPath, 'llm-cache'));
  };
  /** Gửi khối "AI và model" cho M9 (UC-02 bước 5). */
  const postAi = async (send: (m: ToWebview) => void = (m) => panels.post(m)) => {
    const r = await readAi();
    send({ type: 'ai.status', status: { ...r.status, probe: aiProbe } });
    return r;
  };
  /** Cấu hình AI để chạy; còn lỗi thì báo và trả undefined (không cho chạy, FR-26). */
  const aiConfig = async () => {
    const r = await postAi();
    for (const w of r.warnings) log.appendLine(`Cảnh báo model: ${w}`);
    if (r.errors.length) {
      void vscode.window.showErrorMessage(`AIPSO: ${r.errors.join(' ')}`);
      return undefined;
    }
    return r.ai;
  };
  const testAi = async () => {
    const ai = await aiConfig();
    if (!ai) return;
    aiProbe = { state: 'running', model: ai.models.extract };
    await postAi();
    const res = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `AIPSO: đang thử kết nối AI bằng ${ai.models.extract}…` },
      () => runner.probe({ type: 'probe', ai }),
    );
    const at = new Date().toISOString();
    if (res.type === 'error') {
      aiProbe = { state: 'error', message: res.message, at };
      await postAi();
      void vscode.window.showErrorMessage(`AIPSO: chưa kết nối được AI. ${res.message}`);
      return;
    }
    const { type: _t, ...ok } = res;
    aiProbe = { state: 'ok', ...ok, at };
    await postAi();
    const src = res.provider === 'anthropic' ? 'API key' : 'gói Claude trên máy';
    void vscode.window.showInformationMessage(
      `AIPSO: kết nối AI được (${src}, ${res.model}). Trả lời "${res.reply}" sau ${(res.durationMs / 1000).toFixed(1)} giây, ${res.tokensIn} token vào, ${res.tokensOut} token ra.`,
    );
  };
  registerUpdater(context, log);
  void registerWorkspace().then(() => usage()).catch((e: unknown) => log.appendLine(`Lỗi đọc dự án: ${(e as Error).message}`));
  const open = (screen: ScreenId, filter?: NavFilter) => {
    current = screen;
    navFilter = filter ?? null;
    panels.open(screen);
  };
  const sidebar = new SidebarProvider(context.extensionUri, (raw, reply) => {
    if ((raw as { type?: string } | null)?.type === 'ready') void refreshSidebar();
    safeHandle(raw, current, reply);
  });
  /** Khung bên theo mockup: số đếm, dự án gần đây, đội Agent, môi trường, hạn mức tháng, kết nối AI. */
  let sidebarAt = 0;
  const refreshSidebar = async (force = true) => {
    // Sự kiện đội Agent dồn dập: tối đa một lần mỗi 2 giây (trừ khi cần ngay).
    if (!force && Date.now() - sidebarAt < 2000) return;
    sidebarAt = Date.now();
    const list = await registry.summaries();
    const snap = runner.snapshot;
    const runningTasks = Object.values(snap.tasks).filter((t) => t.state === 'running' || t.state === 'retrying');
    const report = await usage();
    const ai = (await readAi()).status;
    const opts = activeDir ? await new AipsoStore(activeDir).readJson(STORE_PATHS.runOptions, RunOptions).catch(() => null) : null;
    sidebar.post({
      type: 'sidebar.state',
      state: {
        projects: list.length,
        running: list.filter((p) => p.status === 'running').length,
        waiting: list.filter((p) => p.status === 'paused' && (p.pauseReason === 'review' || p.pauseReason === 'tickets')).length,
        recent: [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3),
        stoppingId: snap.stopping && runner.runningDir ? (list.find((p) => sameDir(p.dir, runner.runningDir!))?.id ?? null) : null,
        team: { status: snap.status, agents: [...new Set(runningTasks.map((t) => t.agent))], active: runningTasks.length, workers: opts?.workers ?? 3 },
        env: env ? { ok: env.checks.every((c) => c.status !== 'missing'), missing: env.checks.filter((c) => c.status === 'missing').length } : null,
        usage: { tokens: report.month.tokens, limit: report.limit.monthlyTokens },
        ai: { label: ai.mode === 'subscription' ? 'Gói Claude (Claude Code)' : 'API key Anthropic', connected: aiProbe ? aiProbe.state === 'ok' : null },
      },
    });
  };
  const checkEnv = async () => {
    env = await runDoctor(defaultExec, await sysInfo(context.secrets));
    panels.post({ type: 'env.report', report: env });
    await postAi();
    void refreshSidebar();
  };

  context.subscriptions.push(
    log,
    panels,
    status,
    vscode.commands.registerCommand('aipso.openUsage', () => open('M7')),
    vscode.window.registerWebviewViewProvider(SidebarProvider.viewType, sidebar),
    vscode.commands.registerCommand('aipso.newProject', () => open('M1')),
    vscode.commands.registerCommand('aipso.openProjects', () => open('M0')),
    vscode.commands.registerCommand('aipso.openAgents', () => open('M3')),
    vscode.commands.registerCommand('aipso.openDashboard', () => open('M8')),
    vscode.commands.registerCommand('aipso.runDemo', () => runDemo()),
    vscode.commands.registerCommand('aipso.testAi', () => testAi()),
    vscode.commands.registerCommand('aipso.checkEnv', async () => {
      open('M9');
      await checkEnv();
    }),
    vscode.commands.registerCommand('aipso.setApiKey', async () => {
      const key = await vscode.window.showInputBox({
        title: 'AIPSO: Đặt API key',
        prompt: 'Dán API key Anthropic. Key được lưu trong SecretStorage của editor, không ghi vào dự án.',
        password: true,
        ignoreFocusOut: true,
      });
      if (!key) return;
      await context.secrets.store('aipso.anthropicApiKey', key.trim());
      vscode.window.showInformationMessage('AIPSO: đã lưu API key.');
    }),
  );
}

export function deactivate(): void {}
