#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(__dirname, '..', 'data');

function readData(name) {
  return JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
}

const depositRules = readData('deposit-rules.json');
const repairRules = readData('repair-rules.json');
const collectionRules = readData('collection-rules.json');

const aliases = new Map();

function stateParts(item) {
  const s = item && item.state;
  if (typeof s === 'string') {
    const t = s.trim();
    if (/^[A-Za-z]{2}$/.test(t)) return { code: t.toUpperCase(), name: null };
    return { code: null, name: t };
  }
  if (s && typeof s === 'object') {
    return {
      code: s.code ? String(s.code).trim().toUpperCase() : null,
      name: s.name ? String(s.name).trim() : null
    };
  }
  return { code: null, name: null };
}

for (const dataset of [depositRules, repairRules, collectionRules]) {
  if (!Array.isArray(dataset)) continue;
  for (const item of dataset) {
    const st = stateParts(item);
    if (st.code) {
      aliases.set(st.code.toLowerCase(), st.code);
      if (st.name) aliases.set(st.name.toLowerCase(), st.code);
    } else if (st.name) {
      const key = st.name.toLowerCase();
      if (!aliases.has(key)) aliases.set(key, st.name);
    }
  }
}

function canonicalCode(item) {
  const st = stateParts(item);
  if (st.code) return st.code;
  if (st.name) {
    const mapped = aliases.get(st.name.toLowerCase());
    if (mapped && /^[A-Za-z]{2}$/.test(mapped)) return mapped.toUpperCase();
    const dep = depositRules.find((r) => {
      const rs = stateParts(r);
      return rs.name && rs.name.toLowerCase() === st.name.toLowerCase();
    });
    if (dep) {
      const code = stateParts(dep).code;
      if (code) return code;
    }
  }
  return null;
}

function resolveState(input) {
  if (typeof input !== 'string') return null;
  const q = input.trim().toLowerCase();
  if (!q) return null;
  const mapped = aliases.get(q);
  if (mapped) return /^[A-Za-z]{2}$/.test(mapped) ? mapped.toUpperCase() : null;
  if (/^[A-Za-z]{2}$/.test(q)) return q.toUpperCase();
  return null;
}

function findRule(dataset, stateInput) {
  if (!Array.isArray(dataset)) return null;
  const code = resolveState(stateInput);
  if (code) {
    const byCode = dataset.find((item) => canonicalCode(item) === code);
    if (byCode) return byCode;
  }
  if (typeof stateInput !== 'string') return null;
  const q = stateInput.trim().toLowerCase();
  return dataset.find((item) => {
    const st = stateParts(item);
    return (st.code && st.code.toLowerCase() === q) || (st.name && st.name.toLowerCase() === q);
  }) || null;
}

function stateDisplay(item) {
  const st = stateParts(item);
  return st.name || st.code || null;
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function parseISODate(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

function addCalendarDays(date, days) {
  return new Date(date.getTime() + days * 86400000);
}

function addBusinessDays(date, days) {
  let result = new Date(date.getTime());
  let remaining = days;
  while (remaining > 0) {
    result = new Date(result.getTime() + 86400000);
    const dow = result.getUTCDay();
    if (dow !== 0 && dow !== 6) remaining -= 1;
  }
  return result;
}

function addCalendarMonths(date, months) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const targetFirst = new Date(Date.UTC(year, month + months, 1));
  const targetYear = targetFirst.getUTCFullYear();
  const targetMonth = targetFirst.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)));
}

const DEADLINE_OVERRIDES = {
  AZ: { type: 'businessDays', days: 14, calculation: '14 business days after clockStartDate (Saturday/Sunday excluded; holidays ignored)', notes: ['Arizona uses business days. This calculation excludes Saturday and Sunday but ignores holidays.'] },
  LA: { type: 'calendarMonths', months: 1, calculation: 'One calendar month after clockStartDate', notes: [] },
  FL: { type: 'calendarDays', days: 30, calculation: '30 calendar days after clockStartDate', notes: [] },
  DC: { type: 'calendarDays', days: 75, calculation: '75 calendar days after clockStartDate', notes: [] },
  IL: { type: 'calendarDays', days: 45, calculation: '45 calendar days after clockStartDate', notes: [] },
  AK: { type: 'calendarDays', days: 30, calculation: '30 calendar days after clockStartDate', notes: [] },
  ME: { type: 'calendarDays', days: 30, calculation: '30 calendar days after clockStartDate', notes: [] },
  KY: { type: 'null', calculation: 'No deterministic deadline calculated', notes: ['Kentucky deadline is null in the dataset; see deadline.detail and official sources.'] },
  TN: { type: 'null', calculation: 'No deterministic deadline calculated', notes: ['Tennessee deadline is null in the dataset; see deadline.detail and official sources.'] }
};

