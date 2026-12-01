// ua: інтеграційні тести для колонок Kanban

const request = require('supertest');
const app = require('../../src/app');
const { getAuthToken } = require('../helpers/auth.helper');
const prisma = require('../../src/config/db');

describe('Kanban Task Categories Integration Tests', () => {
    let token;
    let user;
    let workspace;

    const TEST_EMAIL = 'column.test@example.com';

    // ua: підготовка користувача та воркспейсу перед кожним тестом
    beforeEach(async () => {
        const auth = await getAuthToken(TEST_EMAIL);
        token = auth.token;
        user = auth.user;

        workspace = await prisma.workspace.create({
            data: {
                name: 'Test Columns Project',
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
    });

    // ua: допоміжна функція для створення тестової колонки
    const createTestCategory = async (data = {}) => {
        return prisma.taskCategory.create({
            data: {
                name: 'Test Column',
                workspaceId: workspace.id,
                position: 0,
                ...data,
            },
        });
    };

    describe('POST /api/task-categories', () => {
        test('should successfully create a task category', async () => {
            const res = await request(app)
                .post('/api/task-categories')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    name: 'Backend Epic',
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.data.category).toBeDefined();
            expect(res.body.data.category.name).toBe('Backend Epic');
            expect(res.body.data.category.workspaceId).toBe(workspace.id);
            expect(res.body.data.category.position).toBe(0);
        });

        test('should return 400 if category name is empty', async () => {
            const res = await request(app)
                .post('/api/task-categories')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    name: '   ',
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if category name exceeds 100 characters', async () => {
            const res = await request(app)
                .post('/api/task-categories')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    name: 'A'.repeat(101),
                    workspaceId: workspace.id,
                });

            expect(res.statusCode).toBe(400);
        });
    });

    describe('GET /api/task-categories/workspace/:workspaceId', () => {
        test('should successfully retrieve workspace task categories', async () => {
            await createTestCategory({
                name: 'Frontend Epic',
                position: 0,
            });

            await createTestCategory({
                name: 'Backend Epic',
                position: 1,
            });

            const res = await request(app)
                .get(`/api/task-categories/workspace/${workspace.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(Array.isArray(res.body.data.categories)).toBe(true);
            expect(res.body.data.categories).toHaveLength(2);
            expect(res.body.data.categories[0].name).toBe('Frontend Epic');
            expect(res.body.data.categories[1].name).toBe('Backend Epic');
        });

        test('should return categories with their board tasks', async () => {
            const category = await createTestCategory();

            await prisma.boardTask.create({
                data: {
                    title: 'Implement API',
                    columnId: category.id,
                    ownerId: user.id,
                    position: 0,
                    priority: 'HIGH',
                },
            });

            const res = await request(app)
                .get(`/api/task-categories/workspace/${workspace.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(200);
            expect(res.body.data.categories[0].boardTasks).toHaveLength(1);
            expect(res.body.data.categories[0].boardTasks[0].title).toBe(
                'Implement API',
            );
        });
    });

    describe('PATCH /api/task-categories/:id', () => {
        test('should successfully update a task category', async () => {
            const category = await createTestCategory();

            const res = await request(app)
                .patch(`/api/task-categories/${category.id}`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    name: 'Updated Column',
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.category.name).toBe('Updated Column');
        });

        test('should return 400 if updated category name is empty', async () => {
            const category = await createTestCategory();

            const res = await request(app)
                .patch(`/api/task-categories/${category.id}`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    name: '   ',
                });

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if updated category name exceeds 100 characters', async () => {
            const category = await createTestCategory();

            const res = await request(app)
                .patch(`/api/task-categories/${category.id}`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                    name: 'A'.repeat(101),
                });

            expect(res.statusCode).toBe(400);
        });
    });

    describe('PATCH /api/task-categories/reorder', () => {
        test('should successfully reorder task categories', async () => {
            const firstCategory = await createTestCategory({
                name: 'First Column',
                position: 0,
            });

            const secondCategory = await createTestCategory({
                name: 'Second Column',
                position: 1,
            });

            const res = await request(app)
                .patch('/api/task-categories/reorder')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    workspaceId: workspace.id,
                    categories: [
                        {
                            id: firstCategory.id,
                            position: 1,
                        },
                        {
                            id: secondCategory.id,
                            position: 0,
                        },
                    ],
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.categories).toHaveLength(2);
            expect(res.body.data.categories[0].id).toBe(secondCategory.id);
            expect(res.body.data.categories[1].id).toBe(firstCategory.id);

            const updatedFirstCategory = await prisma.taskCategory.findUnique({
                where: { id: firstCategory.id },
            });

            const updatedSecondCategory = await prisma.taskCategory.findUnique({
                where: { id: secondCategory.id },
            });

            expect(updatedFirstCategory.position).toBe(1);
            expect(updatedSecondCategory.position).toBe(0);
        });

        test('should return 400 if categories array is empty', async () => {
            const res = await request(app)
                .patch('/api/task-categories/reorder')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    workspaceId: workspace.id,
                    categories: [],
                });

            expect(res.statusCode).toBe(400);
        });

        test('should return 400 if not all workspace categories are provided', async () => {
            const firstCategory = await createTestCategory({
                name: 'First Column',
                position: 0,
            });

            await createTestCategory({
                name: 'Second Column',
                position: 1,
            });

            const res = await request(app)
                .patch('/api/task-categories/reorder')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    workspaceId: workspace.id,
                    categories: [
                        {
                            id: firstCategory.id,
                            position: 0,
                        },
                    ],
                });

            expect(res.statusCode).toBe(400);
            expect(res.body.message).toBe(
                'Invalid task categories for this workspace',
            );
        });

        test('should return 404 if workspace does not exist', async () => {
            const res = await request(app)
                .patch('/api/task-categories/reorder')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    workspaceId: 'nonexistent-workspace-id',
                    categories: [
                        {
                            id: 'nonexistent-category-id',
                            position: 0,
                        },
                    ],
                });

            expect(res.statusCode).toBe(404);
        });
    });

    describe('DELETE /api/task-categories/:id', () => {
        test('should successfully delete a task category', async () => {
            const firstCategory = await createTestCategory({
                name: 'First Column',
                position: 0,
            });

            const secondCategory = await createTestCategory({
                name: 'Second Column',
                position: 1,
            });

            const res = await request(app)
                .delete(`/api/task-categories/${firstCategory.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(204);

            const deletedCategory = await prisma.taskCategory.findUnique({
                where: { id: firstCategory.id },
            });

            const remainingCategory = await prisma.taskCategory.findUnique({
                where: { id: secondCategory.id },
            });

            expect(deletedCategory).toBeNull();
            expect(remainingCategory.position).toBe(0);
        });

        test('should return 404 if category does not exist', async () => {
            const res = await request(app)
                .delete('/api/task-categories/nonexistent-category-id')
                .set('Authorization', `Bearer ${token}`);

            expect([403, 404]).toContain(res.statusCode);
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