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

if (source.includes(fixed)) {
  process.stdout.write("NSIS single-process detection is already fixed.\n");
} else {
  const previous = [buggy, ...previousFixes].find((candidate) => source.includes(candidate));
  if (!previous) throw new Error("The electron-builder NSIS process check changed; refusing to patch an unknown template.");
  fs.writeFileSync(templatePath, source.replace(previous, fixed));
  process.stdout.write("Patched NSIS single-process detection for Windows PowerShell 5.1.\n");
}
