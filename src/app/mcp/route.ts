/**
 * @packageDocumentation
 *
 * The MCP endpoint: `POST /mcp` carries one JSON-RPC message (or a batch). It asks
 * for no sign-in. The other methods are refused by the endpoint itself.
 */

export {
  respond as DELETE,
  respond as GET,
  respond as OPTIONS,
  respond as POST,
} from './_controller';
