#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if [ ! -d node_modules ]; then
  echo "[1/2] 安装依赖…"
  npm install
fi

echo "[2/2] 启动开发服务器 http://localhost:5173"
npm run dev
