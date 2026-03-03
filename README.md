# Personal Kanban Board

A React app for visual task organization with columns, WIP limits, and swimlanes.

## Description

Organize work on a Kanban board: create cards, move them through columns (for example, To Do -> In Progress -> Done), set WIP limits per column, and view stats and archive history.

## Justification

I chose this theme because I built a Kanban board before in my first Java(101) course. At the time, I was still inexperienced and underestimated the complexity of this project. Although it worked, I was not fully satisfied with how it came out. Choosing this theme again is a way to revisit the same idea with better tools and more knowledge. It is a personal challenge to build a cleaner, more structured version and prove to myself that I have improved.

## Features

- Create, edit, and delete cards
- Configurable columns with optional WIP limits
- Move cards between columns
- Category labels: bug, feature, docs
- Swimlane grouping by category, assignee, or priority
- Filter by label, swimlane, or search
- Card age and time in current column
- Column and board statistics
- Archive completed cards with history view
- WIP limit warnings and column highlighting

## How to Run the App

Prerequisites: Node.js 18+ and npm.

1. Install dependencies

```bash
npm install
```

2. Start the development server

```bash
npm run dev
```

3. Build for production

```bash
npm run build
```

4. Preview the production build

```bash
npm run preview
```

## Project Structure

```text
final project/
|-- index.html
|-- package.json
|-- tsconfig.json
|-- tsconfig.node.json
|-- vite.config.ts
|-- README.md
`-- src/
    |-- main.tsx
    |-- App.tsx
    |-- types.ts
    |-- components/
    |   `-- Layout.tsx
    |-- hooks/
    |   |-- useKanbanBoard.ts
    |   `-- useKanbanBoard.test.ts
    `-- pages/
        |-- Board.tsx
        |-- Archive.tsx
        `-- Stats.tsx
```

## Tech Stack

- React 18 + TypeScript
- Vite
- React Router

## Project 3: Custom Hook

### Hook Operations

1. `addCard` - creates a new card and places it in a column.
2. `updateCard` - updates a card's title, description, category, assignee, or priority.
3. `moveCard` - moves a card to a different column and records the move.
4. `archiveCard` - removes a card from the active board and stores it in archive history.
5. `restoreArchivedCard` - returns an archived card to the active board.
6. `addColumn` - creates a new column with an optional WIP limit.
7. `updateFilter` - updates the active category, swimlane, and search filters.

### Running Tests

```bash
npm install
npm run test
```

### Test Coverage

1. Verifies the hook starts with default columns and an empty board state.
2. Verifies cards can be added, updated, moved between columns, and deleted.
3. Verifies archiving removes a card from the board and updates throughput.
4. Verifies archived cards can be restored to a target column with move history.
5. Verifies columns and filters can be updated, including edge-case handling for blank card titles.

## AI Usage Statement

I used AI to generate hooks structure, to write tests and for fixing numerous errors that happened in the process(also for the styling).