# Bash Is All You Need

![alt text](image.png)

## Quick Start

```bash
cp .env.example .env
bun run index.ts
```

An AI agent with a single bash tool. Sub-agents through recursion.

```ts
const TOOL = {
  bash: tool({
    description: `Execute shell commands. Modes:
- Read: cat/grep/find/ls
- Write: echo '...' > file
- Sub-agent: bun run index.ts 'task description'`,
    inputSchema: z.object({
      command: z.string(),
    }),
    execute: async ({ command }) => {
      return await $`sh -c ${command}`.quiet().text();
    },
  }),
};
```
