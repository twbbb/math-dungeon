#!/bin/bash
#
# 🎮 游戏中心一键部署脚本
#
# 用法:
#   ./deploy.sh                  # 部署所有内容（首页 + 全部游戏）
#   ./deploy.sh math-dungeon     # 只部署指定游戏
#   ./deploy.sh --portal         # 只更新游戏中心首页
#   ./deploy.sh --list           # 查看服务器上已部署的游戏
#   ./deploy.sh --remove <name>  # 移除某个游戏
#
# 配置说明:
#   - SSH_HOST: SSH连接名（对应 ~/.ssh/config 中的 Host）
#   - REMOTE_BASE: 服务器上的游戏根目录
#

set -e

# ========== 配置 ==========
SSH_HOST="gz"
REMOTE_BASE="/var/www/games"
SERVER_IP="43.139.241.194"
DOMAINS=("twbbb.cn" "westian.cn")
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# 已知的游戏目录（在项目根目录下的子目录）
GAME_DIRS=("math-dungeon")

# ========== 颜色 ==========
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# ========== 函数 ==========
print_banner() {
    echo -e "${CYAN}"
    echo "╔══════════════════════════════════════╗"
    echo "║     🎮 游戏中心部署工具 v2.0        ║"
    echo "╚══════════════════════════════════════╝"
    echo -e "${NC}"
}

list_games() {
    echo -e "${BLUE}📋 服务器上已部署的游戏:${NC}"
    echo "─────────────────────────────────"
    ssh "$SSH_HOST" "ls -1d ${REMOTE_BASE}/*/ 2>/dev/null | while read dir; do
        name=\$(basename \"\$dir\")
        size=\$(du -sh \"\$dir\" 2>/dev/null | cut -f1)
        mtime=\$(stat -c '%y' \"\$dir\" 2>/dev/null | cut -d'.' -f1)
        echo \"  🎮 \$name  (\$size, 更新于 \$mtime)\"
    done" 2>/dev/null || echo "  (无已部署的游戏)"
    echo "─────────────────────────────────"
    for domain in "${DOMAINS[@]}"; do
        echo -e "  🌐 ${CYAN}https://${domain}/${NC}"
    done
}

remove_game() {
    local game_name="$1"
    if [ -z "$game_name" ]; then
        echo -e "${RED}❌ 请指定要移除的游戏名${NC}"
        exit 1
    fi
    echo -e "${YELLOW}🗑️  移除游戏: ${game_name}${NC}"
    ssh "$SSH_HOST" "rm -rf ${REMOTE_BASE}/${game_name}"
    echo -e "${GREEN}✅ 已移除: ${game_name}${NC}"
}

deploy_portal() {
    echo -e "${BLUE}📄 部署游戏中心首页...${NC}"
    if [ -f "${SCRIPT_DIR}/index.html" ]; then
        scp "${SCRIPT_DIR}/index.html" "${SSH_HOST}:${REMOTE_BASE}/index.html"
        echo -e "${GREEN}✅ 首页已更新${NC}"
    else
        echo -e "${RED}❌ 找不到 index.html${NC}"
        exit 1
    fi
}

deploy_game() {
    local game_name="$1"
    local local_dir="${SCRIPT_DIR}/${game_name}"
    local remote_dir="${REMOTE_BASE}/${game_name}"

    if [ ! -d "$local_dir" ]; then
        echo -e "${RED}❌ 找不到游戏目录: ${local_dir}${NC}"
        exit 1
    fi

    echo -e "${BLUE}🎮 部署游戏: ${YELLOW}${game_name}${NC}"
    echo -e "${BLUE}📁 本地路径: ${YELLOW}${local_dir}${NC}"
    echo -e "${BLUE}📂 远程路径: ${YELLOW}${remote_dir}${NC}"
    echo ""

    # 确保远程目录存在
    ssh "$SSH_HOST" "mkdir -p ${remote_dir}"

    # 使用rsync同步文件（快速增量更新）
    echo -e "${BLUE}🚀 正在同步文件...${NC}"
    rsync -avz --delete \
        --exclude='.git' \
        --exclude='.gitignore' \
        --exclude='.codebuddy' \
        --exclude='.kuai.yaml' \
        --exclude='deploy.sh' \
        --exclude='*.py' \
        --exclude='node_modules' \
        --exclude='.DS_Store' \
        --exclude='__pycache__' \
        "${local_dir}/" \
        "${SSH_HOST}:${remote_dir}/"

    echo -e "${GREEN}✅ ${game_name} 部署完成${NC}"
}

deploy_all() {
    print_banner
    echo -e "${BLUE}🖥️  目标服务器: ${YELLOW}${SSH_HOST} (${SERVER_IP})${NC}"
    echo ""

    # 1. 部署游戏中心首页
    deploy_portal
    echo ""

    # 2. 部署所有游戏
    for game in "${GAME_DIRS[@]}"; do
        deploy_game "$game"
        echo ""
    done

    echo -e "${GREEN}╔══════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║     ✅ 全部部署成功！                ║${NC}"
    echo -e "${GREEN}╚══════════════════════════════════════╝${NC}"
    echo ""
    for domain in "${DOMAINS[@]}"; do
        echo -e "  🏠 游戏中心: ${CYAN}https://${domain}/${NC}"
        for game in "${GAME_DIRS[@]}"; do
            echo -e "  🎮 ${game}: ${CYAN}https://${domain}/${game}/${NC}"
        done
    done
    echo ""
}

# ========== 主逻辑 ==========
case "${1}" in
    --list|-l)
        print_banner
        list_games
        ;;
    --remove|-r)
        print_banner
        remove_game "$2"
        ;;
    --portal|-p)
        print_banner
        deploy_portal
        ;;
    --help|-h)
        print_banner
        echo "用法:"
        echo "  ./deploy.sh                  部署所有内容（首页 + 全部游戏）"
        echo "  ./deploy.sh <game-name>      只部署指定游戏"
        echo "  ./deploy.sh --portal         只更新游戏中心首页"
        echo "  ./deploy.sh --list           查看已部署的游戏"
        echo "  ./deploy.sh --remove <name>  移除某个游戏"
        echo "  ./deploy.sh --help           显示帮助"
        echo ""
        echo "已配置的游戏: ${GAME_DIRS[*]}"
        ;;
    *)
        if [ -n "$1" ]; then
            print_banner
            deploy_game "$1"
        else
            deploy_all
        fi
        ;;
esac
