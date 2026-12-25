const fs = require("node:fs");
const path = require("node:path");

const templatePath = path.join(
  __dirname,
  "..",
  "node_modules",
  "app-builder-lib",
  "templates",
  "nsis",
  "include",
  "allowOnlyOneInstallerInstance.nsh",
);

if (!fs.existsSync(templatePath)) {
  throw new Error(`electron-builder NSIS template not found: ${templatePath}`);
}

const source = fs.readFileSync(templatePath, "utf8");
const buggy = "if ((Get-CimInstance -ClassName Win32_Process | ? {$$_.Path -and $$_.Path.StartsWith('$INSTDIR', 'CurrentCultureIgnoreCase')}).Count -gt 0)";
const previousFixes = [
  "if (@(Get-CimInstance -ClassName Win32_Process | ? {$$_.Path -and $$_.Path.StartsWith('$INSTDIR', 'CurrentCultureIgnoreCase')}).Count -gt 0)",
  "if (@(Get-CimInstance -ClassName Win32_Process | ? {$_.Path -and $_.Path.StartsWith('$INSTDIR', 'CurrentCultureIgnoreCase')}).Count -gt 0)",
];
const fixed = "if (@(Get-CimInstance -ClassName Win32_Process | ? Path -like '$INSTDIR*').Count -gt 0)";
const powershellSelector = "StrCpy $IsPowerShellAvailable $0";
const tasklistSelector = "StrCpy $IsPowerShellAvailable 1";
const weakTaskkill = 'nsExec::Exec `taskkill /IM "${_FILE}" /FI "PID ne $pid"`';
const forcedTaskkill = 'nsExec::Exec `"$SYSDIR\\taskkill.exe" $0 /T /IM "${_FILE}" /FI "PID ne $pid"`';
const weakPerUserTaskkill = 'nsExec::Exec `"$CmdPath" /C taskkill $0 /IM "${_FILE}" /FI "PID ne $pid" /FI "USERNAME eq %USERNAME%"`';
const forcedPerUserTaskkill = 'nsExec::Exec `"$SYSDIR\\taskkill.exe" $0 /T /IM "${_FILE}" /FI "PID ne $pid"`';

let patched = source;
if (!patched.includes(fixed)) {
  const previous = [buggy, ...previousFixes].find((candidate) => patched.includes(candidate));
  if (!previous) throw new Error("The electron-builder NSIS process check changed; refusing to patch an unknown template.");
  patched = patched.replace(previous, fixed);
}
if (patched.includes(powershellSelector)) patched = patched.replace(powershellSelector, tasklistSelector);
if (patched.includes(weakTaskkill)) patched = patched.replace(weakTaskkill, forcedTaskkill);
if (patched.includes(weakPerUserTaskkill)) patched = patched.replace(weakPerUserTaskkill, forcedPerUserTaskkill);
if (!patched.includes(fixed) || !patched.includes(tasklistSelector) || !patched.includes(forcedTaskkill) || !patched.includes(forcedPerUserTaskkill)) {
  throw new Error("The NSIS fallback patch did not apply completely.");
}
if (patched !== source) {
  fs.writeFileSync(templatePath, patched);
  process.stdout.write("Enabled NSIS tasklist detection and termination for Windows app updates.\n");
} else {
  process.stdout.write("NSIS tasklist detection and termination fallback is already enabled.\n");
}
