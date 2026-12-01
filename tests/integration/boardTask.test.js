// ua: інтеграційні тести для карток Kanban

const request = require('supertest');
const app = require('../../src/app');
const { getAuthToken } = require('../helpers/auth.helper');
const prisma = require('../../src/config/db');

describe('Kanban Tasks Integration Tests', () => {
    let token;
    let user;
    let workspace;
    let column;

    const TEST_EMAIL = 'task.test@example.com';

    // ua: підготовка користувача, воркспейсу та колонки перед кожним тестом
    beforeEach(async () => {
        const auth = await getAuthToken(TEST_EMAIL);
        token = auth.token;
        user = auth.user;

        workspace = await prisma.workspace.create({
            data: {
                name: 'Test Tasks Project',
                ownerId: user.id,
            },
        });

        await prisma.userWorkspace.create({
            data: {
                userId: user.id,
                workspaceId: workspace.id,
                role: 'Owner',
            },
        });

        column = await prisma.taskCategory.create({
            data: {
                name: 'Sprint Board',
                workspaceId: workspace.id,
                position: 0,
            },
        });
    });

    // ua: допоміжна функція для створення тестової картки
    const createTestTask = async (data = {}) => {
        return prisma.boardTask.create({
            data: {
                title: 'Test Task',
                columnId: column.id,
                ownerId: user.id,
                position: 0,
                priority: 'MEDIUM',
                ...data,
            },
        });
    };

    describe('POST /api/board-tasks', () => {
        test('should successfully create a board task', async () => {
            const res = await request(app)
                .post('/api/board-tasks')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: 'Implement Zod Validation',
                    description: 'Cover schemas for tasks',
                    columnId: column.id,
                    workspaceId: workspace.id,
                    priority: 'HIGH',
                });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.data.task).toBeDefined();
            expect(res.body.data.task.title).toBe('Implement Zod Validation');
            expect(res.body.data.task.priority).toBe('HIGH');
            expect(res.body.data.task.ownerId).toBe(user.id);
            expect(res.body.data.task.position).toBe(0);
        });

        test('should return 400 if task title is empty', async () => {
            const res = await request(app)
                .post('/api/board-tasks')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: '   ',
                    columnId: column.id,
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if task priority is invalid', async () => {
            const res = await request(app)
                .post('/api/board-tasks')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: 'Test Task',
                    columnId: column.id,
                    workspaceId: workspace.id,
                    priority: 'URGENT',
                });

            expect(res.statusCode).toBe(400);
        });

        test('should return 404 if task column does not exist', async () => {
            const res = await request(app)
                .post('/api/board-tasks')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: 'Test Task',
                    columnId: 'nonexistent-column-id',
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(404);
        });
    });

    describe('PATCH /api/board-tasks/:id', () => {
        test('should successfully update a task', async () => {
            const task = await createTestTask();

            const res = await request(app)
                .patch(`/api/board-tasks/${task.id}`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: 'Updated Task',
                    priority: 'HIGH',
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.task.title).toBe('Updated Task');
            expect(res.body.data.task.priority).toBe('HIGH');
        });

        test('should return 400 if updated task title is empty', async () => {
            const task = await createTestTask();

            const res = await request(app)
                .patch(`/api/board-tasks/${task.id}`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: '   ',
                    workspaceId: workspace.id,
                });

            // ua: поточна схема дозволяє порожній рядок після trim(),
            // тому цей тест виявить недолік валідації, якщо він ще не виправлений
            expect(res.statusCode).toBe(400);
        });

        test('should return 404 if task does not exist', async () => {
            const res = await request(app)
                .patch('/api/board-tasks/nonexistent-task-id')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    title: 'Updated Task',
                    workspaceId: workspace.id,
                });

            expect([403, 404]).toContain(res.statusCode);
        });
    });

    describe('DELETE /api/board-tasks/:id', () => {
        test('should successfully delete a task', async () => {
            const task = await createTestTask();

            const res = await request(app)
                .delete(`/api/board-tasks/${task.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(204);

            const deletedTask = await prisma.boardTask.findUnique({
                where: { id: task.id },
            });

            expect(deletedTask).toBeNull();
        });

        test('should return 404 if task does not exist', async () => {
            const res = await request(app)
                .delete('/api/board-tasks/nonexistent-task-id')
                .set('Authorization', `Bearer ${token}`);

            expect([403, 404]).toContain(res.statusCode);
        });
    });

    describe('PATCH /api/board-tasks/reorder', () => {
        test('should successfully reorder tasks', async () => {
            const firstTask = await createTestTask({
                title: 'First Task',
                position: 0,
            });

            const secondTask = await createTestTask({
                title: 'Second Task',
                position: 1,
            });

            const res = await request(app)
                .patch('/api/board-tasks/reorder')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    workspaceId: workspace.id,
                    tasks: [
                        {
                            id: firstTask.id,
                            position: 1,
                            columnId: column.id,
                        },
                        {
                            id: secondTask.id,
                            position: 0,
                            columnId: column.id,
                        },
                    ],
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.message).toBe('Tasks reordered successfully');

            const updatedFirstTask = await prisma.boardTask.findUnique({
                where: { id: firstTask.id },
            });

            const updatedSecondTask = await prisma.boardTask.findUnique({
                where: { id: secondTask.id },
            });

            expect(updatedFirstTask.position).toBe(1);
            expect(updatedSecondTask.position).toBe(0);
        });

        test('should return 400 if tasks array is invalid', async () => {
            const res = await request(app)
                .patch('/api/board-tasks/reorder')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    workspaceId: workspace.id,
                    tasks: [
                        {
                            id: 'task-id',
                            position: 'invalid',
                            columnId: column.id,
                        },
                    ],
                });

            expect(res.statusCode).toBe(400);
        });
    });

    describe('POST /api/board-tasks/:id/attachments', () => {
        test('should successfully link a document to a task', async () => {
            const docCategory = await prisma.category.create({
                data: {
                    name: 'Main Docs Folder',
                    workspaceId: workspace.id,
                },
            });

            const doc = await prisma.document.create({
                data: {
                    title: 'API Spec Doc',
                    content: '<p>Schema docs</p>',
                    categoryId: docCategory.id,
                    ownerId: user.id,
                },
            });

            const task = await createTestTask();

            const res = await request(app)
                .post(`/api/board-tasks/${task.id}/attachments`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    documentId: doc.id,
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.task.documents).toBeDefined();
            expect(
                res.body.data.task.documents.some(
                    (document) => document.id === doc.id,
                ),
            ).toBe(true);
        });

        test('should return 404 if task or document does not exist', async () => {
            const task = await createTestTask();

            const res = await request(app)
                .post(`/api/board-tasks/${task.id}/attachments`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    documentId: 'nonexistent-document-id',
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(404);
        });
    });

    describe('DELETE /api/board-tasks/:id/attachments/:docId', () => {
        test('should successfully unlink a document from a task', async () => {
            const docCategory = await prisma.category.create({
                data: {
                    name: 'Main Docs Folder',
                    workspaceId: workspace.id,
                },
            });

            const doc = await prisma.document.create({
                data: {
                    title: 'API Spec Doc',
                    content: '<p>Schema docs</p>',
                    categoryId: docCategory.id,
                    ownerId: user.id,
                },
            });

            const task = await createTestTask();

            await prisma.boardTask.update({
                where: { id: task.id },
                data: {
                    documents: {
                        connect: { id: doc.id },
                    },
                },
            });

            const res = await request(app)
                .delete(
                    `/api/board-tasks/${task.id}/attachments/${doc.id}`,
                )
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.task.documents).toBeDefined();
            expect(
                res.body.data.task.documents.some(
                    (document) => document.id === doc.id,
                ),
            ).toBe(false);
        });

        test('should return 404 if task does not exist', async () => {
            const res = await request(app)
                .delete(
                    '/api/board-tasks/nonexistent-task-id/attachments/nonexistent-document-id',
                )
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(404);
        });
    });

    describe('Authentication', () => {
        test('should return 401 if user is not authenticated', async () => {
            const res = await request(app).get(
                `/api/task-categories/workspace/${workspace.id}`,
            );

            expect(res.statusCode).toBe(401);
        });
    });
});