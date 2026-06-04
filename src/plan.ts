export type Section = {
  name: string;
  weight: number;
  min: number;
};

export type Plan = {
  window: number;
  reserve: number;
  sections: Section[];
};

export type Allocation = {
  name: string;
  tokens: number;
  share: number;
};

const SECTION_HEADER = /^\[\s*section\s+(.+?)\s*\]$/i;

export class PlanError extends Error {
  line: number;

  constructor(message: string, line: number) {
    super(line > 0 ? `${message} (line ${line})` : message);
    this.name = "PlanError";
    this.line = line;
  }
}

function toInteger(raw: string, key: string, line: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0) {
    throw new PlanError(`${key} must be a non-negative integer, got "${raw}"`, line);
  }
  return value;
}

export function parsePlan(text: string): Plan {
  const plan: Plan = { window: 0, reserve: 0, sections: [] };
  let current: Section | null = null;
  const lines = text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const line = lines[index].trim();
    if (line === "" || line.startsWith("#") || line.startsWith(";")) continue;

    const header = SECTION_HEADER.exec(line);
    if (header) {
      current = { name: header[1], weight: 1, min: 0 };
      plan.sections.push(current);
      continue;
    }

    const eq = line.indexOf("=");
    if (eq === -1) throw new PlanError(`expected "key = value", got "${line}"`, lineNo);

    const key = line.slice(0, eq).trim().toLowerCase();
    const raw = line.slice(eq + 1).trim();

    if (key === "window") {
      plan.window = toInteger(raw, key, lineNo);
      continue;
    }
    if (key === "reserve") {
      plan.reserve = toInteger(raw, key, lineNo);
      continue;
    }
    if (!current) throw new PlanError(`"${key}" must sit under a [section name] header`, lineNo);
    if (key === "weight") {
      const weight = toInteger(raw, key, lineNo);
      if (weight === 0) throw new PlanError("weight must be greater than zero", lineNo);
      current.weight = weight;
      continue;
    }
    if (key === "min") {
      current.min = toInteger(raw, key, lineNo);
      continue;
    }
    throw new PlanError(`unknown key "${key}"`, lineNo);
  }

  return plan;
}

export function availableTokens(plan: Plan): number {
  if (plan.window <= 0) throw new PlanError("window must be set and greater than zero", 0);
  if (plan.reserve >= plan.window) {
    throw new PlanError(`reserve ${plan.reserve} leaves no room in a ${plan.window} token window`, 0);
  }
  return plan.window - plan.reserve;
}

export function allocate(plan: Plan): Allocation[] {
  const available = availableTokens(plan);
  if (plan.sections.length === 0) throw new PlanError("no sections to allocate", 0);

  const seen = new Set<string>();
  for (const section of plan.sections) {
    if (seen.has(section.name)) throw new PlanError(`duplicate section "${section.name}"`, 0);
    seen.add(section.name);
  }

  const minTotal = plan.sections.reduce((sum, section) => sum + section.min, 0);
  if (minTotal > available) {
    throw new PlanError(`minimums ask for ${minTotal} tokens, only ${available} available`, 0);
  }

  const weightTotal = plan.sections.reduce((sum, section) => sum + section.weight, 0);
  const flex = available - minTotal;
  const raw = plan.sections.map((section) => (flex * section.weight) / weightTotal);
  const tokens = plan.sections.map((section, index) => section.min + Math.floor(raw[index]));

  let leftover = available - tokens.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let step = 0; leftover > 0; step += 1) {
    tokens[order[step % order.length].index] += 1;
    leftover -= 1;
  }

  return plan.sections.map((section, index) => ({
    name: section.name,
    tokens: tokens[index],
    share: Math.round((tokens[index] / available) * 10000) / 10000,
  }));
}
