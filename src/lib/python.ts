import { execFile } from 'node:child_process';
import { resolve } from 'node:path';

const SERVICE_DIR = resolve(process.cwd(), '../../service');

interface PythonResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export function runPython(
  script: string,
  args: string[],
  env?: Record<string, string>
): Promise<PythonResult> {
  const scriptPath = resolve(SERVICE_DIR, script);

  return new Promise((resolve, reject) => {
    const proc = execFile(
      'python3',
      [scriptPath, ...args],
      {
        env: { ...process.env, ...env },
        maxBuffer: 50 * 1024 * 1024,
        timeout: 300_000,
      },
      (error, stdout, stderr) => {
        resolve({
          stdout: stdout.toString(),
          stderr: stderr.toString(),
          exitCode: error?.code ? Number(error.code) : 0,
        });
      }
    );
  });
}
