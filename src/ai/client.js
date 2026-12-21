import Anthropic from '@anthropic-ai/sdk';
import { config, hasAi } from '../config.js';

let client;
export function anthropic() {
  if (!hasAi()) throw new Error('No ANTHROPIC_API_KEY set');
  return (client ??= new Anthropic({ apiKey: config.ai.key }));
}

/** Turn an API failure into something the person at the keyboard can act on. */
export function explain(err) {
  if (err instanceof Anthropic.AuthenticationError) return 'Anthropic rejected the API key. Check ANTHROPIC_API_KEY in your .env file.';
  if (err instanceof Anthropic.PermissionDeniedError) return `Your Anthropic account is not allowed to do this: ${err.message}`;
  if (err instanceof Anthropic.RateLimitError) return 'Anthropic is rate-limiting this key. Wait a minute and ask again.';
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach Anthropic. Check the internet connection and ask again.';
  if (err instanceof Anthropic.APIError) return /credit|billing/i.test(err.message) ? 'The Anthropic account is out of credit. Add some at platform.claude.com.' : `Anthropic returned an error: ${err.message}`;
  return `Something went wrong: ${err.message}`;
}
