export const RELEASE = [
  'git push', 'gh pr merge', 'gh release create',
  'npm publish', 'pnpm publish', 'yarn publish', 'yarn npm publish',
  'npx wrangler deploy', 'npx wrangler publish', 'wrangler deploy', 'wrangler publish',
  'vercel deploy', 'vercel --prod',
];

export const RELEASE_PROMPT = ['gh pr create', 'gh pr comment'];

export const NETWORK = [
  'curl', 'wget', 'git clone', 'npm install', 'npm i', 'npm add',
  'pnpm add', 'pnpm install', 'pnpm i', 'yarn add', 'yarn install', 'yarn i',
  'bun add', 'bun install', 'bun i', 'pip install', 'pip3 install', 'pip add', 'pip3 add',
  'uv add', 'uv install', 'uv pip install', 'brew install', 'cargo install', 'go install', 'npx',
];
