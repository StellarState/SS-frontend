const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const componentsDir = path.join(root, "components");
const appDir = path.join(root, "app");
const srcDir = path.join(root, "src");

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

const componentFiles = walk(componentsDir, [".tsx", ".ts"]).filter((f) => !f.includes("__tests__"));
const allSource = [...walk(appDir, [".ts", ".tsx"]), ...walk(srcDir, [".ts", ".tsx"]), ...walk(componentsDir, [".ts", ".tsx"])]
  .map((f) => fs.readFileSync(f, "utf8"))
  .join("\n");

const unused = [];
for (const file of componentFiles) {
  const base = path.basename(file).replace(/\.(tsx|ts)$/, "");
  // A component is considered used if its file name appears in an import path.
  const rel = path.relative(root, file).replace(/\\/g, "/");
  if (!allSource.includes(base)) unused.push(rel);
}

console.log(`Checked ${componentFiles.length} components.`);
if (unused.length) {
  console.log("Potentially unused components:");
  unused.forEach((f) => console.log(" - " + f));
  process.exit(1);
} else {
  console.log("No unused components detected.");
}
