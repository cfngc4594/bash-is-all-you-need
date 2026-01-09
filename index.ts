import { streamText, tool, stepCountIs } from "ai";
import type { ModelMessage } from "ai";
import { z } from "zod";
import { $ } from "bun";
import { createInterface } from "node:readline";
import { createEnv } from "@t3-oss/env-core";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const env = createEnv({
  server: {
    BASE_URL: z.url(),
    API_KEY: z.string().min(1),
    MODEL_ID: z.string().min(1),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
});

const client = createOpenAICompatible({
  name: env.MODEL_ID,
  baseURL: env.BASE_URL,
  apiKey: env.API_KEY,
});

const MODEL = client(env.MODEL_ID);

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

const SYSTEM = `CLI agent at ${process.cwd()}. Use bash. Spawn subagent for complex tasks.`;

async function chat(
  prompt: string,
  history: ModelMessage[] = []
): Promise<string> {
  history.push({ role: "user", content: prompt });

  const result = streamText({
    model: MODEL,
    system: SYSTEM,
    messages: history,
    tools: TOOL,
    stopWhen: stepCountIs(10),
  });

  let fullResponse = "";
  console.log("\n[START]");

  for await (const part of result.fullStream) {
    switch (part.type) {
      case "text-delta":
        fullResponse += part.text;
        process.stdout.write(part.text);
        break;
      case "tool-call":
        console.log(
          `\n[TOOL CALL] ${part.toolName}: ${JSON.stringify(part.input)}`
        );
        break;
      case "tool-result":
        console.log(
          `\n[TOOL RESULT] ${part.toolName}: ${JSON.stringify(part.output)}`
        );
        break;
      case "finish":
        console.log(`\n[FINISHED]`);
        break;
    }
  }

  console.log();
  history.push({ role: "assistant", content: fullResponse });
  return fullResponse;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const history: ModelMessage[] = [];

  if (args.length > 0) {
    console.log(await chat(args.join(" "), history));
  } else {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: ">> ",
    });

    rl.on("line", async (input) => {
      if (!input || input === "q") {
        rl.close();
        return;
      }
      await chat(input, history);
      rl.prompt();
    });

    rl.prompt();
  }
}
