import { checkModels, LLM_AGENTS, ModelPreset, resolveModels, type AgentModels, type AiRunConfig, type AiStatus } from '@aipco/contracts';

/** Phần Settings "aipso" cần đọc; tách khỏi vscode để test. isSet: người dùng tự đặt (không phải giá trị mặc định). */
export interface SettingsReader {
  get<T>(key: string): T | undefined;
  isSet(key: string): boolean;
}

export interface AiConfigResult {
  /** undefined khi còn lỗi: không cho chạy (FR-26, UC-02 5a). */
  ai?: AiRunConfig;
  errors: string[];
  warnings: string[];
  /** Cho khối "AI và model" trên M9; không chứa API key. */
  status: Omit<AiStatus, 'probe'>;
}

/** Cấu hình AI cho bộ chạy (mục 7 SRS): chế độ, model từng Agent theo gói nhanh và Settings, API key (chỉ chế độ apiKey). */
export function readAiConfig(s: SettingsReader, storedKey: string | undefined, cacheDir: string): AiConfigResult {
  const mode = s.get<string>('ai.mode') === 'apiKey' ? 'apiKey' : 'subscription';
  const preset = ModelPreset.catch('balanced').parse(s.get('models.preset'));
  const overrides: Partial<AgentModels> = {};
  for (const agent of LLM_AGENTS) {
    const v = s.get<string>(`models.${agent}`);
    if (s.isSet(`models.${agent}`) && v) overrides[agent] = v.trim();
  }
  const models = resolveModels(preset, overrides);
  const issues = checkModels(models);
  const errors = issues.filter((i) => i.level === 'error').map((i) => i.message);
  const warnings = issues.filter((i) => i.level === 'warning').map((i) => i.message);
  if (mode === 'apiKey' && !storedKey) errors.push('Chế độ AI là apiKey nhưng chưa có API key. Chạy lệnh "AIPSO: Đặt API key".');
  const status: AiConfigResult['status'] = {
    mode,
    preset,
    apiKeySet: !!storedKey,
    agents: LLM_AGENTS.map((agent) => {
      const issue = issues.find((i) => i.agent === agent);
      return { agent, model: models[agent], source: agent in overrides ? 'settings' : 'preset', level: issue?.level ?? 'ok', message: issue?.message ?? null };
    }),
    errors,
  };
  if (errors.length) return { errors, warnings, status };
  const ai: AiRunConfig = { mode, models, cacheDir };
  if (mode === 'apiKey') ai.apiKey = storedKey;
  return { ai, errors, warnings, status };
}
