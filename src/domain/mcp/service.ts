/**
 * @packageDocumentation
 *
 * The MCP endpoint of the app: the server assistants connect to and what its
 * tools answer with. The catalogue is public, so the endpoint asks for no
 * sign-in.
 */

import { McpEndpoint, OriginPolicy, ToolInvoker } from '@/lib/mcp';
import { ReadCatalog } from '@/domain/workflows';
import { errorMessage, logError } from '@/utils/log';
import { McpServerFactory } from './server';
import { TOOL_REGISTRY } from './tools';
import type { Token } from '@/lib/mcp';
import type { Database } from '@/domain/db/client';
import type { ToolName } from './tools';
import type { MovieToolContent } from './movie-types';
import type { ToolContext } from './tool-context';

/** The assistants whose web pages may call the endpoint from a browser. */
const ASSISTANT_HOSTS: readonly string[] = [
  'claude.ai',
  'claude.com',
  'chatgpt.com',
  'chat.openai.com',
  'openai.com',
  'anthropic.com',
];

/** The caller every request has: the catalogue is public, so there is no sign-in. */
const VISITOR = { visitor: true } as const;
type Visitor = typeof VISITOR;

/** The token every request carries: nothing is granted, because nothing is asked. */
const NO_TOKEN: Token = { subject: '', clientId: '', scopes: [] };

/** The MCP endpoint and what its tools answer with. */
export class McpService {
  readonly #endpoint: McpEndpoint<Visitor>;

  /**
   * Make the service.
   *
   * @param db - the database the catalogue is read from
   */
  public constructor(db: Database) {
    const context: ToolContext = { catalog: ReadCatalog.fromDatabase(db) };
    const invoker = new ToolInvoker<ToolName, ToolContext, MovieToolContent>({
      registry: TOOL_REGISTRY,
      failures: { explain: () => undefined },
      log: {
        record: (service, cause) =>
          logError({
            event: 'mcp.backend_failed',
            service,
            error: errorMessage(cause),
          }),
      },
    });
    const servers = new McpServerFactory(async (params) =>
      invoker.invokeOrExplain(params, context),
    );
    this.#endpoint = new McpEndpoint<Visitor>({
      origins: new OriginPolicy(ASSISTANT_HOSTS, () => []),
      self: (request) => new URL(request.url).origin,
      guard: async (request, next) => next(request, NO_TOKEN),
      caller: async () => VISITOR,
      server: () => servers.create(),
      logs: {
        protocol: (error) =>
          logError({ event: 'mcp.error', error: errorMessage(error) }),
        guard: (error) =>
          logError({
            event: 'mcp.bearer_check_failed',
            error: errorMessage(error),
          }),
      },
    });
  }

  /**
   * Answer a request to the endpoint.
   *
   * @param request - the request
   * @returns the response
   */
  public async respond(request: Request): Promise<Response> {
    return this.#endpoint.respond(request);
  }
}
