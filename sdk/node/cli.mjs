#!/usr/bin/env node
// npx arrivamail <command>
import { main } from "./switch.mjs";
import { mainAdd } from "./add.mjs";
import { COMMANDS, mainCommand } from "./commands.mjs";
const argv = process.argv.slice(2);
if (argv[0] === "add") process.exitCode = await mainAdd(argv.slice(1));
else if (argv[0] === "switch") process.exitCode = main(argv);
else if (Object.hasOwn(COMMANDS, argv[0] ?? "")) process.exitCode = await mainCommand(argv);
else {
  const help = !argv.length || /^(-h|--help|help)$/.test(argv[0]);
  console.log(`${help ? "" : `Unknown command: ${argv[0]}\n\n`}Usage: npx arrivamail <command>

  add      put email into your Next.js app: emails, an inbox and a free account
  switch   move a project from Resend to ArrivaMail
${Object.entries(COMMANDS).map(([n, c]) => `  ${n.padEnd(9)}${c.does}`).join("\n")}

Add --help after a command to see its options.`);
  process.exitCode = help ? 0 : 2;
}
