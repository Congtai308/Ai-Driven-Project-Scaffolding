import type {
  AgentStepDto, BuildReportBody, BuildReportDto, ConfirmProjectBody, MetricsSummaryDto, CreateProjectBody, FileEntryDto, ProjectDto, ProjectListItemDto, RunDto, StackDto, StartBuildBody,
} from '@aipco/contracts';

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly errors?: Record<string, string>) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  } catch {
    throw new ApiError(0, 'Không thể kết nối máy chủ');
  }
  const text = await res.text();
  const body = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(res.status, body?.message ?? res.statusText, body?.errors);
  return body as T;
}

export const api = {
  stacks: () => call<StackDto[]>('/stacks'),
  projects: () => call<ProjectListItemDto[]>('/projects'),
  project: (id: string) => call<ProjectDto>(`/projects/${id}`),
  createProject: (body: CreateProjectBody) => call<ProjectDto>('/projects', { method: 'POST', body: JSON.stringify(body) }),
  confirm: (id: string, body: ConfirmProjectBody) => call<ProjectDto>(`/projects/${id}/confirm`, { method: 'POST', body: JSON.stringify(body) }),
  run: (id: string) => call<RunDto>(`/runs/${id}`),
  steps: (id: string) => call<AgentStepDto[]>(`/runs/${id}/steps`),
  files: (id: string) => call<FileEntryDto[]>(`/runs/${id}/files`),
  file: (id: string, path: string) => call<{ path: string; content: string }>(`/runs/${id}/file?path=${encodeURIComponent(path)}`),
  downloadUrl: (id: string) => `/api/runs/${id}/download`,
  eventsUrl: (id: string) => `/api/runs/${id}/events`,
  metrics: () => call<MetricsSummaryDto>('/metrics/summary'),
  buildReports: (projectId: string) => call<BuildReportDto[]>(`/projects/${projectId}/build-reports`),
  startBuild: (projectId: string, body: StartBuildBody) => call<ProjectDto>(`/projects/${projectId}/build`, { method: 'POST', body: JSON.stringify(body) }),
  cancelRun: (runId: string) => call<RunDto>(`/runs/${runId}/cancel`, { method: 'POST' }),
  stopApp: (projectId: string) => call<{ accepted: boolean }>(`/projects/${projectId}/app/stop`, { method: 'POST' }),
  uploadBuildReport: (projectId: string, body: BuildReportBody) => call<{ id: string }>(`/projects/${projectId}/build-reports`, { method: 'POST', body: JSON.stringify(body) }),
};
