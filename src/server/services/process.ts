import { spawn } from 'node:child_process';

export interface CommandResult {
  exitCode: number | null;
  output: string;
  durationMs: number;
  timedOut: boolean;
}

const MAX_OUTPUT = 220_000;

export async function runCommand(
  command: string,
  cwd: string,
  timeoutMs = 180_000,
  extraEnv: Record<string, string> = {},
): Promise<CommandResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    let output = '';
    let settled = false;
    let timedOut = false;
    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      env: { ...process.env, ...extraEnv, CI: '1', FORCE_COLOR: '0' },
    });
    const append = (chunk: Buffer) => {
      if (output.length >= MAX_OUTPUT) return;
      output += chunk.toString('utf8');
      if (output.length > MAX_OUTPUT) output = output.slice(0, MAX_OUTPUT) + '\n...[输出已截断]';
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000);
    }, timeoutMs);
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: null,
        output: output + `\n[无法启动命令] ${error.message}`,
        durationMs: Date.now() - started,
        timedOut,
      });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: code,
        output,
        durationMs: Date.now() - started,
        timedOut,
      });
    });
  });
}
