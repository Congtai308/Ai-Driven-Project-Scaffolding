#!/usr/bin/env bash
# AIPCO setup cho macOS / Linux – chạy 1 lệnh (R-ENV-6). Do AIPCO sinh – không sửa.
#   bash scripts/setup.sh            Tùy chọn: --skip-claude  --skip-docker
set -uo pipefail
cd "$(dirname "$0")/.."

SKIP_CLAUDE=0; SKIP_DOCKER=0
for a in "$@"; do case "$a" in --skip-claude) SKIP_CLAUDE=1 ;; --skip-docker) SKIP_DOCKER=1 ;; esac; done

NODE_MAJOR=$(sed -n 's/.*"node": *"\([0-9]*\)".*/\1/p' scripts/doctor.config.json)
PROBLEMS=0
step() { printf '\n\033[36m[%s] %s\033[0m\n' "$1" "$2"; }
ok()   { printf '  \033[32mOK\033[0m  %s\n' "$1"; }
info() { printf '  ..  %s\n' "$1"; }
bad()  { PROBLEMS=$((PROBLEMS + 1)); printf '  \033[31m!!\033[0m  %s\n      \033[33m-> %s\033[0m\n' "$1" "$2"; }
has()  { command -v "$1" >/dev/null 2>&1; }
OS=$(uname -s)

echo "AIPCO setup – chuẩn bị môi trường (Node $NODE_MAJOR, Docker, Claude Code, Playwright)"

# ---------------------------------------------------------------- 1. Node
step 1 "Node.js $NODE_MAJOR"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
node_major() { node -v 2>/dev/null | sed 's/^v\([0-9]*\).*/\1/'; }
if [ "$(node_major)" = "$NODE_MAJOR" ]; then ok "Node $(node -v)"
else
  if ! has nvm; then
    info "Cài nvm (trình quản lý phiên bản Node)"
    curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
    . "$NVM_DIR/nvm.sh"
  fi
  nvm install "$NODE_MAJOR" && nvm use "$NODE_MAJOR" >/dev/null
  if [ "$(node_major)" = "$NODE_MAJOR" ]; then ok "Node $(node -v) (nvm)"; else bad "Chưa có Node $NODE_MAJOR" "nvm install $NODE_MAJOR && nvm use $NODE_MAJOR"; fi
fi

# ---------------------------------------------------------------- 2. Git
step 2 "Git"
if has git; then ok "$(git --version)"
else bad "Chưa có Git" "$([ "$OS" = Darwin ] && echo 'xcode-select --install' || echo 'sudo apt install git')"; fi
if has git && [ ! -d .git ]; then
  git init -q && git add -A && git -c user.name=AIPCO -c user.email=aipco@local commit -q -m "chore: gói ngữ cảnh AIPCO (baseline)" && ok "Đã tạo git repo + commit baseline"
fi
if printf '%s' "$PWD" | LC_ALL=C grep -q '[^!-~]'; then bad "Thư mục dự án có dấu hoặc dấu cách: $PWD" "Chuyển dự án sang đường dẫn không dấu"; fi

# ---------------------------------------------------------------- 3. Claude Code
step 3 "Claude Code"
if [ "$SKIP_CLAUDE" = 1 ]; then info "Bỏ qua (--skip-claude)"
else
  if has npm && npm ls -g --depth=0 2>/dev/null | grep -q '@anthropic-ai/claude-code'; then
    info "Gỡ bản Claude Code cài bằng npm (đã cũ)"; npm uninstall -g @anthropic-ai/claude-code >/dev/null
  fi
  if ! has claude && [ ! -x "$HOME/.local/bin/claude" ]; then
    info "Cài Claude Code bằng trình cài chính thức"
    curl -fsSL https://claude.ai/install.sh | bash
  fi
  case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *)
    export PATH="$HOME/.local/bin:$PATH"
    for rc in "$HOME/.zshrc" "$HOME/.bashrc"; do
      [ -f "$rc" ] && ! grep -q '.local/bin' "$rc" && echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$rc"
    done ;;
  esac
  if has claude; then ok "Claude Code $(claude --version)"; else bad "Chưa gọi được claude" "Mở terminal mới rồi gõ: claude --version"; fi
fi

# ---------------------------------------------------------------- 4. Thư viện + trình duyệt test
step 4 "Thư viện dự án + trình duyệt Playwright"
[ -f .env ] || { cp .env.example .env && ok "Đã tạo .env"; }
if has npm; then
  if npm install --no-audit --no-fund; then ok "npm install"; else bad "npm install lỗi" "Xem log ở trên; thử: npm cache clean --force rồi chạy lại"; fi
  PW="npx playwright install chromium"; [ "$OS" = Linux ] && PW="npx playwright install --with-deps chromium"
  if $PW; then ok "Chromium cho Playwright"; else bad "Chưa tải được Chromium" "Kiểm tra mạng/proxy rồi chạy: $PW"; fi
else bad "Không có npm" "Cài Node ở bước 1 trước"; fi

# ---------------------------------------------------------------- 5. Docker + database
step 5 "Docker + database"
if [ "$SKIP_DOCKER" = 1 ] || [ "${AIPCO_DEVCONTAINER:-}" = 1 ]; then info "Bỏ qua Docker"
elif ! has docker; then bad "Chưa cài Docker" "https://www.docker.com/products/docker-desktop/"
else
  if ! docker info >/dev/null 2>&1 && [ "$OS" = Darwin ]; then info "Mở Docker Desktop…"; open -a Docker; fi
  for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
  if docker info >/dev/null 2>&1; then if npm run db:up; then ok "Database đã bật"; else bad "Chưa bật được database" "docker compose logs db"; fi; else bad "Docker chưa chạy" "Mở Docker Desktop / sudo systemctl start docker rồi chạy lại"; fi
fi

# ---------------------------------------------------------------- 6. Doctor
step 6 "Kiểm tra cuối (doctor)"
if has node; then node scripts/doctor.mjs || { [ "$PROBLEMS" -gt 0 ] || PROBLEMS=1; }; fi

echo
if [ "$PROBLEMS" -gt 0 ]; then printf '\033[31mCòn vấn đề – sửa theo các dòng "->" ở trên rồi chạy lại.\033[0m\n'; exit 1; fi
printf '\033[32mSẵn sàng!\033[0m Tiếp theo:  claude   rồi gõ:  Đọc PROMPT.md và thực hiện đúng theo đó.\n'
