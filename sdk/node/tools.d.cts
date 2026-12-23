import type { ArrivaMail } from "./arrivamail.cjs";
export interface ToolDefinition { name: string; description: string; parameters: Record<string, unknown>; }
export const TOOL_DEFINITIONS: ToolDefinition[];
export function agentTools(client: ArrivaMail): {
  definitions: ToolDefinition[];
  run(name: string, args?: Record<string, unknown> | string): Promise<any>;
  openai: { type: "function"; function: ToolDefinition }[];
  anthropic: { name: string; description: string; input_schema: any }[];
  aiSdk(ai: { tool: any; jsonSchema: any }): Record<string, any>;
};