function calculateDeadline(rule, startDate, inputState) {
  const stateCode = canonicalCode(rule) || resolveState(inputState) || 'UNKNOWN';
  const deadline = rule && rule.deadline ? rule.deadline : null;
  const notes = [];
  let dueDate = null;
  let calculation = 'No deadline calculated';
  let basis = { type: 'null' };
  const override = DEADLINE_OVERRIDES[stateCode];

  if (override) {
    if (override.type === 'businessDays') {
      dueDate = addBusinessDays(startDate, override.days);
      basis = { type: 'businessDays', days: override.days, holidaysIgnored: true };
    } else if (override.type === 'calendarMonths') {
      dueDate = addCalendarMonths(startDate, override.months);
      basis = { type: 'calendarMonths', months: override.months };
    } else if (override.type === 'calendarDays') {
      dueDate = addCalendarDays(startDate, override.days);
      basis = { type: 'calendarDays', days: override.days };
    } else if (override.type === 'null') {
      dueDate = null;
      basis = { type: 'null' };
    }
    calculation = override.calculation;
    if (Array.isArray(override.notes)) notes.push(...override.notes);
  } else {
    const rawDays = deadline ? deadline.days : null;
    const days = typeof rawDays === 'number' && Number.isFinite(rawDays) ? rawDays : null;
    if (days !== null) {
      dueDate = addCalendarDays(startDate, days);
      calculation = `${days} calendar days after clockStartDate`;
      basis = { type: 'calendarDays', days };
    } else {
      calculation = 'No numeric calendar-day deadline available';
      basis = { type: 'null', deadlineDays: rawDays ?? null };
      notes.push('deadline.days is null or not numeric in the dataset; see deadline.detail and official sources.');
    }
  }

  return {
    state: stateDisplay(rule) || stateCode,
    stateCode,
    clockStartDate: formatDate(startDate),
    dueDate: dueDate ? formatDate(dueDate) : null,
    calculation,
    basis,
    notes,
    deadline,
    citation: rule ? rule.citation ?? null : null,
    officialSourceUrl: rule ? rule.officialSourceUrl ?? null : null,
    verifiedDate: rule ? rule.verifiedDate ?? null : null,
    disclaimer: rule ? rule.disclaimer ?? null : null
  };
}

const TOOL_DEFS = [
  {
    name: 'get_security_deposit_rules',
    description: 'Get verified security deposit return rules for a US state or DC by two-letter code or full name. Includes citation, deadline, itemization, penalty, pre-suit notice, small-claims data, sources, and notVerified fields.',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', description: 'US state two-letter code or full name (DC included).' }
      },
      required: ['state'],
      additionalProperties: false
    }
  },
  {
    name: 'calculate_deposit_deadline',
    description: 'Calculate a security deposit return deadline from a clock start date. Handles state-specific rules; Arizona uses business days excluding weekends but ignoring holidays; Kentucky and Tennessee may return null with an explanation.',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', description: 'US state two-letter code or full name (DC included).' },
        clockStartDate: { type: 'string', description: 'Clock start date in YYYY-MM-DD format.' }
      },
      required: ['state', 'clockStartDate'],
      additionalProperties: false
    }
  },
  {
    name: 'get_tenant_repair_rules',
    description: 'Get verified repair-and-deduct, rent escrow, termination, retaliation, damages, and rent-current rules for a US state or DC.',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', description: 'US state two-letter code or full name (DC included).' }
      },
      required: ['state'],
      additionalProperties: false
    }
  },
  {
    name: 'get_judgment_collection_info',
    description: 'Get verified judgment-collection information for a US state or DC, including judgment life, interest, wage garnishment, primary paths, forms, and method guides.',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', description: 'US state two-letter code or full name (DC included).' }
      },
      required: ['state'],
      additionalProperties: false
    }
  }
];

function toolSuccess(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
    isError: false
  };
}

function toolError(message, details = {}) {
  const payload = { error: message, ...details };
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
    isError: true
  };
}

