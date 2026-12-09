import { writeFileSync } from 'node:fs';

const [, , outputPath] = process.argv;

if (!outputPath) {
  console.error('usage: node scripts/aws/render-oblique-web-config.mjs <output-path>');
  process.exit(1);
}

const apiBase = process.env.API_BASE;
const appBaseUrl = process.env.APP_BASE_URL;
const cognitoDomain = process.env.COGNITO_DOMAIN ?? '';
const cognitoClientId = process.env.COGNITO_CLIENT_ID ?? '';
const cognitoRedirectUri = process.env.COGNITO_REDIRECT_URI ?? appBaseUrl;
const previewFallbackEnabled = process.env.PREVIEW_FALLBACK_ENABLED !== 'false';

if (!apiBase || !appBaseUrl) {
  console.error('missing required environment variable: API_BASE or APP_BASE_URL');
  process.exit(1);
}

const body =
  `window.__OBLIQ_CONFIG__ = window.__OBLIQ_CONFIG__ ?? {\n` +
  `  apiBase: ${JSON.stringify(apiBase)},\n` +
  `  appBaseUrl: ${JSON.stringify(appBaseUrl)},\n` +
  `  auth: {\n` +
  `    cognitoDomain: ${JSON.stringify(cognitoDomain)},\n` +
  `    clientId: ${JSON.stringify(cognitoClientId)},\n` +
  `    redirectUri: ${JSON.stringify(cognitoRedirectUri)},\n` +
  `    scopes: ["openid", "email", "profile"],\n` +
  `    previewFallbackEnabled: ${JSON.stringify(previewFallbackEnabled)},\n` +
  `  },\n` +
  `};\n`;

writeFileSync(outputPath, body);
