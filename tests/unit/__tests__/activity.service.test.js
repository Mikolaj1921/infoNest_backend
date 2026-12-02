
jest.mock('../../../src/config/db', () => ({
    activity: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
    },
}));

jest.mock('../../../src/utils/pagination', () => ({
    getPagination: jest.fn(),
}));

jest.mock('../../../src/utils/logger', () => ({
    error: jest.fn(),
}));

const prisma = require('../../../src/config/db');
const { getPagination } = require('../../../src/utils/pagination');
const logger = require('../../../src/utils/logger');
const activityService = require('../../../src/services/activity.service');

describe('Activity Service Unit Tests', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // ua: тестування створення запису активності
    describe('logActivity', () => {
        test('should successfully create an activity record', async () => {
            const activity = {
                id: 'activity-1',
                workspaceId: 'workspace-1',
                userId: 'user-1',
                action: 'DOCUMENT_CREATED',
                entityId: 'document-1',
                entityName: 'Test Document',
            };

            prisma.activity.create.mockResolvedValue(activity);

            const result = await activityService.logActivity(
                'workspace-1',
                'user-1',
                'DOCUMENT_CREATED',
                'document-1',
                'Test Document',
            );

            expect(prisma.activity.create).toHaveBeenCalledWith({
                data: {
                    workspaceId: 'workspace-1',
                    userId: 'user-1',
                    action: 'DOCUMENT_CREATED',
                    entityId: 'document-1',
                    entityName: 'Test Document',
                },
            });
            expect(result).toEqual(activity);
            expect(logger.error).not.toHaveBeenCalled();
        });

        test('should use null for optional entity fields by default', async () => {
            const activity = {
                id: 'activity-2',
                workspaceId: 'workspace-1',
                userId: 'user-1',
                action: 'WORKSPACE_UPDATED',
                entityId: null,
                entityName: null,
            };

            prisma.activity.create.mockResolvedValue(activity);

            const result = await activityService.logActivity(
                'workspace-1',
                'user-1',
                'WORKSPACE_UPDATED',
            );

            expect(prisma.activity.create).toHaveBeenCalledWith({
                data: {
                    workspaceId: 'workspace-1',
                    userId: 'user-1',
                    action: 'WORKSPACE_UPDATED',
                    entityId: null,
                    entityName: null,
                },
            });
            expect(result).toEqual(activity);
        });

        test('should log an error and not throw when activity creation fails', async () => {
            const error = new Error('Database connection failed');

            prisma.activity.create.mockRejectedValue(error);

            await expect(
                activityService.logActivity(
                    'workspace-1',
                    'user-1',
                    'DOCUMENT_CREATED',
                ),
            ).resolves.toBeUndefined();

            expect(logger.error).toHaveBeenCalledWith(
                '[Activity Log Error]: Database connection failed',
                {
                    workspaceId: 'workspace-1',
                    userId: 'user-1',
                    action: 'DOCUMENT_CREATED',
                },
            );
        });
    });

    // ua: тестування отримання стрічки активності
    describe('getWorkspaceActivity', () => {
        const query = {
            page: '2',
            limit: '5',
        };

        const pagination = {
            skip: 5,
            take: 5,
            page: 2,
            limit: 5,
        };

        test('should successfully return workspace activity with pagination', async () => {
            const activities = [
                {
                    id: 'activity-1',
                    workspaceId: 'workspace-1',
                    userId: 'user-1',
                    action: 'DOCUMENT_CREATED',
                    user: {
                        id: 'user-1',
                        name: 'Test User',
                    },
                },
            ];

            getPagination.mockReturnValue(pagination);
            prisma.activity.findMany.mockResolvedValue(activities);
            prisma.activity.count.mockResolvedValue(11);

            const result = await activityService.getWorkspaceActivity(
                'workspace-1',
                query,
            );

            expect(getPagination).toHaveBeenCalledWith(query);

            expect(prisma.activity.findMany).toHaveBeenCalledWith({
                where: {
                    workspaceId: 'workspace-1',
                },
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                        },
                    },
                },
                orderBy: {
                    createdAt: 'desc',
                },
                skip: 5,
                take: 5,
            });

            expect(prisma.activity.count).toHaveBeenCalledWith({
                where: {
                    workspaceId: 'workspace-1',
                },
            });

            expect(result).toEqual({
                activity: activities,
                pagination: {
                    page: 2,
                    limit: 5,
                    totalCount: 11,
                    totalPages: 3,
                },
            });
        });

        test('should return empty activity when workspace has no records', async () => {
            getPagination.mockReturnValue({
                skip: 0,
                take: 10,
                page: 1,
                limit: 10,
            });

            prisma.activity.findMany.mockResolvedValue([]);
            prisma.activity.count.mockResolvedValue(0);

            const result = await activityService.getWorkspaceActivity(
                'workspace-1',
                {},
            );

            expect(result).toEqual({
                activity: [],
                pagination: {
                    page: 1,
                    limit: 10,
                    totalCount: 0,
                    totalPages: 0,
                },
            });
        });
    });
});