function getStateArg(args) {
  const state = args.state;
  if (typeof state !== 'string' || !state.trim()) {
    return { error: toolError('Missing required "state" argument (US state code or full name; DC included).') };
  }
  return { value: state.trim() };
}

function handleToolCall(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return toolError('Invalid tools/call params.');
  const name = params.name;
  const args = params.arguments ?? {};
  if (typeof name !== 'string' || !name) return toolError('Missing tool name.');
  if (!args || typeof args !== 'object' || Array.isArray(args)) return toolError('Tool arguments must be an object.');

  try {
    if (name === 'get_security_deposit_rules') {
      const state = getStateArg(args);
      if (state.error) return state.error;
      const rule = findRule(depositRules, state.value);
      if (!rule) return toolError(`No security deposit rules found for state "${state.value}".`);
      return toolSuccess(rule);
    }
    if (name === 'calculate_deposit_deadline') {
      const state = getStateArg(args);
      if (state.error) return state.error;
      const rawDate = args.clockStartDate;
      if (typeof rawDate !== 'string' || !rawDate.trim()) {
        return toolError('Missing required "clockStartDate" argument in YYYY-MM-DD format.');
      }
      const startDate = parseISODate(rawDate.trim());
      if (!startDate) return toolError('Invalid "clockStartDate"; expected a valid YYYY-MM-DD date.');
      const rule = findRule(depositRules, state.value);
      if (!rule) return toolError(`No security deposit rules found for state "${state.value}".`);
      return toolSuccess(calculateDeadline(rule, startDate, state.value));
    }
    if (name === 'get_tenant_repair_rules') {
      const state = getStateArg(args);
      if (state.error) return state.error;
      const rule = findRule(repairRules, state.value);
      if (!rule) return toolError(`No tenant repair rules found for state "${state.value}".`);
      return toolSuccess(rule);
    }
    if (name === 'get_judgment_collection_info') {
      const state = getStateArg(args);
      if (state.error) return state.error;
      const rule = findRule(collectionRules, state.value);
      if (!rule) return toolError(`No judgment collection information found for state "${state.value}".`);
      return toolSuccess(rule);
    }
    return toolError(`Unknown tool: ${name}`);
  } catch (error) {
    console.error('Tool call failed:', error);
    return toolError('Internal error while handling tool call.');
  }
}

function initialResult(params) {
  const requested = params && typeof params.protocolVersion === 'string' ? params.protocolVersion : null;
  return {
    protocolVersion: requested || '2025-06-18',
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: 'security-deposit-rules', version: '1.0.0' },
    instructions: 'US security-deposit, repair, and judgment-collection rules from official state sources. Not legal advice.'
  };
}

function processMessage(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    const id = message && Object.prototype.hasOwnProperty.call(message, 'id') ? message.id : null;
    return { jsonrpc: '2.0', id, error: { code: -32600, message: 'Invalid Request' } };
  }
  const hasId = Object.prototype.hasOwnProperty.call(message, 'id');
  try {
    switch (message.method) {
      case 'initialize':
        return hasId ? { jsonrpc: '2.0', id: message.id, result: initialResult(message.params) } : null;
      case 'ping':
        return hasId ? { jsonrpc: '2.0', id: message.id, result: {} } : null;
      case 'tools/list':
        return hasId ? { jsonrpc: '2.0', id: message.id, result: { tools: TOOL_DEFS } } : null;
      case 'tools/call':
        return hasId ? { jsonrpc: '2.0', id: message.id, result: handleToolCall(message.params) } : null;
      default:
        if (message.method.startsWith('notifications/') || message.method === 'initialized') return null;
        return hasId ? { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: `Method not found: ${message.method}` } } : null;
    }
  } catch (error) {
    console.error('Request failed:', error);
    return hasId ? {
      jsonrpc: '2.0',
      id: message.id,
      error: { code: -32603, message: 'Internal error', data: { details: error instanceof Error ? error.message : String(error) } }
    } : null;
  }
}

function send(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

function handleLine(line) {
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      send({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } });
      return;
    }
    const responses = [];
    for (const item of parsed) {
      const response = processMessage(item);
      if (response) responses.push(response);
    }
    if (responses.length) send(responses);
    return;
  }
  const response = processMessage(parsed);
  if (response) send(response);
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, index).replace(/\r$/, '');
    buffer = buffer.slice(index + 1);
    if (line.trim()) handleLine(line);
  }
});
process.stdin.on('end', () => {
  const line = buffer.trim();
  if (line) handleLine(line);
});