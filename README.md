# Multi-Agent Cluster Console (MACC)

通用 Multi-Agent Cluster 监控控制台（P0）：通过 **Add MAC** 加载工程目录，经标准 `mac.yaml` + CLI 适配器监控会话状态、组织树、Workspace 与 Events。

## 架构

- **Web**（`:12005`）：三栏 Console — Navigator / Workbench / Inspector
- **API**（`:8010`）：MAC 注册、session 代理、snapshot / workspace / SSE
- **MAC Protocol**：`packages/mac-protocol` + 各工程根目录 `mac.yaml`
- **首个适配**：[`../research-agent`](../research-agent)（`uv run research-agent mac …`）

## 快速启动

```bash
cd apps/laboratory/macc
./service.sh start    # API :8010 + Web :12005
./service.sh status
./service.sh stop
```

或分别启动：

```bash
# API
cd apps/api
python3 -m venv .venv && .venv/bin/pip install -e ../../packages/mac-protocol -e .
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8010

# Web
cd apps/web && npm install && npm run dev
```

Board 已注册端口 `12005`（`board/config.json` → `../apps/laboratory/macc`）。

## 使用流程

1. 打开 http://127.0.0.1:12005
2. **Add MAC** → 选择 `/path/to/research-agent`（需含 `mac.yaml`）→ Load
3. 展开 MAC，选择 session 查看 Overview / Agents / Workflow / Workspace / Events
4. 选中 MAC 后点 **New** 可发起新 research session（后台运行）

## MAC 标准接口

工程根目录 `mac.yaml` 示例见 `research-agent/mac.yaml`。适配器 CLI：

| 命令 | 说明 |
|------|------|
| `mac info` | 清单摘要 |
| `mac sessions` | 列会话 |
| `mac snapshot <session>` | ClusterSnapshot |
| `mac events <session>` | EventEnvelope[] |
| `mac workspace tree/file` | 文件树 / 预览 |
| `mac start --goal "…"` | 启动会话 |
| `mac resume <session>` | 恢复会话 |

## API 摘要

- `POST /api/v1/macs` `{ "path": "…" }`
- `GET /api/v1/macs/{id}/sessions`
- `GET /api/v1/macs/{id}/sessions/{sid}/snapshot`
- `GET /api/v1/macs/{id}/sessions/{sid}/events`
- `GET /api/v1/macs/{id}/sessions/{sid}/workspace/tree|file`
- `GET /api/v1/macs/{id}/sessions/{sid}/stream`（SSE）
- `POST /api/v1/browse` 目录浏览（选 MAC 用）

## 环境变量

见 [`.env.example`](.env.example)。默认 SQLite `./macc.db`。
