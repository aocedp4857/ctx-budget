import { readFileSync } from "node:fs";
import { allocate, availableTokens, parsePlan, PlanError, type Allocation, type Plan } from "./plan.ts";
import { estimateTokens, remoteCounter, withFallback } from "./tokens.ts";

type Options = {
  file: string;
  window: number | null;
  json: boolean;
  text: string | null;
  remote: string | null;
};

function parseArgs(argv: string[]): Options {
  const options: Options = { file: "", window: null, json: false, text: null, remote: null };
  const positional: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") {
      options.json = true;
      continue;
    }
    if (arg === "--window" || arg === "--text" || arg === "--remote") {
      const value = argv[index + 1];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      index += 1;
      if (arg === "--window") {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed <= 0) throw new Error("--window must be a positive integer");
        options.window = parsed;
      } else if (arg === "--text") {
        options.text = value;
      } else {
        options.remote = value;
      }
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`unknown flag ${arg}`);
    positional.push(arg);
  }

  if (positional.length > 1) throw new Error("expected at most one plan file");
  options.file = positional[0] ?? "plan.ini";
  return options;
}

function renderTable(plan: Plan, rows: Allocation[], available: number): string {
  const header = `window ${plan.window}  reserve ${plan.reserve}  available ${available}\n`;
  const body = rows
    .map((row) => {
      const percent = (row.share * 100).toFixed(1).padStart(5);
      return `${row.name.padEnd(16)}${String(row.tokens).padStart(6)}  ${percent}%`;
    })
    .join("\n");
  return `${header}${body}\n`;
}

export async function main(argv: string[]): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 2;
  }

  let plan: Plan;
  try {
    plan = parsePlan(readFileSync(options.file, "utf8"));
  } catch (error) {
    if (error instanceof PlanError) {
      process.stderr.write(`${error.message}\n`);
      return 3;
    }
    process.stderr.write(`cannot read ${options.file}: ${(error as Error).message}\n`);
    return 2;
  }

  if (options.window !== null) plan.window = options.window;

  let rows: Allocation[];
  let available: number;
  try {
    available = availableTokens(plan);
    rows = allocate(plan);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 3;
  }

  if (options.json) {
    const payload = { window: plan.window, reserve: plan.reserve, available, rows };
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  } else {
    process.stdout.write(renderTable(plan, rows, available));
  }

  if (options.text !== null) {
    const counter = options.remote ? withFallback(remoteCounter(options.remote)) : async (text: string) => estimateTokens(text);
    const used = await counter(options.text);
    process.stdout.write(`sample text ~${used} tokens\n`);
  }

  return 0;
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("cli.ts")) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
