// upd service - ua: сервіс для глобального пошуку

const prisma = require('../config/db');

// ua: доступні типи сутностей для глобального пошуку
const SEARCH_TYPES = [
  'workspaces',
  'documents',
  'categories',
  'taskCategories',
  'tasks',
  'files',
];

class SearchService {
  // ua: створення порожньої структури результатів пошуку
  createEmptyResults() {
    return {
      workspaces: [],
      documents: [],
      categories: [],
      taskCategories: [],
      tasks: [],
      files: [],
      totalResults: 0,
    };
  }

  // ua: глобальний пошук по доступних користувачу сутностях
  async globalSearch(userId, query, options = {}) {
    const normalizedQuery = query.trim();

    if (normalizedQuery.length < 2) {
      return this.createEmptyResults();
    }

    const { types = SEARCH_TYPES, workspaceId, limit = 10 } = options;

    const selectedTypes = SEARCH_TYPES.filter((type) => types.includes(type));

    if (selectedTypes.length === 0) {
      return this.createEmptyResults();
    }

    // ua: отримуємо воркспейси, до яких користувач має доступ
    const memberships = await prisma.userWorkspace.findMany({
      where: {
        userId,
        ...(workspaceId ? { workspaceId } : {}),
      },
      select: {
        workspaceId: true,
      },
    });

    const workspaceIds = memberships.map(
      (membership) => membership.workspaceId,
    );

    if (workspaceIds.length === 0) {
      return this.createEmptyResults();
    }

    const containsQuery = {
      contains: normalizedQuery,
      mode: 'insensitive',
    };

    const results = this.createEmptyResults();

    // ua: паралельний пошук по вибраних типах сутностей
    const searches = [];

    if (selectedTypes.includes('workspaces')) {
      searches.push(
        prisma.workspace
          .findMany({
            where: {
              id: { in: workspaceIds },
              name: containsQuery,
            },
            select: {
              id: true,
              name: true,
              visibility: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
          .then((data) => {
            results.workspaces = data;
          }),
      );
    }

    if (selectedTypes.includes('documents')) {
      searches.push(
        prisma.document
          .findMany({
            where: {
              category: {
                workspaceId: { in: workspaceIds },
              },
              OR: [{ title: containsQuery }, { content: containsQuery }],
            },
            select: {
              id: true,
              title: true,
              categoryId: true,
              ownerId: true,
              createdAt: true,
              updatedAt: true,
              category: {
                select: {
                  id: true,
                  name: true,
                  workspaceId: true,
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
          .then((data) => {
            results.documents = data;
          }),
      );
    }

    if (selectedTypes.includes('categories')) {
      searches.push(
        prisma.category
          .findMany({
            where: {
              workspaceId: { in: workspaceIds },
              name: containsQuery,
            },
            select: {
              id: true,
              name: true,
              workspaceId: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
          .then((data) => {
            results.categories = data;
          }),
      );
    }

    if (selectedTypes.includes('taskCategories')) {
      searches.push(
        prisma.taskCategory
          .findMany({
            where: {
              workspaceId: { in: workspaceIds },
              name: containsQuery,
            },
            select: {
              id: true,
              name: true,
              workspaceId: true,
              position: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
          .then((data) => {
            results.taskCategories = data;
          }),
      );
    }

    if (selectedTypes.includes('tasks')) {
      searches.push(
        prisma.boardTask
          .findMany({
            where: {
              column: {
                workspaceId: { in: workspaceIds },
              },
              OR: [{ title: containsQuery }, { description: containsQuery }],
            },
            select: {
              id: true,
              title: true,
              description: true,
              columnId: true,
              ownerId: true,
              priority: true,
              dueDate: true,
              position: true,
              createdAt: true,
              updatedAt: true,
              column: {
                select: {
                  id: true,
                  name: true,
                  workspaceId: true,
                },
              },
            },
            orderBy: { updatedAt: 'desc' },
            take: limit,
          })
          .then((data) => {
            results.tasks = data;
          }),
      );
    }

    if (selectedTypes.includes('files')) {
      searches.push(
        prisma.file
          .findMany({
            where: {
              document: {
                category: {
                  workspaceId: { in: workspaceIds },
                },
              },
              fileName: containsQuery,
            },
            select: {
              id: true,
              documentId: true,
              ownerId: true,
              fileName: true,
              size: true,
              createdAt: true,
              document: {
                select: {
                  id: true,
                  title: true,
                  category: {
                    select: {
                      id: true,
                      name: true,
                      workspaceId: true,
                    },
                  },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: limit,
          })
          .then((data) => {
            results.files = data;
          }),
      );
    }

    await Promise.all(searches);

    // ua: загальна кількість знайдених результатів
    results.totalResults = SEARCH_TYPES.reduce(
      (total, type) => total + results[type].length,
      0,
    );

    return results;
  }
}

module.exports = new SearchService();
