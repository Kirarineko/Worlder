import { describe, expect, it } from 'vitest';
import { isDangerousShellCommand } from '../src/main/assistant/shell-guard';

describe('dangerous shell command guard', () => {
  it.each([
    'rm -rf build',
    'sudo rm -rf /',
    '{ rm -rf build }',
    'cmd /c del notes.txt',
    'cmd /c rd /s /q build',
    'powershell -Command "Remove-Item -Recurse ."',
    'powershell -Command "& { Remove-Item -Recurse . }"',
    'bash -c "rm -rf /"',
    'find . -delete',
    'C:\\Windows\\System32\\rmdir.exe /s /q build',
    'mkfs.ext4 /dev/sda',
    'dd if=/dev/zero of=/dev/sda',
    'npx rimraf dist',
    'shutdown /s'
  ])('blocks %s', (command) => {
    expect(isDangerousShellCommand(command)).toBe(true);
  });

  it.each([
    'npm test',
    'npm run format',
    'git status',
    'git commit -m "rm old logic"',
    'cat notes.md',
    'node script.js',
    'echo rm',
    'rg -n "rm" src',
    'powershell -Command "Get-Content notes.md"',
    'cmd /c dir'
  ])('allows %s', (command) => {
    expect(isDangerousShellCommand(command)).toBe(false);
  });
});