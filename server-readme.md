# Productivity Sync Server

Personal productivity server that syncs across all your devices (phone, laptop, browser extension, etc).

## Features

- **🔐 Auth via API Key** - Simple auth header authentication
- **🚫 Website/App Blocker** - Store block requests & decisions (LLM bouncer runs client-side)
- **🎯 Goals** - Track long-term goals with progress
- **✅ Daily Todos** - Manage daily tasks linked to goals
- **🤖 MCP Server** - AI assistants can read/write your data

## Quick Start

```bash
# Install dependencies
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt

# Run the server
uvicorn main:app --host 0.0.0.0 --port 8000
```

Server runs at `http://localhost:8000`. API docs at `http://localhost:8000/docs`.

## Authentication

1. Create a user to get an auth key:
```bash
curl -X POST http://localhost:8000/user \
  -H "Content-Type: application/json" \
  -d '{"name": "Your Name"}'
```

2. Use the returned `auth_key` in all requests:
```bash
curl http://localhost:8000/sync \
  -H "X-Auth-Key: your-auth-key-here"
```

## API Endpoints

### Sync
- `GET /sync` - Full sync: goals (sorted by target date), todos (grouped by date), active access
- `GET /day/{date}` - Get everything for a specific day (todos + goals due within 7 days)

### Website Blocker
- `POST /blocker/request` - Store a block request (with decision from client-side bouncer)
- `POST /blocker/check` - Check if there's active access to a site/app
- `GET /blocker/history` - View request history

### Goals
- `POST /goals` - Create goal
- `GET /goals` - List goals
- `GET /goals/{id}` - Get goal
- `PATCH /goals/{id}` - Update goal
- `DELETE /goals/{id}` - Delete goal

### Todos
- `POST /todos` - Create todo
- `GET /todos` - List todos (filter by date, completed)
- `GET /todos/today` - Get today's todos
- `GET /todos/{id}` - Get todo
- `PATCH /todos/{id}` - Update todo
- `PATCH /todos/{id}/complete` - Mark complete
- `DELETE /todos/{id}` - Delete todo

## Website Blocker Usage

Your client-side LLM bouncer makes the decision, then stores it here:

```bash
curl -X POST http://localhost:8000/blocker/request \
  -H "X-Auth-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{
    "url_or_app": "twitter.com",
    "duration_minutes": 15,
    "reason": "Need to check DMs from client about project deadline",
    "status": "approved",
    "llm_response": "Access granted - legitimate work purpose"
  }'
```

Check if you have access (for browser extension):
```bash
curl -X POST http://localhost:8000/blocker/check \
  -H "X-Auth-Key: your-key" \
  -H "Content-Type: application/json" \
  -d '{"url_or_app": "twitter.com"}'
```

## Database

SQLite database stored in `productivity.db`. Tables:
- `users` - User accounts with auth keys
- `block_requests` - Access request history
- `goals` - Long-term goals
- `todos` - Daily todo items

## Client Integration Examples

### Browser Extension
```javascript
// Check before loading blocked site
const response = await fetch('http://your-server:8000/blocker/check', {
  method: 'POST',
  headers: {
    'X-Auth-Key': authKey,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ url_or_app: window.location.hostname })
});
const { allowed } = await response.json();
if (!allowed) blockPage();
```

### Mobile App
```javascript
// Sync on app open
const data = await fetch('http://your-server:8000/sync', {
  headers: { 'X-Auth-Key': authKey }
}).then(r => r.json());

// data.goals, data.todos, data.active_access
```

## MCP Server (for AI Assistants)

The server also exposes an MCP (Model Context Protocol) interface so AI assistants like Claude can read and write your productivity data.

### Setup for Claude Desktop

Add to your Claude Desktop config (`~/.config/claude/claude_desktop_config.json` on Linux or `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "productivity": {
      "command": "/root/productivity-server/.venv/bin/python",
      "args": ["/root/productivity-server/mcp_server.py"]
    }
  }
}
```

### MCP Resources (Read)

- `productivity://summary` - Overview of everything
- `productivity://day/today` - Today's todos + goals due soon
- `productivity://goals` - All goals (sorted by target date)
- `productivity://todos/today` - Today's todos
- `productivity://todos/by-date` - Todos grouped by date (last 30 days)
- `productivity://blocker/active` - Currently active site access

### MCP Tools

**Day View:**
- `get_day` - Get todos + goals due soon for a specific date

**Goals:**
- `create_goal` - Create a new goal
- `update_goal` - Update goal (status, progress, etc.)
- `delete_goal` - Delete a goal

**Todos:**
- `create_todo` - Create a todo item
- `complete_todo` - Mark todo complete
- `update_todo` - Update todo details
- `delete_todo` - Delete a todo

**Blocker:**
- `store_block_request` - Store a block request with decision
- `check_site_access` - Check if access is currently granted
- `get_block_history` - Get history of block requests

### Example MCP Usage

Once connected, you can say things like:
- "What are my todos for today?"
- "Create a goal to learn Spanish by March"
- "Add a todo to review the quarterly report"
- "Mark todo 3 as complete"
