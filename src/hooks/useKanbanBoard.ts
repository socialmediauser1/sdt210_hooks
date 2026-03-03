import { useCallback, useState } from "react";
import type {
  AppState,
  ArchivedCardEntry,
  Card,
  CardCategory,
  CardPriority,
  Column,
  FilterState,
  SwimlaneGroupBy,
} from "../types";

type BaseAppState = Omit<AppState, "columnStats" | "boardStats">;

export interface CreateCardInput {
  title: string;
  description?: string;
  category?: CardCategory;
  columnId?: string;
  assignee?: string;
  priority?: CardPriority;
}

export interface UpdateCardInput {
  title?: string;
  description?: string;
  category?: CardCategory;
  assignee?: string;
  priority?: CardPriority;
}

export interface CreateColumnInput {
  title: string;
  wipLimit?: number;
}

export interface UpdateColumnInput {
  title?: string;
  order?: number;
  wipLimit?: number;
}

const DEFAULT_FILTER: FilterState = {
  category: null,
  swimlaneValue: null,
  searchQuery: "",
};

const DEFAULT_COLUMNS: Column[] = [
  { id: "column-todo", title: "To Do", order: 0, wipLimit: 4 },
  { id: "column-in-progress", title: "In Progress", order: 1, wipLimit: 2 },
  { id: "column-done", title: "Done", order: 2 },
];

function normalizeColumns(columns: Column[]): Column[] {
  return [...columns]
    .sort((left, right) => left.order - right.order)
    .map((column, index) => ({
      ...column,
      order: index,
    }));
}

function reorderColumns(columns: Column[], columnId: string, targetOrder: number): Column[] {
  const normalizedColumns = normalizeColumns(columns);
  const currentIndex = normalizedColumns.findIndex((column) => column.id === columnId);

  if (currentIndex === -1) {
    return normalizedColumns;
  }

  const [columnToMove] = normalizedColumns.splice(currentIndex, 1);
  const boundedTargetOrder = Math.max(0, Math.min(targetOrder, normalizedColumns.length));

  normalizedColumns.splice(boundedTargetOrder, 0, columnToMove);

  return normalizedColumns.map((column, index) => ({
    ...column,
    order: index,
  }));
}

function toBaseState(state: AppState): BaseAppState {
  return {
    columns: state.columns,
    cards: state.cards,
    archivedEntries: state.archivedEntries,
    swimlaneGroupBy: state.swimlaneGroupBy,
    filter: state.filter,
  };
}

function buildDerivedState(baseState: BaseAppState): AppState {
  const countsByColumn = baseState.columns.reduce<Record<string, number>>((result, column) => {
    result[column.id] = 0;
    return result;
  }, {});

  for (const card of baseState.cards) {
    countsByColumn[card.columnId] = (countsByColumn[card.columnId] ?? 0) + 1;
  }

  const columnStats = Object.fromEntries(
    Object.entries(countsByColumn).map(([columnId, count]) => [columnId, { count }])
  );

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const throughput = baseState.archivedEntries.filter((entry) => {
    const archivedAt = Date.parse(entry.archivedAt);

    return !Number.isNaN(archivedAt) && archivedAt >= sevenDaysAgo;
  }).length;

  return {
    ...baseState,
    columnStats,
    boardStats: {
      totalCards: baseState.cards.length,
      countsByColumn,
      throughput,
    },
  };
}

function buildInitialState(initialState?: Partial<BaseAppState>): AppState {
  const columns = normalizeColumns(
    initialState?.columns && initialState.columns.length > 0 ? initialState.columns : DEFAULT_COLUMNS
  );

  return buildDerivedState({
    columns,
    cards: initialState?.cards ? [...initialState.cards] : [],
    archivedEntries: initialState?.archivedEntries ? [...initialState.archivedEntries] : [],
    swimlaneGroupBy: initialState?.swimlaneGroupBy ?? null,
    filter: initialState?.filter
      ? {
          ...DEFAULT_FILTER,
          ...initialState.filter,
        }
      : DEFAULT_FILTER,
  });
}

