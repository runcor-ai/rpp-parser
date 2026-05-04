// End-to-end test: the URL-shortener R++ that the writing skill produced.
// Verifies the parser catches the 3 undefined-component errors that the
// writing skill's Step 9 manual review missed.

import { describe, it, expect } from 'vitest';
import { parse, validate } from '../../src/index.js';

const URL_SHORTENER_RPP = `
TARGET {
  output: "REST API for URL shortening with click tracking and per-user rate limit"
  lang: Python + FastAPI
  profile: api
}

TOKENS {
  shortCodeLen:6 | shortCodeAlphabet:"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  maxUrlBytes:2048 | redirectStatus:302
  dailyUrlCap:100 | rateWindowHours:24
  apiBase:"/api/v1"
  dbTableUrls:"urls" | dbTableClicks:"clicks"
  errCodeRateLimit:"RATE_LIMIT_EXCEEDED" | errCodeNotFound:"SHORT_CODE_NOT_FOUND" | errCodeInvalidUrl:"INVALID_URL"
}

STRUCTURE {
  API: sequence
    AuthMiddleware
    RateLimiter: optional
    Routes: sequence
      [ShortenUrlRoute] [GetStatsRoute] [RedirectRoute]
    ErrorHandler
}

COMPONENT ShortenUrlRoute {
  method: POST
  path: TOKENS.apiBase + "/shorten"
}

COMPONENT GetStatsRoute {
  method: GET
  path: TOKENS.apiBase + "/stats/:code"
}

COMPONENT RedirectRoute {
  method: GET
  path: "/:code"
}

CHECKLIST {
  [ ] every endpoint returns appropriate status codes
  [ ] auth middleware applied to /api/v1/shorten and /api/v1/stats/:code
  [ ] short_code generation uses secrets.choice (cryptographically secure, not random.choice)
}
`;

describe('URL-shortener regression — end-to-end writing-skill validation loop', () => {
  it('parses cleanly at the syntactic level', () => {
    const { ast, diagnostics } = parse(URL_SHORTENER_RPP);
    const errors = diagnostics.filter(d => d.severity === 'error');
    expect(errors).toEqual([]);
    expect(ast.blocks.length).toBe(7); // TARGET + TOKENS + STRUCTURE + 3 COMPONENT + CHECKLIST
  });

  it('catches the 3 undefined-component errors that manual self-review missed', () => {
    const { ast } = parse(URL_SHORTENER_RPP);
    const semanticErrors = validate(ast);
    const undefinedComponentErrors = semanticErrors.filter(d => d.code === 'undefined-component');

    // Step 9 (manual review) missed: AuthMiddleware, RateLimiter, ErrorHandler in STRUCTURE
    // Routes is also referenced in STRUCTURE but it has no COMPONENT def either
    const missingNames = undefinedComponentErrors.map(d => d.data?.['name']).sort();
    expect(missingNames).toContain('AuthMiddleware');
    expect(missingNames).toContain('RateLimiter');
    expect(missingNames).toContain('ErrorHandler');
  });

  it('Step 10 loop demonstration — adding the missing components clears the errors', () => {
    const FIXED = URL_SHORTENER_RPP +
      `

COMPONENT AuthMiddleware {
  body: validate Authorization header
}

COMPONENT RateLimiter {
  body: enforce TOKENS.dailyUrlCap
}

COMPONENT ErrorHandler {
  body: format errors
}

COMPONENT Routes {
  body: route group
}

COMPONENT API {
  body: top-level
}
`;
    const { ast, diagnostics } = parse(FIXED);
    const errors = diagnostics.filter(d => d.severity === 'error');
    expect(errors).toEqual([]);
    const semanticErrors = validate(ast).filter(d => d.severity === 'error');
    expect(semanticErrors).toEqual([]);
  });
});
