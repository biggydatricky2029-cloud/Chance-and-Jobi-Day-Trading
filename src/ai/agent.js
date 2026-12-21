// The AI coach. It runs as a Claude Managed Agent: Anthropic hosts the conversation
// and the web search; our server answers the agent's questions about live data.
import crypto from 'node:crypto';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { readJson, writeJson } from '../store.js';
import { singleFlight, sleep } from '../util.js';
import { anthropic, explain } from './client.js';
import { SYSTEM } from './prompt.js';
import { tools, runTool, label } from './tools.js';

const TAG = { app: 'day-trading-desk' };

const definition = () => ({
  name: 'Day-trading coach',
  model: { id: config.ai.model, effort: 'medium' },
  system: SYSTEM,
  metadata: TAG,
  tools: [
    {
      type: 'agent_toolset_20260401',
      // Web search and reading only. No shell or files: this agent has no use for them.
      default_config: { enabled: false },
      configs: [
        { type: 'web_search', name: 'web_search', enabled: true, permission_policy: { type: 'always_allow' } },
        { type: 'web_fetch', name: 'web_fetch', enabled: true, permission_policy: { type: 'always_allow' }, max_content_tokens: 20_000 },
      ],
    },
    ...tools.map((t) => {
      const { $schema, ...schema } = z.toJSONSchema(t.schema);
      return { type: 'custom', name: t.name, description: t.description, input_schema: schema, permission_policy: { type: 'always_allow' } };
    }),
  ],
});

const tagged = async (list) => {
  for await (const x of list) if (x.metadata?.app === TAG.app) return x;
  return null;
};

/**
 * Creates the agent once and reuses it. When the prompt or tools change it is
 * updated in place. If ./data was wiped, the existing agent is found by its tag.
 */
export const ensureAgent = singleFlight(async () => {
  const def = definition();
  const hash = crypto.createHash('sha256').update(JSON.stringify(def)).digest('hex');
  const saved = readJson('agent.json', {});
  if (saved.hash === hash) return saved;

  const beta = anthropic().beta;
  let environmentId = saved.environmentId ?? (await tagged(beta.environments.list()))?.id;
  if (!environmentId) {
    const env = await beta.environments.create({
      name: 'day-trading-desk',
      metadata: TAG,
      // Web search only reaches the open web with unrestricted networking. That is
      // safe here because every tool that could run code is switched off above.
      config: { type: 'cloud', networking: { type: 'unrestricted' } },
    });
    environmentId = env.id;
  }
  const existing = saved.agentId ?? (await tagged(beta.agents.list()))?.id;
  const agent = existing ? await beta.agents.update(existing, def) : await beta.agents.create(def);
  const next = { hash, agentId: agent.id, environmentId };
  writeJson('agent.json', next);
  return next;
});

const conversations = new Map(Object.entries(readJson('conversations.json', {}))); // browser id -> session id
const busy = new Map(); // browser id -> session id while a reply is being written

function remember(id, sessionId) {
  conversations.delete(id);
  if (sessionId) conversations.set(id, sessionId);
  while (conversations.size > 500) conversations.delete(conversations.keys().next().value);
  writeJson('conversations.json', Object.fromEntries(conversations));
}

async function openSession(id) {
  const known = conversations.get(id);
  if (known) return known;
  const { agentId, environmentId } = await ensureAgent();
  const session = await anthropic().beta.sessions.create({
    agent: agentId,
    environment_id: environmentId,
    async_tools: { type: 'enabled' },
    budget: { type: 'limit', max_list_cost: { amount: String(Math.max(1, Math.round(config.ai.chatBudgetUsd * 100))), currency: 'USD' } },
    metadata: TAG,
  });
  remember(id, session.id);
  return session.id;
}

export const isBusy = (id) => busy.has(id);

export async function stop(id) {
  const sessionId = busy.get(id);
  if (sessionId) await anthropic().beta.sessions.events.send(sessionId, { events: [{ type: 'user.interrupt' }] });
}

/**
 * One question and its answer. `emit` receives start / delta / message / tool / error.
 * The reply is finished even if the browser goes away, so the session is never
 * left waiting on a tool result.
 */
export async function ask(id, text, context, emit) {
  if (busy.has(id)) throw new Error('Still answering the last question');
  busy.set(id, null);
  try {
    let sessionId = await openSession(id);
    busy.set(id, sessionId);
    try {
      await turn(sessionId, text, context, emit);
    } catch (err) {
      // The saved session can be gone or unusable (deleted, ended). Start a new one, once.
      const gone = err instanceof Anthropic.NotFoundError || err instanceof Anthropic.BadRequestError;
      if (!gone || err.started) throw err;
      remember(id, null);
      sessionId = await openSession(id);
      busy.set(id, sessionId);
      await turn(sessionId, text, context, emit);
    }
  } catch (err) {
    console.error('[chat]', err);
    emit({ type: 'error', text: explain(err) });
  } finally {
    busy.delete(id);
  }
}

