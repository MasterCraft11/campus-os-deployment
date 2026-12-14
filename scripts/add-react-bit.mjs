import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

const LOCAL_REGISTRY_PATH = "C:\\Users\\M R Dheemanth\\.gemini\\antigravity\\scratch\\react-bits\\public\\r";

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  console.log(`
Usage: node scripts/add-react-bit.mjs <ComponentName> [Flavor]

Flavors (default: JS-TW):
  JS-TW  - JavaScript + Tailwind CSS
  TS-TW  - TypeScript + Tailwind CSS
  JS-CSS - JavaScript + Vanilla CSS
  TS-CSS - TypeScript + Vanilla CSS

Examples:
  node scripts/add-react-bit.mjs SplitText
  node scripts/add-react-bit.mjs SpotlightCard JS-TW
  node scripts/add-react-bit.mjs DecryptedText TS-TW
  node scripts/add-react-bit.mjs TrueFocus
`);
  process.exit(0);
}

let [rawName, flavor] = args;
flavor = flavor || 'JS-TW';

// If user typed SplitText-JS-TW directly as the component name:
const flavorMatch = rawName.match(/-(JS|TS)-(TW|CSS)$/i);
let componentName = rawName;
if (flavorMatch) {
  flavor = flavorMatch[0].slice(1).toUpperCase();
  componentName = rawName.slice(0, flavorMatch.index);
}

const registryKey = `${componentName}-${flavor}`;
const localFile = path.join(LOCAL_REGISTRY_PATH, `${registryKey}.json`);

let registryData = null;

if (fs.existsSync(localFile)) {
  registryData = JSON.parse(fs.readFileSync(localFile, 'utf8'));
} else {
  console.log(`Local registry file not found, fetching from https://reactbits.dev/r/${registryKey}.json ...`);
  try {
    const res = await fetch(`https://reactbits.dev/r/${registryKey}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    registryData = await res.json();
  } catch (err) {
    console.error(`Error: Could not find component "${registryKey}":`, err.message);
    process.exit(1);
  }
}

if (!registryData || !registryData.files) {
  console.error(`Invalid component registry data for "${registryKey}".`);
  process.exit(1);
}

const targetBaseDir = path.join(projectRoot, 'src', 'components', 'react-bits');

for (const file of registryData.files) {
  const filePath = file.path || `${componentName}.${flavor.startsWith('TS') ? 'tsx' : 'jsx'}`;
  const destPath = path.join(targetBaseDir, filePath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, file.content, 'utf8');
  console.log(`Created: ${path.relative(projectRoot, destPath)}`);
}

if (registryData.dependencies && registryData.dependencies.length > 0) {
  console.log('\nComponent dependencies:');
  for (const dep of registryData.dependencies) {
    console.log(`  - ${dep}`);
  }
  console.log('To install missing dependencies:');
  console.log(`  npm install ${registryData.dependencies.join(' ')}`);
}

console.log(`\nSuccessfully added ${componentName} (${flavor})!`);
