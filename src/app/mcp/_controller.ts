/**
 * @packageDocumentation
 *
 * What the MCP routes answer with: the endpoint of the movie catalogue, built from
 * the app's database for each request.
 */

import { services } from '@/domain/services';
import { McpService } from '@/domain/mcp/service';

/**
 * Answer one request to the MCP endpoint.
 *
 * @param request - the request
 * @returns the response
 */
export async function respond(request: Request): Promise<Response> {
  return new McpService(services().db).respond(request);
}
