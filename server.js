import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

const server = new McpServer({
    name: 'muna-development-trade',
    version: '0.1.0',
});

const transport = new StdioServerTransport();
server.connect(transport);

console.log('MCP server listening on stdio');