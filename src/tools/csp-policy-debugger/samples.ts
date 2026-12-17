import type { CspTestKind } from './csp-engine';

export interface CspPresetSample {
  id: string;
  label: string;
  description: string;
  documentOrigin: string;
  policyInput: string;
  suggestedTest: {
    kind: CspTestKind;
    targetUrl: string;
    inlineNonce?: string;
  };
}

export const DEFAULT_POLICY_INPUT =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'";

export const PRESET_SAMPLES: CspPresetSample[] = [
  {
    id: 'nonce-unsafe-inline-trap',
    label: "Nonce + 'unsafe-inline' trap",
    description:
      "Demonstrates CSP2/3 silently disabling 'unsafe-inline' when a nonce is added, plus script-src-elem shadowing script-src.",
    documentOrigin: 'https://app.example.com',
    policyInput:
      "Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'nonce-rAnd0mN0nce99' https://cdn.example.net; script-src-elem 'self' 'unsafe-inline' 'nonce-rAnd0mN0nce99'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;",
    suggestedTest: {
      kind: 'script-elem-inline',
      targetUrl: 'https://app.example.com/app.js',
      inlineNonce: '',
    },
  },
  {
    id: 'unquoted-and-missing-semicolon',
    label: 'Unquoted self & missing semicolon',
    description:
      'Common config mistake: forgetting single quotes around self/none and omitting a semicolon before img-src.',
    documentOrigin: 'https://shop.example.org',
    policyInput:
      "default-src self; script-src 'self' img-src 'self' data:; style-src 'self'; frame-ancestors none",
    suggestedTest: {
      kind: 'img',
      targetUrl: 'data:image/png;base64,iVBORw0KGgo=',
    },
  },
  {
    id: 'cloudflare-headers-strict',
    label: 'Cloudflare _headers strict static',
    description:
      'Strict static site _headers configuration with frame-ancestors, base-uri, form-action, and object-src locked down.',
    documentOrigin: 'https://trend-tool-factory.pages.dev',
    policyInput: `/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`,
    suggestedTest: {
      kind: 'frame-ancestors',
      targetUrl: 'https://evil.example.org/',
    },
  },
  {
    id: 'nginx-data-xss-risk',
    label: 'Nginx data: script & wildcard',
    description:
      'Nginx add_header snippet exposing data: and unsafe-eval in script-src while missing base-uri and frame-ancestors.',
    documentOrigin: 'https://portal.example.com',
    policyInput: `add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-eval' data: https://*.cdn.example.net; connect-src 'self' wss://api.example.com" always;`,
    suggestedTest: {
      kind: 'script-elem-external',
      targetUrl: 'https://cdn.example.net/bundle.js',
    },
  },
  {
    id: 'meta-ignored-and-duplicate',
    label: '<meta> ignores frame-ancestors + dupes',
    description:
      'HTML <meta> CSP delivery where frame-ancestors is ignored by browsers and a duplicate script-src directive is dropped.',
    documentOrigin: 'https://docs.example.io',
    policyInput:
      '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; frame-ancestors \'none\'; script-src *; object-src \'none\'; base-uri \'self\'" />',
    suggestedTest: {
      kind: 'frame-ancestors',
      targetUrl: 'https://attacker.example.net/',
    },
  },
];
