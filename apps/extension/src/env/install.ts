/** Lệnh PowerShell cho nút "Cài giúp tôi" và "Đăng nhập Claude" ở M9 (S2-132). Chuỗi cố định, chạy trong terminal hiện cho người dùng xem. */
export type InstallTool = 'node' | 'git' | 'claude' | 'login';

/** Terminal kế thừa PATH cũ của editor: nạp lại để thấy công cụ vừa cài. */
const REFRESH = "$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')";
const DONE = "Write-Host 'Cai xong thi dong het cua so editor, mo lai, roi bam Kiem tra lai.'";

/** Có winget thì cài bằng winget (người dùng tự đồng ý điều khoản), không thì dùng đường lui. */
const viaWinget = (id: string, fallback: string) => `if (Get-Command winget -ErrorAction SilentlyContinue) { winget install -e --id ${id} } else { ${fallback} }; ${DONE}`;

const COMMANDS: Record<InstallTool, string> = {
  node: viaWinget('OpenJS.NodeJS.22', "Start-Process 'https://nodejs.org/en/download'"),
  git: viaWinget('Git.Git', "Start-Process 'https://git-scm.com/download/win'"),
  claude: viaWinget('Anthropic.ClaudeCode', 'irm https://claude.ai/install.ps1 | iex'),
  login: `${REFRESH}; claude auth login`,
};

export const installCommand = (tool: InstallTool): string => COMMANDS[tool];
