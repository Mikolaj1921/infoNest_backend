
const request = require('supertest');
const app = require('../../src/app');
const { getAuthToken } = require('../helpers/auth.helper');
const prisma = require('../../src/config/db');

describe('Whiteboard Integration Tests', () => {
    let token;
    let user;
    let workspace;
    let whiteboard;

    // ua: створення дошки для тестів
    const createWhiteboard = async (workspaceId = workspace.id) => {
        return prisma.whiteboard.create({
            data: {
                workspaceId,
                elements: [],
                settings: { theme: 'light' },
            },
        });
    };

    beforeEach(async () => {
        const auth = await getAuthToken();
        token = auth.token;
        user = auth.user;

        workspace = await prisma.workspace.create({
            data: {
                name: 'Whiteboard Test WS',
                ownerId: user.id,
                users: {
                    create: {
                        userId: user.id,
                        role: 'Owner',
                    },
                },
            },
        });
    });

    describe('GET /api/whiteboards/workspace/:workspaceId', () => {
        // ua: отримання та автоматичне створення дошки
        test('should create and return a whiteboard if it does not exist', async () => {
            const res = await request(app)
                .get(`/api/whiteboards/workspace/${workspace.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.whiteboard).toBeDefined();
            expect(res.body.data.whiteboard.workspaceId).toBe(workspace.id);
            expect(res.body.data.whiteboard.elements).toEqual([]);
            expect(res.body.data.whiteboard.settings).toEqual({
                theme: 'light',
            });
            expect(res.body.data.role).toBe('Owner');

            const whiteboards = await prisma.whiteboard.findMany({
                where: { workspaceId: workspace.id },
            });

            expect(whiteboards).toHaveLength(1);
        });

        // ua: отримання вже існуючої дошки без створення дубліката
        test('should return an existing whiteboard', async () => {
            whiteboard = await createWhiteboard();

            const res = await request(app)
                .get(`/api/whiteboards/workspace/${workspace.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.whiteboard.id).toBe(whiteboard.id);

            const whiteboards = await prisma.whiteboard.findMany({
                where: { workspaceId: workspace.id },
            });

            expect(whiteboards).toHaveLength(1);
        });

        // ua: отримання дошки конкретної колонки
        test('should create a separate whiteboard for a task category', async () => {
            const column = await prisma.taskCategory.create({
                data: {
                    name: 'To Do',
                    workspaceId: workspace.id,
                    position: 0,
                },
            });

            const res = await request(app)
                .get(`/api/whiteboards/workspace/${workspace.id}`)
                .query({ columnId: column.id })
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.whiteboard.columnId).toBe(column.id);

            const whiteboardInDb = await prisma.whiteboard.findFirst({
                where: {
                    workspaceId: workspace.id,
                    columnId: column.id,
                },
            });

            expect(whiteboardInDb).not.toBeNull();
        });

        // ua: перевірка авторизації
        test('should return 401 if user is not authenticated', async () => {
            const res = await request(app)
                .get(`/api/whiteboards/workspace/${workspace.id}`);

            expect(res.statusCode).toBe(401);
        });

        // ua: перевірка доступу користувача, який не є учасником workspace
        test('should return 403 if user is not a workspace member', async () => {
            const otherAuth = await getAuthToken('whiteboard-other@test.com');

            const res = await request(app)
                .get(`/api/whiteboards/workspace/${workspace.id}`)
                .set('Authorization', `Bearer ${otherAuth.token}`);

            expect(res.statusCode).toBe(403);
        });

        // ua: Viewer має право переглядати дошку
        test('should allow Viewer to get a whiteboard', async () => {
            const viewerAuth = await getAuthToken('whiteboard-viewer@test.com');

            await prisma.userWorkspace.create({
                data: {
                    userId: viewerAuth.user.id,
                    workspaceId: workspace.id,
                    role: 'Viewer',
                },
            });

            const res = await request(app)
                .get(`/api/whiteboards/workspace/${workspace.id}`)
                .set('Authorization', `Bearer ${viewerAuth.token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.role).toBe('Viewer');
        });
    });

    describe('PATCH /api/whiteboards/:id', () => {
        beforeEach(async () => {
            whiteboard = await createWhiteboard();
        });

        // ua: успішне оновлення елементів дошки
        test('should successfully update whiteboard elements', async () => {
            const elements = [
                {
                    id: 'element-1',
                    type: 'text',
                    text: 'Hello Whiteboard',
                    x: 100,
                    y: 200,
                },
            ];

            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({ elements });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.whiteboard.elements).toEqual(elements);

            const updatedWhiteboard = await prisma.whiteboard.findUnique({
                where: { id: whiteboard.id },
            });

            expect(updatedWhiteboard.elements).toEqual(elements);
        });

        // ua: очищення HTML-тегів у текстових елементах
        test('should sanitize HTML tags in text elements', async () => {
            const elements = [
                {
                    id: 'element-1',
                    type: 'text',
                    text: '<script>alert("test")</script>',
                },
            ];

            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({ elements });

            expect(res.statusCode).toBe(200);
            expect(res.body.data.whiteboard.elements[0].text).toBe(
                '&lt;script&gt;alert("test")&lt;/script&gt;',
            );
        });

        // ua: перевірка обов'язковості масиву elements
        test('should return 400 if elements are missing', async () => {
            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({});

            expect(res.statusCode).toBe(400);
        });

        // ua: перевірка належності дошки до workspace
        test('should return 404 if whiteboard belongs to another workspace', async () => {
            const otherWorkspace = await prisma.workspace.create({
                data: {
                    name: 'Another Whiteboard WS',
                    ownerId: user.id,
                    users: {
                        create: {
                            userId: user.id,
                            role: 'Owner',
                        },
                    },
                },
            });

            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}`)
                .query({ workspaceId: otherWorkspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({
                    elements: [{ id: 'element-1', type: 'rectangle' }],
                });

            expect(res.statusCode).toBe(404);
        });

        // ua: Viewer не має права змінювати дошку
        test('should return 403 if Viewer tries to update a whiteboard', async () => {
            const viewerAuth = await getAuthToken('whiteboard-update-viewer@test.com');

            await prisma.userWorkspace.create({
                data: {
                    userId: viewerAuth.user.id,
                    workspaceId: workspace.id,
                    role: 'Viewer',
                },
            });

            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${viewerAuth.token}`)
                .send({
                    elements: [{ id: 'element-1', type: 'rectangle' }],
                });

            expect(res.statusCode).toBe(403);
        });
    });

    describe('PATCH /api/whiteboards/:id/settings', () => {
        beforeEach(async () => {
            whiteboard = await createWhiteboard();
        });

        // ua: успішне оновлення налаштувань дошки
        test('should successfully update whiteboard settings', async () => {
            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}/settings`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({
                    settings: {
                        theme: 'dark',
                        gridSize: 20,
                        zenModeEnabled: true,
                    },
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.data.whiteboard.settings).toEqual({
                theme: 'dark',
                gridSize: 20,
                zenModeEnabled: true,
            });

            const updatedWhiteboard = await prisma.whiteboard.findUnique({
                where: { id: whiteboard.id },
            });

            expect(updatedWhiteboard.settings).toEqual({
                theme: 'dark',
                gridSize: 20,
                zenModeEnabled: true,
            });
        });

        // ua: непідтримувані налаштування не повинні зберігатися
        test('should ignore settings that are not in the persisted keys list', async () => {
            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}/settings`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({
                    settings: {
                        theme: 'dark',
                        someTemporaryProperty: 'temporary',
                    },
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.data.whiteboard.settings).toEqual({
                theme: 'dark',
            });
        });

        // ua: перевірка некоректної теми
        test('should return 400 if theme is invalid', async () => {
            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}/settings`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({
                    settings: { theme: 'blue' },
                });

            expect(res.statusCode).toBe(400);
        });

        // ua: перевірка відсутності підтримуваних налаштувань
        test('should return 400 if no valid settings are provided', async () => {
            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}/settings`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${token}`)
                .send({
                    settings: { temporaryProperty: true },
                });

            expect(res.statusCode).toBe(400);
        });

        // ua: Viewer не має права змінювати налаштування дошки
        test('should return 403 if Viewer tries to update settings', async () => {
            const viewerAuth = await getAuthToken('whiteboard-settings-viewer@test.com');

            await prisma.userWorkspace.create({
                data: {
                    userId: viewerAuth.user.id,
                    workspaceId: workspace.id,
                    role: 'Viewer',
                },
            });

            const res = await request(app)
                .patch(`/api/whiteboards/${whiteboard.id}/settings`)
                .query({ workspaceId: workspace.id })
                .set('Authorization', `Bearer ${viewerAuth.token}`)
                .send({
                    settings: { theme: 'dark' },
                });

            expect(res.statusCode).toBe(403);
        });
    });
});
