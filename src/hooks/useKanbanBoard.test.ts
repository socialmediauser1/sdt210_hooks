import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Column } from "../types";
import { useKanbanBoard } from "./useKanbanBoard";

describe("useKanbanBoard", () => {
  it("starts with default columns and empty board state", () => {
    const { result } = renderHook(() => useKanbanBoard());

    expect(result.current.state.columns).toHaveLength(3);
    expect(result.current.state.cards).toHaveLength(0);
    expect(result.current.state.archivedEntries).toHaveLength(0);
    expect(result.current.state.boardStats.totalCards).toBe(0);
    expect(result.current.state.boardStats.throughput).toBe(0);
    expect(result.current.state.columnStats["column-todo"]).toEqual({ count: 0 });
  });

  it("adds, updates, moves, and deletes a card immutably", () => {
    const { result } = renderHook(() => useKanbanBoard());

    act(() => {
      result.current.addCard({
        title: "Write tests",
        description: "Cover the hook behavior",
        category: "docs",
        assignee: "Malta",
        priority: "high",
      });
    });

    const createdCard = result.current.state.cards[0];

    expect(result.current.state.cards).toHaveLength(1);
    expect(createdCard.title).toBe("Write tests");
    expect(createdCard.category).toBe("docs");
    expect(result.current.state.boardStats.totalCards).toBe(1);
    expect(result.current.state.columnStats["column-todo"]).toEqual({ count: 1 });

    act(() => {
      result.current.updateCard(createdCard.id, {
        title: "Write hook tests",
        description: "Cover add, move, archive, and filters",
        category: "feature",
        assignee: "Alex",
        priority: "medium",
      });
    });

    const updatedCard = result.current.state.cards[0];

    expect(updatedCard.title).toBe("Write hook tests");
    expect(updatedCard.description).toBe("Cover add, move, archive, and filters");
    expect(updatedCard.category).toBe("feature");
    expect(updatedCard.assignee).toBe("Alex");
    expect(updatedCard.priority).toBe("medium");

    act(() => {
      result.current.moveCard(createdCard.id, "column-in-progress");
    });

    const movedCard = result.current.state.cards[0];

    expect(movedCard.columnId).toBe("column-in-progress");
    expect(movedCard.moves).toHaveLength(1);
    expect(movedCard.moves[0].fromColumnId).toBe("column-todo");
    expect(movedCard.moves[0].toColumnId).toBe("column-in-progress");
    expect(result.current.state.columnStats["column-todo"]).toEqual({ count: 0 });
    expect(result.current.state.columnStats["column-in-progress"]).toEqual({ count: 1 });

    act(() => {
      result.current.deleteCard(createdCard.id);
    });

    expect(result.current.state.cards).toHaveLength(0);
    expect(result.current.state.boardStats.totalCards).toBe(0);
  });

  it("archives a card and counts it toward throughput", () => {
    const { result } = renderHook(() => useKanbanBoard());

    act(() => {
      result.current.addCard({
        title: "Ship feature",
        columnId: "column-done",
      });
    });

    const cardId = result.current.state.cards[0].id;

    act(() => {
      result.current.archiveCard(cardId);
    });

    expect(result.current.state.cards).toHaveLength(0);
    expect(result.current.state.archivedEntries).toHaveLength(1);
    expect(result.current.state.archivedEntries[0].card.id).toBe(cardId);
    expect(result.current.state.boardStats.throughput).toBe(1);
  });

  it("restores an archived card into a target column and records the move", () => {
    const { result } = renderHook(() =>
      useKanbanBoard({
        cards: [],
        archivedEntries: [
          {
            card: {
              id: "archived-1",
              title: "Restore me",
              description: "From the archive",
              category: "bug",
              columnId: "column-done",
              assignee: "Dana",
              priority: "low",
              createdAt: "2026-03-01T10:00:00.000Z",
              columnEnteredAt: "2026-03-01T10:00:00.000Z",
              moves: [],
            },
            archivedAt: "2026-03-02T10:00:00.000Z",
          },
        ],
      })
    );

    act(() => {
      result.current.restoreArchivedCard("archived-1", "column-in-progress");
    });

    expect(result.current.state.archivedEntries).toHaveLength(0);
    expect(result.current.state.cards).toHaveLength(1);
    expect(result.current.state.cards[0].columnId).toBe("column-in-progress");
    expect(result.current.state.cards[0].moves).toHaveLength(1);
    expect(result.current.state.cards[0].moves[0].fromColumnId).toBe("column-done");
    expect(result.current.state.cards[0].moves[0].toColumnId).toBe("column-in-progress");
  });

  it("adds, updates, and deletes columns while rehoming affected cards", () => {
    const { result } = renderHook(() => useKanbanBoard());

    act(() => {
      result.current.addColumn({
        title: "Blocked",
        wipLimit: 1,
      });
    });

    const blockedColumn = result.current.state.columns.find(
      (column: Column) => column.title === "Blocked"
    );

    expect(blockedColumn).toBeDefined();
    expect(blockedColumn?.wipLimit).toBe(1);
    expect(result.current.state.columns).toHaveLength(4);

    act(() => {
      result.current.updateColumn(blockedColumn!.id, {
        title: "Waiting",
        wipLimit: 3,
        order: 1,
      });
    });

    const waitingColumn = result.current.state.columns.find(
      (column: Column) => column.id === blockedColumn!.id
    );

    expect(waitingColumn?.title).toBe("Waiting");
    expect(waitingColumn?.wipLimit).toBe(3);
    expect(waitingColumn?.order).toBe(1);

    act(() => {
      result.current.addCard({
        title: "Blocked work",
        columnId: blockedColumn!.id,
      });
    });

    const cardId = result.current.state.cards[0].id;

    act(() => {
      result.current.deleteColumn(blockedColumn!.id, "column-todo");
    });

    const latestMove =
      result.current.state.cards[0].moves[result.current.state.cards[0].moves.length - 1];

    expect(
      result.current.state.columns.some((column: Column) => column.id === blockedColumn!.id)
    ).toBe(false);
    expect(result.current.state.cards[0].id).toBe(cardId);
    expect(result.current.state.cards[0].columnId).toBe("column-todo");
    expect(latestMove?.toColumnId).toBe("column-todo");
  });

  it("updates swimlane grouping and filters, then resets filters", () => {
    const { result } = renderHook(() => useKanbanBoard());

    act(() => {
      result.current.setSwimlaneGroupBy("assignee");
      result.current.updateFilter({
        category: "feature",
        swimlaneValue: "Alice",
        searchQuery: "wip",
      });
    });

    expect(result.current.state.swimlaneGroupBy).toBe("assignee");
    expect(result.current.state.filter).toEqual({
      category: "feature",
      swimlaneValue: "Alice",
      searchQuery: "wip",
    });

    act(() => {
      result.current.resetFilter();
    });

    expect(result.current.state.filter).toEqual({
      category: null,
      swimlaneValue: null,
      searchQuery: "",
    });
  });

  it("ignores blank card titles as an edge case", () => {
    const { result } = renderHook(() => useKanbanBoard());

    act(() => {
      result.current.addCard({
        title: "   ",
      });
    });

    expect(result.current.state.cards).toHaveLength(0);
    expect(result.current.state.boardStats.totalCards).toBe(0);
  });
});