function buildCardForRestore(
  entry: ArchivedCardEntry,
  targetColumnId: string,
  restoredAt: string
): Card {
  if (entry.card.columnId === targetColumnId) {
    return {
      ...entry.card,
      columnEnteredAt: restoredAt,
    };
  }

  return {
    ...entry.card,
    columnId: targetColumnId,
    columnEnteredAt: restoredAt,
    moves: [
      ...entry.card.moves,
      {
        at: restoredAt,
        fromColumnId: entry.card.columnId,
        toColumnId: targetColumnId,
      },
    ],
  };
}

export function useKanbanBoard(initialState?: Partial<BaseAppState>) {
  const [state, setState] = useState<AppState>(() => buildInitialState(initialState));

  const updateState = useCallback((updater: (previous: BaseAppState) => BaseAppState) => {
    setState((previousState) => buildDerivedState(updater(toBaseState(previousState))));
  }, []);

  const addCard = useCallback(
    (input: CreateCardInput) => {
      const title = input.title.trim();

      if (!title) {
        return;
      }

      updateState((previous) => {
        const targetColumnId = input.columnId ?? previous.columns[0]?.id;

        if (!targetColumnId) {
          return previous;
        }

        const createdAt = new Date().toISOString();

        return {
          ...previous,
          cards: [
            ...previous.cards,
            {
              id: crypto.randomUUID(),
              title,
              description: input.description ?? "",
              category: input.category ?? "feature",
              columnId: targetColumnId,
              assignee: input.assignee?.trim() || undefined,
              priority: input.priority ?? "medium",
              createdAt,
              columnEnteredAt: createdAt,
              moves: [],
            },
          ],
        };
      });
    },
    [updateState]
  );

  const updateCard = useCallback(
    (cardId: string, updates: UpdateCardInput) => {
      updateState((previous) => ({
        ...previous,
        cards: previous.cards.map((card) => {
          if (card.id !== cardId) {
            return card;
          }

          const nextCard: Card = { ...card };

          if (updates.title !== undefined) {
            const title = updates.title.trim();

            if (title) {
              nextCard.title = title;
            }
          }

          if (updates.description !== undefined) {
            nextCard.description = updates.description;
          }

          if (updates.category !== undefined) {
            nextCard.category = updates.category;
          }

          if (updates.assignee !== undefined) {
            nextCard.assignee = updates.assignee.trim() || undefined;
          }

          if (updates.priority !== undefined) {
            nextCard.priority = updates.priority;
          }

          return nextCard;
        }),
      }));
    },
    [updateState]
  );

  const deleteCard = useCallback(
    (cardId: string) => {
      updateState((previous) => ({
        ...previous,
        cards: previous.cards.filter((card) => card.id !== cardId),
      }));
    },
    [updateState]
  );

  const moveCard = useCallback(
    (cardId: string, targetColumnId: string) => {
      updateState((previous) => {
        const targetExists = previous.columns.some((column) => column.id === targetColumnId);

        if (!targetExists) {
          return previous;
        }

        const movedAt = new Date().toISOString();

        return {
          ...previous,
          cards: previous.cards.map((card) => {
            if (card.id !== cardId || card.columnId === targetColumnId) {
              return card;
            }

            return {
              ...card,
              columnId: targetColumnId,
              columnEnteredAt: movedAt,
              moves: [
                ...card.moves,
                {
                  at: movedAt,
                  fromColumnId: card.columnId,
                  toColumnId: targetColumnId,
                },
              ],
            };
          }),
        };
      });
    },
    [updateState]
  );

  const archiveCard = useCallback(
    (cardId: string) => {
      updateState((previous) => {
        const cardToArchive = previous.cards.find((card) => card.id === cardId);

        if (!cardToArchive) {
          return previous;
        }

        const archivedAt = new Date().toISOString();

        return {
          ...previous,
          cards: previous.cards.filter((card) => card.id !== cardId),
          archivedEntries: [
            ...previous.archivedEntries,
            {
              card: cardToArchive,
              archivedAt,
            },
          ],
        };
      });
    },
    [updateState]
  );

  const restoreArchivedCard = useCallback(
    (cardId: string, targetColumnId?: string) => {
      updateState((previous) => {
        const entry = previous.archivedEntries.find((archived) => archived.card.id === cardId);

        if (!entry) {
          return previous;
        }

        const resolvedTargetColumnId = targetColumnId ?? previous.columns[0]?.id;
        const targetExists = resolvedTargetColumnId
          ? previous.columns.some((column) => column.id === resolvedTargetColumnId)
          : false;

        if (!resolvedTargetColumnId || !targetExists) {
          return previous;
        }

        const restoredAt = new Date().toISOString();

        return {
          ...previous,
          cards: [
            ...previous.cards,
            buildCardForRestore(entry, resolvedTargetColumnId, restoredAt),
          ],
          archivedEntries: previous.archivedEntries.filter((archived) => archived.card.id !== cardId),
        };
      });
    },
    [updateState]
  );

  const addColumn = useCallback(
    (input: CreateColumnInput) => {
      const title = input.title.trim();

      if (!title) {
        return;
      }

      updateState((previous) => ({
        ...previous,
        columns: [
          ...previous.columns,
          {
            id: crypto.randomUUID(),
            title,
            order: previous.columns.length,
            ...(input.wipLimit !== undefined ? { wipLimit: input.wipLimit } : {}),
          },
        ],
      }));
    },
    [updateState]
  );

  const updateColumn = useCallback(
    (columnId: string, updates: UpdateColumnInput) => {
      updateState((previous) => {
        const updatedColumns = previous.columns.map((column) => {
          if (column.id !== columnId) {
            return column;
          }

          const nextColumn: Column = { ...column };

          if (updates.title !== undefined) {
            const title = updates.title.trim();

            if (title) {
              nextColumn.title = title;
            }
          }

          if (Object.prototype.hasOwnProperty.call(updates, "wipLimit")) {
            nextColumn.wipLimit = updates.wipLimit;
          }

          return nextColumn;
        });

        return {
          ...previous,
          columns:
            updates.order !== undefined
              ? reorderColumns(updatedColumns, columnId, updates.order)
              : normalizeColumns(updatedColumns),
        };
      });
    },
    [updateState]
  );

  const deleteColumn = useCallback(
    (columnId: string, fallbackColumnId?: string) => {
      updateState((previous) => {
        if (previous.columns.length <= 1) {
          return previous;
        }

        const remainingColumns = normalizeColumns(
          previous.columns.filter((column) => column.id !== columnId)
        );

        if (remainingColumns.length === previous.columns.length) {
          return previous;
        }

        const resolvedFallbackColumnId =
          (fallbackColumnId &&
            remainingColumns.find((column) => column.id === fallbackColumnId)?.id) ||
          remainingColumns[0]?.id;

        if (!resolvedFallbackColumnId) {
          return previous;
        }

        const movedAt = new Date().toISOString();

        return {
          ...previous,
          columns: remainingColumns,
          cards: previous.cards.map((card) => {
            if (card.columnId !== columnId) {
              return card;
            }

            return {
              ...card,
              columnId: resolvedFallbackColumnId,
              columnEnteredAt: movedAt,
              moves: [
                ...card.moves,
                {
                  at: movedAt,
                  fromColumnId: columnId,
                  toColumnId: resolvedFallbackColumnId,
                },
              ],
            };
          }),
        };
      });
    },
    [updateState]
  );

  const setSwimlaneGroupBy = useCallback(
    (groupBy: SwimlaneGroupBy | null) => {
      updateState((previous) => ({
        ...previous,
        swimlaneGroupBy: groupBy,
      }));
    },
    [updateState]
  );

  const updateFilter = useCallback(
    (updates: Partial<FilterState>) => {
      updateState((previous) => ({
        ...previous,
        filter: {
          ...previous.filter,
          ...updates,
        },
      }));
    },
    [updateState]
  );

  const resetFilter = useCallback(() => {
    updateState((previous) => ({
      ...previous,
      filter: DEFAULT_FILTER,
    }));
  }, [updateState]);

  return {
    state,
    addCard,
    updateCard,
    deleteCard,
    moveCard,
    archiveCard,
    restoreArchivedCard,
    addColumn,
    updateColumn,
    deleteColumn,
    setSwimlaneGroupBy,
    updateFilter,
    resetFilter,
  };
}
