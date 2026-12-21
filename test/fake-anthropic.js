// A stand-in for the parts of Claude Managed Agents the chat uses. `script` plays the
// agent: an async function that receives the user's text and a set of actions.
import http from 'node:http';

export async function startFakeAnthropic(script) {
  const agents = [];
  const environments = [];
  const sessions = new Map();
  const seen = { requests: [], agentVersions: 0 };
  let n = 0;
  const id = (prefix) => `${prefix}_${++n}`;
  const page = (data) => ({ data, next_page: null });

  function push(s, event) {
    const e = { id: id('evt'), processed_at: new Date().toISOString(), ...event };
    s.events.push(e);
    broadcast(s, e);
    return e;
  }
  function broadcast(s, e) {
    for (const res of s.streams) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  }

  async function play(s, text, context) {
    const idle = (stop_reason) => push(s, { type: 'session.status_idle', stop_reason, stop_details: null });
    const actions = {
      say: async (words, { stream = true } = {}) => {
        const mid = id('evt');
        if (stream) {
          broadcast(s, { type: 'event_start', event: { id: mid, type: 'agent.message' } });
          for (const w of words.split(/(?<= )/)) broadcast(s, { type: 'event_delta', event_id: mid, delta: { type: 'content_delta', index: 0, content: { type: 'text', text: w } } });
        }
        push(s, { id: mid, type: 'agent.message', content: [{ type: 'text', text: words }] });
      },
      /** Calls one of the site's tools and waits for its answer. */
      tool: async (name, input, { permission = 'allow' } = {}) => {
        const call = push(s, { type: 'agent.custom_tool_use', name, input, ...(permission ? { evaluated_permission: permission } : {}) });
        const answer = new Promise((r) => s.waiting.set(call.id, r));
        if (!permission) idle({ type: 'requires_action', event_ids: [call.id] });
        const e = await answer;
        return { text: e.content[0].text, is_error: e.is_error };
      },
      webSearch: (query) => push(s, { type: 'agent.tool_use', name: 'web_search', input: { query }, evaluated_permission: 'allow' }),
      drop: () => { for (const res of s.streams) res.destroy(); s.streams.clear(); },
      error: (message) => push(s, { type: 'session.error', error: { type: 'model_overloaded_error', message, retry_status: { type: 'retrying' } } }),
      idle,
      interrupted: () => new Promise((r) => { s.onInterrupt = r; }),
      context,
      history: s.events,
    };
    const ended = await script(text, actions);
    if (ended !== 'silent') idle(ended ?? { type: 'end_turn' });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    let raw = '';
    for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : null;
    seen.requests.push({ method: req.method, path: url.pathname, query: url.search, body, beta: req.headers['anthropic-beta'], key: req.headers.authorization });
    const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };
    const fail = (status, type, message) => send(status, { type: 'error', error: { type, message } });
    if (req.headers.authorization !== 'Bearer test-anthropic-key') return fail(401, 'authentication_error', 'invalid api key');

    if (url.pathname === '/v1/messages') {
      const text = JSON.stringify(server.onMessages(body));
      return send(200, { id: id('msg'), type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
    }
    const [, , kind, one, sub, last] = url.pathname.split('/');
    if (kind === 'environments' || kind === 'agents') {
      const list = kind === 'agents' ? agents : environments;
      if (req.method === 'GET') return send(200, page(list));
      if (one) {
        const found = list.find((x) => x.id === one);
        if (!found) return fail(404, 'not_found_error', 'not found');
        seen.agentVersions++;
        return send(200, Object.assign(found, body));
      }
      const made = { id: id(kind === 'agents' ? 'agent' : 'env'), type: kind.slice(0, -1), version: 1, ...body };
      list.push(made);
      return send(200, made);
    }
    if (kind === 'sessions' && !one) {
      const s = { id: id('sesn'), events: [], streams: new Set(), waiting: new Map(), ...body };
      sessions.set(s.id, s);
      return send(200, { id: s.id, type: 'session', status: 'idle' });
    }
    const s = sessions.get(one);
    if (kind !== 'sessions' || !s) return fail(404, 'not_found_error', 'session not found');
    if (sub === 'events' && last === 'stream') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('event: ping\ndata: {}\n\n');
      s.streams.add(res);
      res.on('close', () => s.streams.delete(res));
      return undefined;
    }
    if (sub === 'events' && req.method === 'GET') return send(200, page(s.events));
    if (sub === 'events') {
      const stored = body.events.map((e) => push(s, e));
      send(200, { data: stored });
      const context = body.events.find((e) => e.type === 'system.message')?.content[0].text;
      for (const e of stored) {
        if (e.type === 'user.message') play(s, e.content[0].text, context);
        if (e.type === 'user.custom_tool_result') s.waiting.get(e.custom_tool_use_id)?.(e);
        if (e.type === 'user.interrupt') s.onInterrupt?.();
      }
      return undefined;
    }
    return fail(404, 'not_found_error', 'not found');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server.onMessages = () => ({});
  return { server, url: `http://127.0.0.1:${server.address().port}`, seen, sessions, agents, environments, close: () => { server.closeAllConnections(); server.close(); } };
}
