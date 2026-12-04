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
      contentMatches: [],
      categories: [],
      taskCategories: [],
      tasks: [],
      files: [],
      totalResults: 0,
    };
  }

  // ua: перетворення HTML-вмісту документа на звичайний текст
  stripHtml(html) {
    if (!html) return '';

    const namedEntities = {
      nbsp: ' ',
      amp: '&',
      quot: '"',
      apos: "'",
      lt: '<',
      gt: '>',
      ndash: '–',
      mdash: '—',
      hellip: '…',
      lsquo: '‘',
      rsquo: '’',
      ldquo: '“',
      rdquo: '”',
      copy: '©',
      reg: '®',
      bull: '•',
      middot: '·',
      euro: '€',
      pound: '£',
    };

    return (
      html
        // ua: видаляємо вміст скриптів і стилів
        .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
        // ua: видаляємо HTML-коментарі
        .replace(/<!--[\s\S]*?-->/g, ' ')
        // ua: замінюємо блокові елементи пробілами для збереження меж тексту
        .replace(
          /<\/?(?:br|p|div|li|h[1-6]|tr|td|th|blockquote|pre|section|article|ul|ol|table|hr)\b[^>]*>/gi,
          ' ',
        )
        // ua: видаляємо решту HTML-тегів
        .replace(/<[^>]*>/g, ' ')
        // ua: декодуємо числові HTML-сутності
        .replace(/&#(x[0-9a-f]+|\d+);?/gi, (match, code) => {
          const isHex = code[0].toLowerCase() === 'x';
          const codePoint = Number.parseInt(
            isHex ? code.slice(1) : code,
            isHex ? 16 : 10,
          );

          if (
            !Number.isInteger(codePoint) ||
            codePoint < 0 ||
            codePoint > 0x10ffff
          ) {
            return ' ';
          }

          try {
            return String.fromCodePoint(codePoint);
          } catch {
            return ' ';
          }
        })
        // ua: декодуємо поширені іменовані HTML-сутності
        .replace(/&([a-z]+);/gi, (match, entity) => {
          return namedEntities[entity.toLowerCase()] ?? match;
        })
        // ua: нормалізуємо пробіли та переноси рядків
        .replace(/\s+/g, ' ')
        .trim()
    );
  }

  // ua: формування текстового фрагмента з контекстом знайденого збігу
  createContentSnippet(content, query) {
    const normalizedContent = content.toLocaleLowerCase();
    const normalizedQuery = query.toLocaleLowerCase();

    const matchIndex = normalizedContent.indexOf(normalizedQuery);

    if (matchIndex === -1) return null;

    const contextLength = 70;
    let start = Math.max(0, matchIndex - contextLength);
    let end = Math.min(
      content.length,
      matchIndex + query.length + contextLength,
    );

    // ua: намагаємося не обрізати слова на початку фрагмента
    if (start > 0) {
      const nextSpace = content.indexOf(' ', start);

      if (nextSpace !== -1 && nextSpace < matchIndex) {
        start = nextSpace + 1;
      }
    }

    // ua: намагаємося не обрізати слова в кінці фрагмента
    if (end < content.length) {
      const previousSpace = content.lastIndexOf(' ', end);

      if (previousSpace > matchIndex + query.length) {
        end = previousSpace;
      }
    }

    const snippet = content.slice(start, end).trim();

    // ua: підрахунок кількості збігів у повному тексті документа
    let matchCount = 0;
    let currentIndex = 0;

    while (currentIndex !== -1) {
      currentIndex = normalizedContent.indexOf(normalizedQuery, currentIndex);

      if (currentIndex !== -1) {
        matchCount += 1;
        currentIndex += normalizedQuery.length;
      }
    }

    return {
      snippet: `${start > 0 ? '…' : ''}${snippet}${
        end < content.length ? '…' : ''
      }`,
      matchCount,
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
              content: true,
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
            // ua: беремо більше кандидатів, оскільки розділяємо результати на дві групи
            take: limit * 2,
          })
          .then((data) => {
            const documentResults = [];
            const contentMatchResults = [];

            data.forEach((document) => {
              const { content, ...documentData } = document;
              const plainText = this.stripHtml(content);
              const contentMatch = this.createContentSnippet(
                plainText,
                normalizedQuery,
              );

              // ua: якщо збіг є у вмісті, додаємо документ до Content matches
              if (contentMatch) {
                contentMatchResults.push({
                  document: documentData,
                  snippet: contentMatch.snippet,
                  matchCount: contentMatch.matchCount,
                });

                return;
              }

              // ua: якщо збіг є лише в назві, додаємо документ до Documents
              if (
                document.title
                  .toLocaleLowerCase()
                  .includes(normalizedQuery.toLocaleLowerCase())
              ) {
                documentResults.push(documentData);
              }
            });

            results.documents = documentResults.slice(0, limit);
            results.contentMatches = contentMatchResults.slice(0, limit);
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

    // ua: загальна кількість результатів у всіх групах
    results.totalResults =
      SEARCH_TYPES.reduce((total, type) => total + results[type].length, 0) +
      results.contentMatches.length;

    return results;
  }
}

module.exports = new SearchService();
