# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Frontend
- `npm start` - Run frontend dev server (localhost:3000)
- `npm test` - Run tests in watch mode
- `npm run build` - Production build
- `npm test -- --watchAll=false` - Run tests once (CI mode)

### Backend
- `cd server && npm run dev` - Run backend dev server (localhost:3001)
- `cd server && npm run build` - Build backend
- `cd server && npm start` - Run production backend

### Run Hidden (no taskbar windows)
```powershell
# Backend
Start-Process -FilePath 'node' -ArgumentList 'node_modules\ts-node-dev\lib\bin.js --respawn src/index.ts' -WorkingDirectory 'server' -WindowStyle Hidden

# Frontend
Start-Process -FilePath 'node' -ArgumentList 'node_modules\react-scripts\scripts\start.js' -WindowStyle Hidden
```

### Stop Servers
```cmd
taskkill /F /IM node.exe
```

## Tech Stack

### Frontend
- React 19 with TypeScript
- Create React App (react-scripts 5.0.1)
- Testing Library for tests

### Backend
- Express with TypeScript
- Supabase (PostgreSQL database)

## Environment Variables

Create `server/.env` with:
```
SUPABASE_URL=your-supabase-url
SUPABASE_ANON_KEY=your-supabase-anon-key
```

## Architecture

### Frontend
- `src/index.tsx` - App entry point
- `src/App.tsx` - Main dashboard component

### Backend
- `server/src/index.ts` - Express server entry
- `server/src/supabase.ts` - Supabase client
- `server/src/routes/` - API routes (repos, commits, claude)
- `server/src/services/` - Git scanner and parser

## API Endpoints

- `GET /api/repos` - List all repositories
- `POST /api/repos/scan` - Scan filesystem for git repos and commits
- `GET /api/commits?repoId=&limit=50` - List commits (optionally filter by repo)
- `GET /api/claude/device` - Get device CLAUDE.md content
- `GET /api/claude/project/:repoId` - Get project CLAUDE.md content
- `GET /api/claude/usage` - Get usage stats from ~/.claude/stats-cache.json (Pro Max 20x limits)

## Database Schema (Supabase)

Tables: `repos`, `commits`
- repos: id, path, name, claude_md_path, last_scanned
- commits: id, repo_id, hash, author, email, date, message, repo_name, repo_path
