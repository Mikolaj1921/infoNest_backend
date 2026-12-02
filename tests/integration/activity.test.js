
const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../src/config/db');
const { getAuthToken } = require('../helpers/auth.helper');

describe('Workspace Activity Integration Tests', () => {
    let owner;
    let workspace;
    let token;

    // ua: створюємо воркспейс та власника для тестів
    beforeEach(async () => {
        owner = await getAuthToken('activity-owner@test.com');
        token = owner.token;

        workspace = await prisma.workspace.create({
            data: {
                name: 'Activity Test Workspace',
                ownerId: owner.user.id,
                users: {
                    create: {
                        userId: owner.user.id,
                        role: 'Owner',
                    },
                },
            },
        });
    });

    // ua: допоміжна функція для додавання учасника з потрібною роллю
    const addMember = async (email, role) => {
        const auth = await getAuthToken(email);

        await prisma.userWorkspace.create({
            data: {
                userId: auth.user.id,
                workspaceId: workspace.id,
                role,
            },
        });

        return auth;
    };

    // ua: допоміжна функція для створення записів активності
    const createActivities = async (count) => {
        const activities = Array.from({ length: count }, (_, index) => ({
            workspaceId: workspace.id,
            userId: owner.user.id,
            action: `activity-${index + 1}`,
            entityId: `entity-${index + 1}`,
            entityName: `Entity ${index + 1}`,
            createdAt: new Date(Date.UTC(2026, 0, index + 1)),
        }));

        await prisma.activity.createMany({
            data: activities,
        });
    };

    // ua: отримання стрічки активності
    describe('GET /api/workspaces/:id/activity', () => {
        test('should successfully return workspace activity', async () => {
            await createActivities(2);

            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`)
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.activity).toHaveLength(2);
            expect(response.body.data.pagination).toMatchObject({
                page: 1,
                totalCount: 2,
                totalPages: 1,
            });

            expect(response.body.data.activity[0]).toMatchObject({
                workspaceId: workspace.id,
                userId: owner.user.id,
                action: expect.any(String),
                user: {
                    id: owner.user.id,
                    name: owner.user.name,
                },
            });
        });

        test('should return an empty activity list when workspace has no activity', async () => {
            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`)
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.activity).toEqual([]);
            expect(response.body.data.pagination).toMatchObject({
                page: 1,
                totalCount: 0,
                totalPages: 0,
            });
        });

        test('should return activity sorted from newest to oldest', async () => {
            await createActivities(3);

            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`)
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);

            const actions = response.body.data.activity.map((item) => item.action);

            expect(actions).toEqual([
                'activity-3',
                'activity-2',
                'activity-1',
            ]);
        });

        test('should correctly paginate workspace activity', async () => {
            await createActivities(5);

            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity?page=2&limit=2`)
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.data.activity).toHaveLength(2);
            expect(response.body.data.pagination).toMatchObject({
                page: 2,
                limit: 2,
                totalCount: 5,
                totalPages: 3,
            });

            expect(
                response.body.data.activity.map((item) => item.action),
            ).toEqual(['activity-3', 'activity-2']);
        });

        test.each([
            ['Admin', 'activity-admin@test.com'],
            ['Editor', 'activity-editor@test.com'],
            ['Viewer', 'activity-viewer@test.com'],
        ])('should allow %s to view workspace activity', async (role, email) => {
            const member = await addMember(email, role);
            await createActivities(1);

            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`)
                .set('Authorization', `Bearer ${member.token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.activity).toHaveLength(1);
        });

        test('should allow Owner to view workspace activity', async () => {
            await createActivities(1);

            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`)
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
        });

        test('should return 401 when user is not authenticated', async () => {
            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`);

            expect(response.status).toBe(401);
        });

        test('should return 403 when user is not a workspace member', async () => {
            const outsider = await getAuthToken('activity-outsider@test.com');

            const response = await request(app)
                .get(`/api/workspaces/${workspace.id}/activity`)
                .set('Authorization', `Bearer ${outsider.token}`);

            expect(response.status).toBe(403);
        });
    });
});
