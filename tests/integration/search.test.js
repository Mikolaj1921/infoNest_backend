
const request = require('supertest');
const app = require('../../src/app');
const { getAuthToken } = require('../helpers/auth.helper');
const prisma = require('../../src/config/db');

describe('Global Search Integration Tests', () => {

    let token, user, workspace, category, document, taskCategory;

    beforeEach(async () => {
        const auth = await getAuthToken();
        token = auth.token;
        user = auth.user;

        // ua: створення воркспейсу для тестування пошуку
        workspace = await prisma.workspace.create({
            data: {
                name: 'Searchable Workspace',
                ownerId: user.id,
                users: {
                    create: {
                        userId: user.id,
                        role: 'Owner',
                    },
                },
            },
        });

        // ua: створення категорії
        category = await prisma.category.create({
            data: {
                name: 'Marketing',
                workspaceId: workspace.id,
            },
        });

        // ua: створення документа
        document = await prisma.document.create({
            data: {
                title: 'Unique Campaign Name',
                content: 'Some very specific content about growth.',
                categoryId: category.id,
                ownerId: user.id,
            },
        });

        // ua: створення вкладеного файлу
        await prisma.file.create({
            data: {
                documentId: document.id,
                ownerId: user.id,
                fileName: 'Search-Brief.pdf',
                url: 'https://example.com/search-brief.pdf',
                size: 1024,
            },
        });

        // ua: створення колонки Kanban
        taskCategory = await prisma.taskCategory.create({
            data: {
                name: 'Backlog Search',
                workspaceId: workspace.id,
                position: 0,
            },
        });

        // ua: створення завдання Kanban
        await prisma.boardTask.create({
            data: {
                title: 'Prepare Search Launch',
                description: 'Quarterly roadmap preparation',
                columnId: taskCategory.id,
                ownerId: user.id,
                position: 0,
            },
        });
    });

    // ua: перевірка пошуку воркспейсів
    describe('Workspace Search', () => {
        test('should find workspace by name', async () => {
            const res = await request(app)
                .get('/api/search?query=Searchable')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.workspaces.length).toBeGreaterThan(0);
            expect(res.body.data.workspaces[0].name).toBe(
                'Searchable Workspace',
            );
        });
    });

    // ua: перевірка пошуку документів
    describe('Document Search', () => {
        test('should find document by title', async () => {
            const res = await request(app)
                .get('/api/search?query=Unique')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.documents.length).toBeGreaterThan(0);
            expect(res.body.data.documents[0].title).toBe(
                'Unique Campaign Name',
            );
        });

        test('should find document by content', async () => {
            const res = await request(app)
                .get('/api/search?query=growth')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.documents.length).toBeGreaterThan(0);
        });
    });

    // ua: перевірка пошуку категорій
    describe('Category Search', () => {
        test('should find category by name', async () => {
            const res = await request(app)
                .get('/api/search?query=Market')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.categories.length).toBeGreaterThan(0);
            expect(res.body.data.categories[0].name).toBe('Marketing');
        });
    });

    // ua: перевірка пошуку колонок Kanban
    describe('Task Category Search', () => {
        test('should find task category by name', async () => {
            const res = await request(app)
                .get('/api/search?query=Backlog')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.taskCategories.length).toBeGreaterThan(0);
            expect(res.body.data.taskCategories[0].name).toBe(
                'Backlog Search',
            );
        });
    });

    // ua: перевірка пошуку завдань Kanban
    describe('Board Task Search', () => {
        test('should find task by title', async () => {
            const res = await request(app)
                .get('/api/search?query=Prepare')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.tasks.length).toBeGreaterThan(0);
            expect(res.body.data.tasks[0].title).toBe(
                'Prepare Search Launch',
            );
        });

        test('should find task by description', async () => {
            const res = await request(app)
                .get('/api/search?query=roadmap')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.tasks.length).toBeGreaterThan(0);
        });
    });

    // ua: перевірка пошуку вкладених файлів
    describe('File Search', () => {
        test('should find file by file name', async () => {
            const res = await request(app)
                .get('/api/search?query=Search-Brief')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.files.length).toBeGreaterThan(0);
            expect(res.body.data.files[0].fileName).toBe(
                'Search-Brief.pdf',
            );
        });
    });

    // ua: перевірка фільтрації типів пошуку
    describe('Search Filters', () => {
        test('should search only selected entity types', async () => {
            const res = await request(app)
                .get('/api/search?query=Search&types=files')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.files.length).toBeGreaterThan(0);
            expect(res.body.data.documents).toHaveLength(0);
            expect(res.body.data.categories).toHaveLength(0);
            expect(res.body.data.workspaces).toHaveLength(0);
            expect(res.body.data.tasks).toHaveLength(0);
            expect(res.body.data.taskCategories).toHaveLength(0);
        });

        test('should filter results by workspace ID', async () => {
            const res = await request(app)
                .get(
                    `/api/search?query=Search&workspaceId=${workspace.id}`,
                )
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.totalResults).toBeGreaterThan(0);
        });

        test('should respect the result limit', async () => {
            const res = await request(app)
                .get('/api/search?query=Search&limit=1')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);

            const resultGroups = [
                res.body.data.workspaces,
                res.body.data.documents,
                res.body.data.categories,
                res.body.data.taskCategories,
                res.body.data.tasks,
                res.body.data.files,
            ];

            resultGroups.forEach((group) => {
                expect(group.length).toBeLessThanOrEqual(1);
            });
        });
    });

    // ua: перевірка безпеки пошуку
    describe('Search Authorization', () => {
        test('should NOT find data from workspaces where user is not a member', async () => {
            const strangerAuth = await getAuthToken('stranger@test.com');

            const strangerWS = await prisma.workspace.create({
                data: {
                    name: 'Secret Search Workspace',
                    ownerId: strangerAuth.user.id,
                },
            });

            const strangerCat = await prisma.category.create({
                data: {
                    name: 'Secret Search Category',
                    workspaceId: strangerWS.id,
                },
            });

            await prisma.document.create({
                data: {
                    title: 'Secret Search Document',
                    content: 'Private content',
                    categoryId: strangerCat.id,
                    ownerId: strangerAuth.user.id,
                },
            });

            const res = await request(app)
                .get('/api/search?query=Secret')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.documents).toHaveLength(0);
            expect(res.body.data.categories).toHaveLength(0);
            expect(res.body.data.workspaces).toHaveLength(0);
        });

        test('should return 401 if user is not authenticated', async () => {
            const res = await request(app)
                .get('/api/search?query=Search');

            expect(res.statusCode).toBe(401);
        });
    });

    // ua: перевірка валідації пошукового запиту
    describe('Search Validation', () => {
        test('should return 400 if search query is too short', async () => {
            const res = await request(app)
                .get('/api/search?query=a')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if search query is missing', async () => {
            const res = await request(app)
                .get('/api/search')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if search type is invalid', async () => {
            const res = await request(app)
                .get('/api/search?query=Search&types=invalid')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if limit exceeds maximum', async () => {
            const res = await request(app)
                .get('/api/search?query=Search&limit=100')
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(400);
        });
    });
});
