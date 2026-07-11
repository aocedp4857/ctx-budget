# ctx-budget

Split a context window across prompt sections before you send anything. You describe sections in a small ini file, ctx-budget hands back token counts that add up to the window.

```ini
window = 8192
reserve = 512

[section system]
weight = 1
min = 200

[section history]
weight = 4
min = 1024
```

```sh
node --experimental-strip-types src/cli.ts plan.ini --window 4096
```

Add `--json` for machine output, `--text "..."` to estimate a sample, `--remote http://127.0.0.1:8787/tokens` to count through a local tokenizer. Tests: `npm test`.
