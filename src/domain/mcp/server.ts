/**
 * @packageDocumentation
 *
 * The MCP protocol server: the official SDK's `McpServer` with this app's tools
 * and views registered on it. A new server is built for each request, so nothing
 * from one request reaches another.
 */

import { McpServer, fromJsonSchema } from '@modelcontextprotocol/server';
import { CfWorkerJsonSchemaValidator } from '@modelcontextprotocol/server/validators/cf-worker';
import { INSTRUCTIONS, SERVER_INFO } from './server-info';
import { TOOLS } from './tools';
import { APP_RESOURCES, RESOURCE_MIME_TYPE } from './ui-resources';
import type { ToolArgs, ToolResult } from '@/lib/mcp';
import type { MovieToolContent } from './movie-types';

/** Runs a tool call and returns its result. */
export type ToolRunner = (
  params: ToolArgs | undefined,
) => Promise<ToolResult<MovieToolContent>>;

/** Builds the protocol server for one request. */
export class McpServerFactory {
  readonly #runTool: ToolRunner;
  readonly #validator = new CfWorkerJsonSchemaValidator();

  /**
   * Make the factory.
   *
   * @param runTool - what runs a tool call
   */
  public constructor(runTool: ToolRunner) {
    this.#runTool = runTool;
  }

  /**
   * Build the server, with every tool and view registered.
   *
   * @returns the server
   */
  public create(): McpServer {
    const server = new McpServer(
      {
        ...SERVER_INFO,
        icons: SERVER_INFO.icons.map((icon) => ({
          ...icon,
          sizes: [...icon.sizes],
        })),
      },
      { instructions: INSTRUCTIONS, jsonSchemaValidator: this.#validator },
    );
    // eslint-disable-next-line functional/no-loop-statements -- the server is built by registering each tool in turn
    for (const tool of TOOLS) {
      server.registerTool(
        tool.name,
        {
          title: tool.title,
          description: tool.description,
          inputSchema: fromJsonSchema(tool.inputSchema, this.#validator),
          outputSchema: fromJsonSchema(tool.outputSchema, this.#validator),
          annotations: tool.annotations,
          _meta: { ...tool.meta },
        },
        async (args) => {
          const result = await this.#runTool({
            name: tool.name,
            arguments: args,
          });
          return {
            content: result.content.map((block) => ({ ...block })),
            ...(result.structuredContent
              ? { structuredContent: { ...result.structuredContent } }
              : {}),
            _meta: { ...result._meta },
            ...(result.isError ? { isError: true } : {}),
          };
        },
      );
    }
    // eslint-disable-next-line functional/no-loop-statements -- the server is built by registering each view in turn
    for (const resource of APP_RESOURCES) {
      server.registerResource(
        resource.name,
        resource.uri,
        {
          description: resource.description,
          mimeType: RESOURCE_MIME_TYPE,
          _meta: { ...resource.meta },
        },
        async (uri) => ({
          contents: [
            {
              uri: uri.href,
              mimeType: RESOURCE_MIME_TYPE,
              text: resource.html,
              _meta: { ...resource.meta },
            },
          ],
        }),
      );
    }
    return server;
  }
}