const isRetryable = (err) => !(err instanceof Anthropic.APIError) || err instanceof Anthropic.APIConnectionError || err.status >= 500 || [408, 409, 429].includes(err.status);

async function turn(sessionId, text, context, emit) {
  const { events } = anthropic().beta.sessions;
  const seen = new Set();
  const calls = new Map(); // tool calls we have seen, by event id
  const answered = new Set();
  let messageId = null;
  let failure = null;
  let failures = 0;

  const answer = (call) => {
    if (answered.has(call.id)) return;
    answered.add(call.id);
    emit({ type: 'tool', text: label(call.name, call.input) });
    respond(call).catch((err) => console.error('[chat] could not return a tool result', err));
  };
  const respond = async (call) => {
    let content;
    let is_error = false;
    try {
      content = await runTool(call.name, call.input);
    } catch (err) {
      content = `${call.name} failed: ${err.message}`;
      is_error = true;
    }
    await events.send(sessionId, { events: [{ type: 'user.custom_tool_result', custom_tool_use_id: call.id, content: [{ type: 'text', text: content }], is_error }] }, { maxRetries: 8 });
  };

  /** @returns {boolean} true when the turn is over */
  const handle = (e) => {
    if (e.type === 'event_start') {
      if (e.event.type === 'agent.message') emit({ type: 'start', id: e.event.id });
      return false;
    }
    if (e.type === 'event_delta') {
      if (e.delta.content?.type === 'text') emit({ type: 'delta', id: e.event_id, text: e.delta.content.text });
      return false;
    }
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    switch (e.type) {
      case 'user.custom_tool_result':
        answered.add(e.custom_tool_use_id);
        return false;
      case 'agent.message':
        // The full message always replaces the live preview, which can be cut short.
        emit({ type: 'message', id: e.id, text: e.content.filter((b) => b.type === 'text').map((b) => b.text).join('') });
        return false;
      case 'agent.tool_use':
        emit({ type: 'tool', text: label(e.name, e.input) });
        return false;
      case 'agent.custom_tool_use':
        // "allow" means run it now. With no decision shown, wait for the idle event below to ask for it.
        calls.set(e.id, e);
        if (e.evaluated_permission === 'allow') answer(e);
        return false;
      case 'session.error':
        failure = e.error.message;
        return false;
      case 'session.status_terminated':
        emit({ type: 'error', text: `The conversation ended unexpectedly${failure ? `: ${failure}` : ''}. Start a new chat.` });
        return true;
      case 'session.status_idle': {
        const why = e.stop_reason.type;
        if (why === 'requires_action') {
          for (const id of e.stop_reason.event_ids) if (calls.has(id)) answer(calls.get(id));
          return false;
        }
        if (why === 'budget_reached') emit({ type: 'error', text: `This chat reached its $${config.ai.chatBudgetUsd} spending limit. Start a new chat to keep going, or raise AI_CHAT_BUDGET_USD in .env.` });
        else if (why === 'refusal') emit({ type: 'error', text: "The AI declined to answer that. Try asking it another way." });
        else if (why !== 'end_turn') emit({ type: 'error', text: `The AI stopped early${failure ? `: ${failure}` : ''}. Ask again in a moment.` });
        return true;
      }
      default:
        return false;
    }
  };

  for (;;) {
    let stream;
    try {
      // Open the stream first: it only carries events from this moment on.
      stream = await events.stream(sessionId, { event_deltas: ['agent.message'] });
      if (!messageId) {
        const sent = await events.send(sessionId, {
          events: [
            { type: 'user.message', content: [{ type: 'text', text }] },
            { type: 'system.message', content: [{ type: 'text', text: context }] },
          ],
        });
        messageId = sent.data?.find((e) => e.type === 'user.message')?.id ?? 'sent';
      } else {
        // Reconnected: catch up on what happened since our question.
        const past = [];
        for await (const e of events.list(sessionId)) past.push(e);
        const from = past.findIndex((e) => e.id === messageId);
        const missed = past.slice(from + 1).filter((e) => e.processed_at);
        for (const e of missed) if (e.type === 'user.custom_tool_result') answered.add(e.custom_tool_use_id);
        if (missed.map(handle).some(Boolean)) return;
      }
      failures = 0;
      for await (const e of stream) if (handle(e)) return;
    } catch (err) {
      if (messageId) err.started = true;
      if (!isRetryable(err) || ++failures > 5) throw err;
      console.warn('[chat] stream dropped, reconnecting:', err.message);
    } finally {
      stream?.controller.abort();
    }
    await sleep(1000);
  }
}
