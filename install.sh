#!/bin/sh

install_design_kit() (
    set -eu
    fail() { printf '%s\n' "$*" >&2; exit 1; }
    usage='用法：sh install.sh {codex|claude|both} --version vX.Y.Z (--sha256 HEX | --dry-run)'

    case ${1:-} in
        -h|--help) printf '%s\n' "$usage"; exit 0 ;;
        codex|claude|both) client=$1; shift ;;
        *) fail "$usage" ;;
    esac

    version=''
    expected=''
    dry_run=false
    while [ "$#" -gt 0 ]; do
        case $1 in
            --dry-run) dry_run=true; shift ;;
            --version)
                [ "$#" -ge 2 ] || fail "$usage"
                case $2 in
                    v[0-9]*) ;;
                    *) fail '版本必须是以 v 开头的版本标签，例如 v1.0.0。' ;;
                esac
                case $2 in
                    *[!a-zA-Z0-9._-]*) fail '版本标签包含不支持的字符。' ;;
                esac
                version=$2
                shift 2 ;;
            --sha256)
                [ "$#" -ge 2 ] || fail "$usage"
                expected=$2
                shift 2 ;;
            *) fail "$usage" ;;
        esac
    done

    [ -n "$version" ] || fail "请用 --version 指定发布版本。"
    if ! "$dry_run"; then
        [ "${#expected}" -eq 64 ] || fail "请用 --sha256 指定可信的 64 位十六进制摘要。"
        case $expected in *[!a-fA-F0-9]*) fail "无效的 SHA-256 摘要。" ;; esac
        expected=$(printf '%s' "$expected" | tr A-F a-f)
    fi

    case ${HOME:-} in
        /*) ;;
        *) fail 'HOME 必须是绝对路径。' ;;
    esac
    case $client in
        codex) set -- "$HOME/.agents/skills/design-kit" ;;
        claude) set -- "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/design-kit" ;;
        both) set -- "$HOME/.agents/skills/design-kit" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/design-kit" ;;
    esac
    url="https://github.com/rongjie1105/design-kit/releases/download/$version/design-kit.zip"
    for destination do
        case $destination in
            /*) ;;
            *) fail 'Claude Code 配置目录必须是绝对路径。' ;;
        esac
        printf '安装目录：%s\n' "$destination"
        [ ! -e "$destination" ] && [ ! -L "$destination" ] ||
            fail "安装目录已存在，请先备份并移走：$destination"
    done
    printf '下载地址：%s\n' "$url"
    if "$dry_run"; then exit 0; fi

    for dependency in curl unzip node; do
        command -v "$dependency" >/dev/null 2>&1 || fail "缺少命令：$dependency"
    done
    temp_root=${TMPDIR:-/tmp}
    case $temp_root in /*) ;; *) temp_root=/tmp ;; esac
    workdir=$(mktemp -d "${temp_root%/}/design-kit.XXXXXXXX")
    pending=''
    trap 'if [ -n "$pending" ]; then rm -rf "$pending"; fi; rm -rf "$workdir"' 0
    trap 'exit 1' HUP INT TERM

    curl -q -fsSL --proto '=https' --proto-redir '=https' -o "$workdir/design-kit.zip" "$url"
    actual=$(node -e '
        const bytes = require("node:fs").readFileSync(process.argv[1]);
        console.log(require("node:crypto").createHash("sha256").update(bytes).digest("hex"));
    ' "$workdir/design-kit.zip")
    [ "$actual" = "$expected" ] || fail 'SHA-256 校验失败，已停止解压和安装。'
    unzip -q "$workdir/design-kit.zip" -d "$workdir"
    kit="$workdir/design-kit"
    [ -f "$kit/SKILL.md" ] && [ -d "$kit/scripts" ] &&
        [ -d "$kit/references" ] && [ -d "$kit/assets" ] ||
        fail '安装包缺少 SKILL.md 或运行时目录。'

    for destination do
        mkdir -p "${destination%/*}"
        mkdir "$destination"
        pending=$destination
        cp -R "$kit/." "$destination/"
        pending=''
        printf '安装完成：%s\n' "$destination"
    done
    printf '%s\n' '请重新开启客户端会话以加载 Design Kit。'
)

install_design_kit "$@"
