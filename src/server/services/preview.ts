import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import type { PreviewState, PreviewStatus } from '../../shared/types';
import { findProject } from '../db/repositories/projects';
import { badRequest, notFound } from '../http/errors';
import { publish } from './events';

interface Session {
  child: ChildProcess;
  command: string;
  port: number;
  state: PreviewState;
  startedAt: string;
  logs: string[];
  error: string | null;
}

const sessions = new Map<string, Session>();
const MAX_LOG_LINES = 240;
const READY_TIMEOUT_MS = 60_000;

function appendLog(session: Session, chunk: Buffer | string) {
  const text = chunk.toString();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    session.logs.push(line.slice(0, 500));
  }
  if (session.logs.length > MAX_LOG_LINES) {
    session.logs.splice(0, session.logs.length - MAX_LOG_LINES);
  }
}

function canConnect(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const finish = (value: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(1200);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function waitForReady(session: Session, projectId: string) {
  const started = Date.now();
  while (Date.now() - started < READY_TIMEOUT_MS) {
    if (session.state !== 'starting') return;
    if (await canConnect(session.port)) {
      session.state = 'running';
      publish('preview.running', { projectId, port: session.port }, projectId);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
  if (session.state !== 'starting') return;
  session.state = 'failed';
  session.error = `端口 ${session.port} 在 ${READY_TIMEOUT_MS / 1000} 秒内没有就绪。确认预览命令真的监听这个端口，或改「项目设置」里的预览端口。`;
  appendLog(session, session.error);
  publish('preview.failed', { projectId, error: session.error }, projectId);
}

function killTree(child: ChildProcess) {
  if (!child.pid || child.killed) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

export function previewStatus(projectId: string): PreviewStatus {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  const session = sessions.get(projectId);
  const port = project.previewPort ?? null;
  return {
    projectId,
    configured: Boolean(project.previewCommand.trim()) && Boolean(port),
    command: project.previewCommand,
    port,
    state: session?.state ?? 'idle',
    url: port ? `http://127.0.0.1:${port}` : null,
    startedAt: session?.startedAt ?? null,
    error: session?.error ?? null,
    logs: session?.logs.slice(-120) ?? [],
  };
}

export function startPreview(projectId: string): PreviewStatus {
  const project = findProject(projectId);
  if (!project) notFound('项目不存在');
  const command = project.previewCommand.trim();
  if (!command) {
    badRequest(
      '还没有配置预览命令。在「项目设置 → 预览命令」里填启动命令，例如 npm run dev，并填写它监听的端口。',
    );
  }
  if (!project.previewPort) {
    badRequest('还没有配置预览端口。在「项目设置 → 预览端口」里填命令实际监听的端口，例如 5173。');
  }

  stopPreview(projectId, true);

  const child = spawn(command, {
    cwd: project.workspacePath,
    shell: true,
    windowsHide: true,
    env: {
      ...process.env,
      PORT: String(project.previewPort),
      HOST: '127.0.0.1',
      BROWSER: 'none',
      FORCE_COLOR: '0',
    },
  });

  const session: Session = {
    child,
    command,
    port: project.previewPort,
    state: 'starting',
    startedAt: new Date().toISOString(),
    logs: [],
    error: null,
  };
  sessions.set(projectId, session);
  child.stdout?.on('data', (chunk) => appendLog(session, chunk));
  child.stderr?.on('data', (chunk) => appendLog(session, chunk));
  child.on('error', (error) => {
    session.state = 'failed';
    session.error = error.message;
    appendLog(session, '[启动失败] ' + error.message);
  });
  child.on('exit', (code) => {
    if (session.state === 'starting' || session.state === 'running') {
      session.state = 'failed';
      session.error = session.error ?? `预览进程已退出（退出码 ${code ?? 'unknown'}）。`;
      appendLog(session, session.error);
    }
    if (session.state !== 'stopped') {
      publish('preview.exited', { projectId, code }, projectId);
    }
  });

  publish('preview.starting', { projectId, port: session.port }, projectId);
  void waitForReady(session, projectId);
  return previewStatus(projectId);
}

export function stopPreview(projectId: string, silent = false): PreviewStatus {
  const session = sessions.get(projectId);
  if (session) {
    session.state = 'stopped';
    killTree(session.child);
    if (!silent) publish('preview.stopped', { projectId }, projectId);
  }
  return previewStatus(projectId);
}

export function stopAllPreviews() {
  for (const [projectId, session] of sessions) {
    session.state = 'stopped';
    killTree(session.child);
    sessions.delete(projectId);
  }
}

process.once('exit', stopAllPreviews);
